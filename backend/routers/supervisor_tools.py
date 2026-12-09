"""
Nornia Enterprise Supervisor Operations Router:
1. Live Intraday Queue Rebalancing (permanent or temporary auto-reverting agent queue transfers + AMI sync)
2. Supervisor Broadcast / Crisis Ticker Banner with Per-Agent "Okudum / Anladım" Acknowledgment Tracking
3. Live Agent Screen Monitoring (0-disk RAM frame relay), One-Time Shift Consent & Auto/Manual Screenshot/Video Captures
"""

from __future__ import annotations

import asyncio
import base64
import datetime
import json
import os
import re
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import desc, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.config import AsyncSessionLocal, engine, get_db
from backend.database.models import (
    EventLog,
    PBXQueue,
    ScreenCapture,
    SupervisorBroadcast,
    SupervisorBroadcastAck,
    SystemSetting,
    SystemUser,
)
from backend.services.qa_triage_service import (
    _apply_tenant_filter,
    _extract_member_tokens,
    _tenant_key,
    resolve_supervisor_scope,
)

router = APIRouter(prefix="/api/supervisor", tags=["Supervisor Operations & Screen Monitoring"])

# Storage root for screen screenshots & low-FPS WebM recordings
_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_CAPTURE_ROOT = Path(os.getenv("NORNIA_SCREEN_CAPTURE_DIR") or (_PROJECT_ROOT / "backend" / "data" / "screen_captures"))

DEFAULT_SCREEN_MONITORING_SETTINGS: Dict[str, Any] = {
    "enabled": False,
    "require_login_consent": True,
    "auto_screenshot_enabled": False,
    "auto_screenshot_interval_sec": 30,
    "auto_video_enabled": False,
    "auto_video_fps": 2,
    "auto_video_bitrate_kbps": 200,
    "capture_only_during_call": True,
    "retention_days": 15,
}

# In-memory zero-disk relay stores for live screen monitoring
# _AGENT_SCREEN_STATE[tenant_key][agent_ext] = {screen_ready, agent_name, active_call_id, last_seen}
_AGENT_SCREEN_STATE: Dict[str, Dict[str, Dict[str, Any]]] = {}
# _ACTIVE_WATCHERS[tenant_key][agent_ext] = {watcher_id: expiry_ts}
_ACTIVE_WATCHERS: Dict[str, Dict[str, Dict[str, float]]] = {}
# _LIVE_FRAMES[tenant_key][agent_ext] = {frame_b64, mime, updated_at, active_call_id, agent_name}
_LIVE_FRAMES: Dict[str, Dict[str, Dict[str, Any]]] = {}

_SWEEPER_STARTED = False


def _extract_ctx(request: Request) -> Dict[str, str]:
    tenant_id = (
        request.headers.get("X-Tenant-ID")
        or request.headers.get("Tenant-ID")
        or request.query_params.get("tenant_id")
        or "tenant-default"
    ).strip()
    user_id = (request.headers.get("X-User-ID") or "admin").strip()
    role = (request.headers.get("X-User-Role") or "admin").strip().lower()
    ext = (request.headers.get("X-User-Extension") or "").strip()
    user_name = (request.headers.get("X-User-Name") or "").strip() or user_id
    return {
        "tenant_id": tenant_id,
        "tenant_key": _tenant_key(tenant_id),
        "user_id": user_id,
        "role": role,
        "extension": ext,
        "user_name": user_name,
    }


async def ensure_supervisor_tools_tables() -> None:
    ddls = [
        """
        CREATE TABLE IF NOT EXISTS supervisor_broadcasts (
            id SERIAL PRIMARY KEY,
            tenant_id VARCHAR DEFAULT 'tenant-default',
            title VARCHAR DEFAULT '',
            message TEXT NOT NULL,
            severity VARCHAR DEFAULT 'warning',
            sender_id VARCHAR DEFAULT '',
            sender_name VARCHAR DEFAULT 'Süpervizör',
            target_queues JSON DEFAULT '[]',
            require_ack BOOLEAN DEFAULT TRUE,
            is_active BOOLEAN DEFAULT TRUE,
            expires_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """,
        "CREATE INDEX IF NOT EXISTS ix_sup_broadcasts_tenant_active ON supervisor_broadcasts (tenant_id, is_active)",
        """
        CREATE TABLE IF NOT EXISTS supervisor_broadcast_acks (
            id SERIAL PRIMARY KEY,
            tenant_id VARCHAR DEFAULT 'tenant-default',
            broadcast_id INTEGER NOT NULL,
            user_id VARCHAR DEFAULT '',
            agent_ext VARCHAR DEFAULT '',
            agent_name VARCHAR DEFAULT '',
            acked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """,
        "CREATE INDEX IF NOT EXISTS ix_sup_broadcast_acks_bid ON supervisor_broadcast_acks (broadcast_id, agent_ext)",
        """
        CREATE TABLE IF NOT EXISTS screen_captures (
            id SERIAL PRIMARY KEY,
            tenant_id VARCHAR DEFAULT 'tenant-default',
            call_id VARCHAR DEFAULT '',
            agent_ext VARCHAR DEFAULT '',
            agent_name VARCHAR DEFAULT '',
            capture_type VARCHAR DEFAULT 'screenshot',
            source VARCHAR DEFAULT 'manual',
            file_path VARCHAR NOT NULL,
            mime_type VARCHAR DEFAULT 'image/webp',
            file_size_bytes INTEGER DEFAULT 0,
            duration_sec INTEGER DEFAULT 0,
            captured_by VARCHAR DEFAULT 'Otomatik',
            note TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """,
        "CREATE INDEX IF NOT EXISTS ix_screen_captures_call ON screen_captures (tenant_id, call_id)",
        "CREATE INDEX IF NOT EXISTS ix_screen_captures_ext ON screen_captures (tenant_id, agent_ext, created_at DESC)",
    ]
    try:
        async with engine.begin() as conn:
            for ddl in ddls:
                await conn.execute(text(ddl))
    except Exception as e:
        print(f"[SupervisorTools] Table ensure warning: {e}")


# ---------------------------------------------------------------------------
# Helper: SystemSetting JSON Load/Save
# ---------------------------------------------------------------------------

async def _load_setting_json(db: AsyncSession, key: str, default: Any) -> Any:
    try:
        res = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
        row = res.scalar_one_or_none()
        if row and row.value is not None:
            return row.value if not isinstance(row.value, str) else json.loads(row.value)
    except Exception:
        pass
    return default


async def _save_setting_json(db: AsyncSession, key: str, val: Any) -> None:
    res = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
    row = res.scalar_one_or_none()
    if row:
        row.value = val
    else:
        db.add(SystemSetting(key=key, value=val))
    await db.commit()


# ---------------------------------------------------------------------------
# Helper: Asterisk Live Queue Member Add / Remove (Graceful)
# ---------------------------------------------------------------------------

async def _ami_queue_member_sync(queue_name: str, agent_ext: str, action: str, penalty: int = 0) -> bool:
    if not queue_name or not agent_ext:
        return False
    try:
        from backend.services.ami_manager import get_ami_manager
        ami = await get_ami_manager()
        if ami and getattr(ami, "connected", False):
            iface = f"PJSIP/{agent_ext}"
            if action == "add":
                await ami.send_action({
                    "Action": "QueueAdd",
                    "Queue": queue_name,
                    "Interface": iface,
                    "Penalty": str(max(0, min(10, int(penalty)))),
                    "Paused": "0",
                })
            else:
                await ami.send_action({
                    "Action": "QueueRemove",
                    "Queue": queue_name,
                    "Interface": iface,
                })
            return True
    except Exception as e:
        print(f"[QueueRebalance AMI] Sync skipped/warn ({queue_name}/{agent_ext}): {e}")
    return False


def _member_list_has_ext(members: Any, ext: str) -> bool:
    if not isinstance(members, list):
        return False
    ext_s = str(ext).strip()
    for m in members:
        if isinstance(m, dict):
            if str(m.get("extension") or m.get("ext") or "").strip() == ext_s:
                return True
        elif str(m).strip() == ext_s:
            return True
    return False


def _add_ext_to_member_list(members: Any, ext: str, penalty: int = 0) -> List[Any]:
    lst = list(members) if isinstance(members, list) else []
    if _member_list_has_ext(lst, ext):
        return lst
    # Preserve existing item shape (dict vs string)
    if lst and isinstance(lst[0], dict):
        lst.append({"extension": str(ext).strip(), "penalty": int(penalty)})
    else:
        lst.append(str(ext).strip())
    return lst


def _remove_ext_from_member_list(members: Any, ext: str) -> List[Any]:
    if not isinstance(members, list):
        return []
    ext_s = str(ext).strip()
    out = []
    for m in members:
        if isinstance(m, dict):
            if str(m.get("extension") or m.get("ext") or "").strip() == ext_s:
                continue
            out.append(m)
        else:
            if str(m).strip() == ext_s:
                continue
            out.append(m)
    return out


# ---------------------------------------------------------------------------
# Background Sweeper: Auto-Revert Expired Temporary Queue Moves + Old Captures
# ---------------------------------------------------------------------------

async def _sweeper_loop() -> None:
    while True:
        try:
            await asyncio.sleep(60)
            now_utc = datetime.datetime.utcnow()
            async with AsyncSessionLocal() as db:
                # 1. Revert expired temporary queue rebalances
                res_s = await db.execute(
                    select(SystemSetting).where(SystemSetting.key.like("temp_queue_assignments::%"))
                )
                for row in res_s.scalars().all():
                    items = row.value if isinstance(row.value, list) else []
                    if not items:
                        continue
                    remaining = []
                    changed = False
                    for item in items:
                        exp_str = str(item.get("expires_at") or "")
                        try:
                            exp_dt = datetime.datetime.fromisoformat(exp_str.replace("Z", ""))
                        except Exception:
                            remaining.append(item)
                            continue
                        if exp_dt <= now_utc:
                            changed = True
                            q_id = item.get("queue_id")
                            ext = str(item.get("agent_ext") or "")
                            revert_action = item.get("revert_action", "remove")
                            q_obj = await db.get(PBXQueue, int(q_id)) if q_id else None
                            if q_obj and ext:
                                if revert_action == "remove":
                                    q_obj.queueMembers = _remove_ext_from_member_list(q_obj.queueMembers, ext)
                                    await _ami_queue_member_sync(q_obj.name, ext, "remove")
                                else:
                                    q_obj.queueMembers = _add_ext_to_member_list(q_obj.queueMembers, ext, 0)
                                    await _ami_queue_member_sync(q_obj.name, ext, "add", 0)
                        else:
                            remaining.append(item)
                    if changed:
                        row.value = remaining
                        await db.commit()

                # 2. Enforce screen capture retention policy (once per sweep cycle safely)
                res_cfg = await db.execute(
                    select(SystemSetting).where(SystemSetting.key.like("screen_monitoring_cfg::%"))
                )
                for cfg_row in res_cfg.scalars().all():
                    tk = cfg_row.key.split("::", 1)[1]
                    cfg = cfg_row.value if isinstance(cfg_row.value, dict) else {}
                    ret_days = max(1, min(365, int(cfg.get("retention_days", 15))))
                    cutoff = now_utc - datetime.timedelta(days=ret_days)
                    stmt_old = _apply_tenant_filter(
                        select(ScreenCapture).where(ScreenCapture.created_at < cutoff),
                        ScreenCapture,
                        tk,
                    ).limit(100)
                    old_caps = list((await db.execute(stmt_old)).scalars().all())
                    for cap in old_caps:
                        try:
                            if cap.file_path and os.path.exists(cap.file_path):
                                os.remove(cap.file_path)
                        except Exception:
                            pass
                        await db.delete(cap)
                    if old_caps:
                        await db.commit()
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[SupervisorTools Sweeper] Warning: {e}")


def start_supervisor_tools_sweeper() -> None:
    global _SWEEPER_STARTED
    if _SWEEPER_STARTED:
        return
    _SWEEPER_STARTED = True
    try:
        asyncio.create_task(_sweeper_loop())
    except Exception:
        pass


# ===========================================================================
# 1. LIVE INTRADAY QUEUE REBALANCING
# ===========================================================================

class QueueRebalancePayload(BaseModel):
    agent_ext: str
    agent_name: Optional[str] = ""
    queue_id: int
    action: str  # add | remove
    duration_minutes: Optional[int] = 0  # 0 = permanent, >0 = temporary auto-revert
    penalty: Optional[int] = 0


@router.get("/queue-rebalance/agent/{agent_ext}")
async def get_agent_rebalance_queues(
    agent_ext: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tid = ctx["tenant_id"]
    tk = ctx["tenant_key"]
    scope = await resolve_supervisor_scope(db, tid, ctx["user_id"], ctx["role"], ctx["extension"])

    res_q = await db.execute(_apply_tenant_filter(select(PBXQueue), PBXQueue, tid))
    all_queues = list(res_q.scalars().all())

    temp_key = f"temp_queue_assignments::{tk}"
    temp_list = list(await _load_setting_json(db, temp_key, []) or [])
    temp_by_qid = {
        int(it["queue_id"]): it
        for it in temp_list
        if str(it.get("agent_ext") or "") == str(agent_ext).strip() and it.get("queue_id")
    }

    allowed_q_names = scope.get("allowed_queue_names") or set()
    allowed_q_exts = scope.get("allowed_queue_exts") or set()

    out = []
    for q in all_queues:
        if scope.get("is_scoped") and (allowed_q_names or allowed_q_exts):
            qn_low = str(q.name or "").strip().lower()
            qext = str(q.extension or "").strip()
            if qn_low not in allowed_q_names and qext not in allowed_q_exts and str(q.id) not in allowed_q_names:
                continue
        is_member = _member_list_has_ext(q.queueMembers, agent_ext)
        t_info = temp_by_qid.get(q.id)
        out.append({
            "id": q.id,
            "name": q.name,
            "extension": q.extension or "",
            "strategy": q.strategy or "ringall",
            "member_count": len(q.queueMembers) if isinstance(q.queueMembers, list) else 0,
            "is_member": is_member,
            "temp_assignment": t_info,
        })

    return {"agent_ext": agent_ext, "queues": out}


@router.post("/queue-rebalance")
async def execute_queue_rebalance(
    payload: QueueRebalancePayload,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    ext = str(payload.agent_ext or "").strip()
    act = str(payload.action or "").strip().lower()
    if not ext or act not in ("add", "remove"):
        raise HTTPException(status_code=400, detail="Geçerli dahili numarası ve aksiyon (add/remove) gereklidir.")

    q_obj = await db.get(PBXQueue, int(payload.queue_id))
    if not q_obj:
        raise HTTPException(status_code=404, detail="Kuyruk bulunamadı.")

    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped"):
        allowed_q_names = scope.get("allowed_queue_names") or set()
        allowed_q_exts = scope.get("allowed_queue_exts") or set()
        if allowed_q_names or allowed_q_exts:
            qn_low = str(q_obj.name or "").strip().lower()
            qext = str(q_obj.extension or "").strip()
            if qn_low not in allowed_q_names and qext not in allowed_q_exts:
                raise HTTPException(status_code=403, detail="Bu kuyruk yetkili olduğunuz kapsam dışındadır.")

    was_member = _member_list_has_ext(q_obj.queueMembers, ext)
    if act == "add":
        q_obj.queueMembers = _add_ext_to_member_list(q_obj.queueMembers, ext, int(payload.penalty or 0))
        await _ami_queue_member_sync(q_obj.name, ext, "add", int(payload.penalty or 0))
    else:
        q_obj.queueMembers = _remove_ext_from_member_list(q_obj.queueMembers, ext)
        await _ami_queue_member_sync(q_obj.name, ext, "remove")

    # Track or clear temporary assignment
    temp_key = f"temp_queue_assignments::{tk}"
    temp_list = [
        it for it in (await _load_setting_json(db, temp_key, []) or [])
        if not (str(it.get("agent_ext") or "") == ext and int(it.get("queue_id") or 0) == q_obj.id)
    ]
    dur_min = max(0, min(720, int(payload.duration_minutes or 0)))
    temp_record = None
    if dur_min > 0:
        exp_dt = datetime.datetime.utcnow() + datetime.timedelta(minutes=dur_min)
        temp_record = {
            "id": f"tq_{uuid.uuid4().hex[:8]}",
            "agent_ext": ext,
            "agent_name": payload.agent_name or ext,
            "queue_id": q_obj.id,
            "queue_name": q_obj.name,
            "action": act,
            "revert_action": "remove" if act == "add" else "add",
            "was_member": was_member,
            "duration_minutes": dur_min,
            "expires_at": exp_dt.isoformat(),
            "created_by": ctx["user_name"],
            "created_at": datetime.datetime.utcnow().isoformat(),
        }
        temp_list.append(temp_record)

    await _save_setting_json(db, temp_key, temp_list)

    dur_lbl = f" ({dur_min} dk geçici)" if dur_min > 0 else " (kalıcı)"
    act_lbl = "eklendi" if act == "add" else "çıkarıldı"
    db.add(
        EventLog(
            tenant_id=tk,
            user_id=ctx["user_id"] or ctx["user_name"],
            action="SUPERVISOR_QUEUE_REBALANCE",
            module="Supervisor",
            details=f"Süpervizör ({ctx['user_name']}) Dahili {ext} ({payload.agent_name or ext}) temsilcisini '{q_obj.name}' kuyruğundan {act_lbl}{dur_lbl}.",
        )
    )
    await db.commit()

    return {
        "status": "ok",
        "queue_id": q_obj.id,
        "queue_name": q_obj.name,
        "agent_ext": ext,
        "is_member": act == "add",
        "temp_assignment": temp_record,
    }


@router.get("/queue-rebalance/active-temp")
async def list_active_temp_rebalances(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    temp_key = f"temp_queue_assignments::{ctx['tenant_key']}"
    items = list(await _load_setting_json(db, temp_key, []) or [])
    return {"items": items}


# ===========================================================================
# 2. SUPERVISOR BROADCAST / CRISIS TICKER BANNER + ACK TRACKER
# ===========================================================================

class BroadcastCreatePayload(BaseModel):
    title: Optional[str] = ""
    message: str
    severity: Optional[str] = "warning"  # info | warning | critical
    target_queues: Optional[List[str]] = []
    duration_minutes: Optional[int] = 60
    require_ack: Optional[bool] = True
    sender_name: Optional[str] = ""


@router.post("/broadcasts")
async def create_supervisor_broadcast(
    payload: BroadcastCreatePayload,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    msg = (payload.message or "").strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Duyuru mesajı boş olamaz.")

    sev = payload.severity if payload.severity in ("info", "warning", "critical") else "warning"
    dur = max(5, min(1440, int(payload.duration_minutes or 60)))
    exp_dt = datetime.datetime.utcnow() + datetime.timedelta(minutes=dur)

    # Respect supervisor scope when target_queues is empty
    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    target_queues = [str(q).strip() for q in (payload.target_queues or []) if str(q).strip()]
    if not target_queues and scope.get("is_scoped") and scope.get("allowed_queue_names"):
        target_queues = sorted(list(scope["allowed_queue_names"]))

    b = SupervisorBroadcast(
        tenant_id=ctx["tenant_key"],
        title=(payload.title or "").strip()[:160],
        message=msg[:1200],
        severity=sev,
        sender_id=ctx["user_id"],
        sender_name=(payload.sender_name or ctx["user_name"] or "Süpervizör").strip(),
        target_queues=target_queues,
        require_ack=bool(payload.require_ack),
        is_active=True,
        expires_at=exp_dt,
    )
    db.add(b)
    db.add(
        EventLog(
            tenant_id=ctx["tenant_key"],
            user_id=ctx["user_id"] or b.sender_name,
            action="SUPERVISOR_BROADCAST",
            module="Supervisor",
            details=f"Süpervizör ({b.sender_name}) duyuru yayınladı [{sev}]: {b.title or msg[:80]}",
        )
    )
    await db.commit()
    await db.refresh(b)

    return {
        "status": "ok",
        "broadcast": {
            "id": b.id,
            "title": b.title,
            "message": b.message,
            "severity": b.severity,
            "sender_name": b.sender_name,
            "target_queues": b.target_queues or [],
            "require_ack": bool(b.require_ack),
            "is_active": bool(b.is_active),
            "expires_at": b.expires_at.isoformat() if b.expires_at else None,
            "created_at": b.created_at.isoformat() if b.created_at else None,
            "ack_count": 0,
            "acks": [],
        },
    }


@router.get("/broadcasts")
async def list_supervisor_broadcasts(
    request: Request,
    active_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tid = ctx["tenant_id"]
    now_utc = datetime.datetime.utcnow()

    stmt = _apply_tenant_filter(select(SupervisorBroadcast), SupervisorBroadcast, tid)
    if active_only:
        stmt = stmt.where(
            SupervisorBroadcast.is_active == True,
            or_(SupervisorBroadcast.expires_at.is_(None), SupervisorBroadcast.expires_at > now_utc),
        )
    stmt = stmt.order_by(desc(SupervisorBroadcast.created_at)).limit(30)
    rows = list((await db.execute(stmt)).scalars().all())

    b_ids = [r.id for r in rows]
    acks_by_bid: Dict[int, List[Dict[str, Any]]] = {}
    if b_ids:
        res_a = await db.execute(
            select(SupervisorBroadcastAck)
            .where(SupervisorBroadcastAck.broadcast_id.in_(b_ids))
            .order_by(desc(SupervisorBroadcastAck.acked_at))
        )
        for a in res_a.scalars().all():
            acks_by_bid.setdefault(a.broadcast_id, []).append({
                "agent_ext": a.agent_ext,
                "agent_name": a.agent_name or a.agent_ext,
                "acked_at": a.acked_at.isoformat() if a.acked_at else None,
            })

    items = []
    for r in rows:
        is_live = bool(r.is_active) and (r.expires_at is None or r.expires_at > now_utc)
        alist = acks_by_bid.get(r.id, [])
        items.append({
            "id": r.id,
            "title": r.title or "",
            "message": r.message,
            "severity": r.severity or "warning",
            "sender_name": r.sender_name or "Süpervizör",
            "target_queues": r.target_queues if isinstance(r.target_queues, list) else [],
            "require_ack": bool(r.require_ack),
            "is_active": is_live,
            "expires_at": r.expires_at.isoformat() if r.expires_at else None,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "ack_count": len(alist),
            "acks": alist,
        })
    return {"items": items}


@router.get("/broadcasts/active")
async def get_active_broadcasts_for_agent(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Agent-side lightweight poll for unacknowledged active broadcasts."""
    ctx = _extract_ctx(request)
    tid = ctx["tenant_id"]
    ext = ctx["extension"]
    now_utc = datetime.datetime.utcnow()

    stmt = _apply_tenant_filter(
        select(SupervisorBroadcast).where(
            SupervisorBroadcast.is_active == True,
            or_(SupervisorBroadcast.expires_at.is_(None), SupervisorBroadcast.expires_at > now_utc),
        ),
        SupervisorBroadcast,
        tid,
    ).order_by(desc(SupervisorBroadcast.created_at)).limit(10)
    rows = list((await db.execute(stmt)).scalars().all())
    if not rows:
        return {"items": []}

    # Determine which queues this agent belongs to
    agent_queues = set()
    if ext:
        res_q = await db.execute(_apply_tenant_filter(select(PBXQueue), PBXQueue, tid))
        for q in res_q.scalars().all():
            if _member_list_has_ext(q.queueMembers, ext):
                if q.name:
                    agent_queues.add(str(q.name).strip().lower())
                if q.extension:
                    agent_queues.add(str(q.extension).strip())
                agent_queues.add(str(q.id))

    # Find already acknowledged broadcast IDs for this agent
    b_ids = [r.id for r in rows]
    acked_ids = set()
    if b_ids and (ext or ctx["user_id"]):
        conds = []
        if ext:
            conds.append(SupervisorBroadcastAck.agent_ext == ext)
        if ctx["user_id"]:
            conds.append(SupervisorBroadcastAck.user_id == ctx["user_id"])
        res_a = await db.execute(
            select(SupervisorBroadcastAck.broadcast_id).where(
                SupervisorBroadcastAck.broadcast_id.in_(b_ids),
                or_(*conds),
            )
        )
        acked_ids = {row[0] for row in res_a.all()}

    items = []
    for r in rows:
        if r.id in acked_ids:
            continue
        tqs = [str(x).strip().lower() for x in (r.target_queues or []) if str(x).strip()] if isinstance(r.target_queues, list) else []
        if tqs and agent_queues:
            if not any(tq in agent_queues for tq in tqs):
                continue
        elif tqs and ext and not agent_queues:
            # Broadcast targeted to specific queues and this agent isn't in any
            continue
        items.append({
            "id": r.id,
            "title": r.title or "",
            "message": r.message,
            "severity": r.severity or "warning",
            "sender_name": r.sender_name or "Süpervizör",
            "require_ack": bool(r.require_ack),
            "expires_at": r.expires_at.isoformat() if r.expires_at else None,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        })

    return {"items": items}


@router.post("/broadcasts/{broadcast_id}/ack")
async def ack_supervisor_broadcast(
    broadcast_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    b = await db.get(SupervisorBroadcast, broadcast_id)
    if not b:
        raise HTTPException(status_code=404, detail="Duyuru bulunamadı.")

    ack_filters = [SupervisorBroadcastAck.user_id == ctx["user_id"]]
    if ctx["extension"]:
        ack_filters.append(SupervisorBroadcastAck.agent_ext == ctx["extension"])
    stmt_ex = select(SupervisorBroadcastAck).where(
        SupervisorBroadcastAck.broadcast_id == broadcast_id,
        or_(*ack_filters),
    )
    if not (await db.execute(stmt_ex)).scalar_one_or_none():
        db.add(
            SupervisorBroadcastAck(
                tenant_id=ctx["tenant_key"],
                broadcast_id=broadcast_id,
                user_id=ctx["user_id"],
                agent_ext=ctx["extension"],
                agent_name=ctx["user_name"],
            )
        )
        await db.commit()
    return {"status": "ok", "broadcast_id": broadcast_id}


@router.post("/broadcasts/{broadcast_id}/deactivate")
async def deactivate_supervisor_broadcast(
    broadcast_id: int,
    db: AsyncSession = Depends(get_db),
):
    b = await db.get(SupervisorBroadcast, broadcast_id)
    if not b:
        raise HTTPException(status_code=404, detail="Duyuru bulunamadı.")
    b.is_active = False
    await db.commit()
    return {"status": "ok", "id": broadcast_id}


# ===========================================================================
# 3. LIVE SCREEN MONITORING, ONE-TIME CONSENT & AUTO SCREENSHOT/VIDEO CAPTURES
# ===========================================================================

async def _get_screen_settings(db: AsyncSession, tenant_key: str) -> Dict[str, Any]:
    cfg = dict(DEFAULT_SCREEN_MONITORING_SETTINGS)
    stored = await _load_setting_json(db, f"screen_monitoring_cfg::{tenant_key}", {})
    if isinstance(stored, dict):
        cfg.update(stored)
    return cfg


@router.get("/screen/settings")
async def get_screen_monitoring_settings(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    cfg = await _get_screen_settings(db, tk)

    # Storage statistics
    stmt_s = _apply_tenant_filter(
        select(
            func.count(ScreenCapture.id),
            func.coalesce(func.sum(ScreenCapture.file_size_bytes), 0),
        ),
        ScreenCapture,
        ctx["tenant_id"],
    )
    tot_cnt, tot_bytes = (await db.execute(stmt_s)).one()
    stmt_img = _apply_tenant_filter(
        select(func.count(ScreenCapture.id)).where(ScreenCapture.capture_type == "screenshot"),
        ScreenCapture,
        ctx["tenant_id"],
    )
    img_cnt = int((await db.execute(stmt_img)).scalar() or 0)
    vid_cnt = max(0, int(tot_cnt or 0) - img_cnt)

    return {
        "settings": cfg,
        "storage": {
            "total_files": int(tot_cnt or 0),
            "screenshot_count": img_cnt,
            "video_count": vid_cnt,
            "total_size_mb": round(float(tot_bytes or 0) / (1024 * 1024), 2),
        },
    }


@router.post("/screen/settings")
async def update_screen_monitoring_settings(
    payload: Dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    cfg = await _get_screen_settings(db, tk)
    for k, v in (payload or {}).items():
        if k in DEFAULT_SCREEN_MONITORING_SETTINGS:
            cfg[k] = v

    cfg["auto_screenshot_interval_sec"] = max(5, min(600, int(cfg.get("auto_screenshot_interval_sec", 30))))
    cfg["auto_video_fps"] = max(1, min(10, int(cfg.get("auto_video_fps", 2))))
    cfg["auto_video_bitrate_kbps"] = max(80, min(1500, int(cfg.get("auto_video_bitrate_kbps", 200))))
    cfg["retention_days"] = max(1, min(365, int(cfg.get("retention_days", 15))))

    await _save_setting_json(db, f"screen_monitoring_cfg::{tk}", cfg)
    return {"status": "ok", "settings": cfg}


class AgentScreenHeartbeatPayload(BaseModel):
    agent_ext: str
    agent_name: Optional[str] = ""
    screen_ready: bool = False
    active_call_id: Optional[str] = ""


@router.post("/screen/agent/heartbeat")
async def agent_screen_heartbeat(
    payload: AgentScreenHeartbeatPayload,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    ext = str(payload.agent_ext or ctx["extension"] or "").strip()
    if not ext:
        return {"watching": False, "settings": await _get_screen_settings(db, tk)}

    now = time.time()
    _AGENT_SCREEN_STATE.setdefault(tk, {})[ext] = {
        "screen_ready": bool(payload.screen_ready),
        "agent_name": (payload.agent_name or ctx["user_name"] or ext).strip(),
        "active_call_id": (payload.active_call_id or "").strip(),
        "last_seen": now,
    }

    # Prune expired watchers (25s TTL)
    wmap = _ACTIVE_WATCHERS.setdefault(tk, {}).get(ext, {})
    active_w = {wid: exp for wid, exp in wmap.items() if exp > now}
    _ACTIVE_WATCHERS[tk][ext] = active_w

    cfg = await _get_screen_settings(db, tk)
    return {
        "watching": bool(active_w) and bool(cfg.get("enabled", False)),
        "watcher_count": len(active_w),
        "settings": cfg,
    }


class ScreenFramePayload(BaseModel):
    frame_b64: str
    mime: Optional[str] = "image/jpeg"
    active_call_id: Optional[str] = ""
    agent_name: Optional[str] = ""


@router.post("/screen/frame/{agent_ext}")
async def upload_live_screen_frame(
    agent_ext: str,
    payload: ScreenFramePayload,
    request: Request,
):
    """Stores latest live frame purely in RAM (0 disk writes!)."""
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    ext = str(agent_ext or "").strip()
    if not ext or not payload.frame_b64:
        return {"status": "ignored"}
    # Cap single RAM frame to ~1.5 MB base64 for safety
    if len(payload.frame_b64) > 2_000_000:
        raise HTTPException(status_code=413, detail="Kare boyutu çok büyük.")

    _LIVE_FRAMES.setdefault(tk, {})[ext] = {
        "frame_b64": payload.frame_b64,
        "mime": payload.mime or "image/jpeg",
        "updated_at": time.time(),
        "active_call_id": (payload.active_call_id or "").strip(),
        "agent_name": (payload.agent_name or ctx["user_name"] or ext).strip(),
    }
    return {"status": "ok"}


@router.post("/screen/watch/start/{agent_ext}")
async def start_watching_agent_screen(
    agent_ext: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    ext = str(agent_ext or "").strip()
    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped") and ext not in (scope.get("allowed_agent_exts") or set()):
        raise HTTPException(status_code=403, detail="Bu temsilci yetkili olduğunuz ekip kapsamı dışındadır.")

    wid = f"{ctx['user_id']}::{ctx['extension']}"
    _ACTIVE_WATCHERS.setdefault(tk, {}).setdefault(ext, {})[wid] = time.time() + 25.0
    st = _AGENT_SCREEN_STATE.get(tk, {}).get(ext, {})
    return {
        "status": "ok",
        "screen_ready": bool(st.get("screen_ready")) and (time.time() - float(st.get("last_seen", 0)) < 30.0),
        "active_call_id": st.get("active_call_id") or "",
    }


@router.post("/screen/watch/stop/{agent_ext}")
async def stop_watching_agent_screen(
    agent_ext: str,
    request: Request,
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    ext = str(agent_ext or "").strip()
    wid = f"{ctx['user_id']}::{ctx['extension']}"
    wmap = _ACTIVE_WATCHERS.get(tk, {}).get(ext)
    if isinstance(wmap, dict):
        wmap.pop(wid, None)
    return {"status": "ok"}


@router.get("/screen/live/{agent_ext}")
async def get_live_agent_screen(
    agent_ext: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    ext = str(agent_ext or "").strip()
    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped") and ext not in (scope.get("allowed_agent_exts") or set()):
        raise HTTPException(status_code=403, detail="Bu temsilci yetkili olduğunuz ekip kapsamı dışındadır.")

    # Refresh watcher TTL automatically on every live poll
    wid = f"{ctx['user_id']}::{ctx['extension']}"
    _ACTIVE_WATCHERS.setdefault(tk, {}).setdefault(ext, {})[wid] = time.time() + 25.0

    now = time.time()
    st = _AGENT_SCREEN_STATE.get(tk, {}).get(ext, {})
    is_online = (now - float(st.get("last_seen", 0))) < 30.0
    screen_ready = bool(st.get("screen_ready")) and is_online
    frame = _LIVE_FRAMES.get(tk, {}).get(ext)
    frame_fresh = bool(frame) and (now - float(frame.get("updated_at", 0))) < 12.0

    return {
        "agent_ext": ext,
        "agent_name": st.get("agent_name") or (frame.get("agent_name") if frame else ext),
        "screen_ready": screen_ready,
        "active_call_id": st.get("active_call_id") or (frame.get("active_call_id") if frame else ""),
        "frame_b64": frame["frame_b64"] if (frame_fresh and screen_ready) else None,
        "mime": frame.get("mime", "image/jpeg") if frame_fresh else None,
        "updated_at": frame.get("updated_at") if frame_fresh else None,
    }


@router.get("/screen/agents-status")
async def get_agents_screen_status(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]
    cfg = await _get_screen_settings(db, tk)
    now = time.time()
    raw = _AGENT_SCREEN_STATE.get(tk, {})
    agents = {}
    for ext, info in raw.items():
        fresh = (now - float(info.get("last_seen", 0))) < 30.0
        agents[ext] = {
            "screen_ready": bool(info.get("screen_ready")) and fresh,
            "active_call_id": info.get("active_call_id") or "",
        }
    return {"enabled": bool(cfg.get("enabled", False)), "agents": agents}


# ---------------------------------------------------------------------------
# Persistent Screen Captures (Manual & Auto Screenshots + Low-FPS Videos)
# ---------------------------------------------------------------------------

def _safe_tenant_dir(tenant_key: str) -> Path:
    safe_tk = re.sub(r"[^a-zA-Z0-9_-]", "_", tenant_key or "tenant-default")
    d = _CAPTURE_ROOT / safe_tk
    d.mkdir(parents=True, exist_ok=True)
    return d


@router.post("/screen/captures")
async def upload_screen_capture(
    request: Request,
    file: Optional[UploadFile] = File(None),
    data_b64: Optional[str] = Form(None),
    call_id: Optional[str] = Form(""),
    agent_ext: Optional[str] = Form(""),
    agent_name: Optional[str] = Form(""),
    capture_type: Optional[str] = Form("screenshot"),
    source: Optional[str] = Form("manual"),
    mime_type: Optional[str] = Form("image/webp"),
    duration_sec: Optional[int] = Form(0),
    note: Optional[str] = Form(""),
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tk = ctx["tenant_key"]

    raw_bytes: bytes = b""
    ctype = (capture_type or "screenshot").strip().lower()
    mtype = (mime_type or ("video/webm" if ctype == "video" else "image/webp")).strip()

    if file is not None:
        raw_bytes = await file.read()
        if file.content_type:
            mtype = file.content_type
    elif data_b64:
        b64_clean = data_b64.split(",", 1)[1] if "," in data_b64 else data_b64
        try:
            raw_bytes = base64.b64decode(b64_clean)
        except Exception:
            raise HTTPException(status_code=400, detail="Geçersiz base64 ekran görüntüsü verisi.")
    else:
        # Also support raw JSON body for convenience
        try:
            body = await request.json()
            if isinstance(body, dict) and body.get("data_b64"):
                raw_s = str(body["data_b64"])
                b64_clean = raw_s.split(",", 1)[1] if "," in raw_s else raw_s
                raw_bytes = base64.b64decode(b64_clean)
                call_id = str(body.get("call_id") or call_id or "")
                agent_ext = str(body.get("agent_ext") or agent_ext or "")
                agent_name = str(body.get("agent_name") or agent_name or "")
                ctype = str(body.get("capture_type") or ctype or "screenshot").lower()
                source = str(body.get("source") or source or "manual").lower()
                mtype = str(body.get("mime_type") or mtype)
                duration_sec = int(body.get("duration_sec") or 0)
                note = str(body.get("note") or "")
        except Exception:
            pass

    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Kaydedilecek görüntü/video verisi bulunamadı.")
    if len(raw_bytes) > 60 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Dosya boyutu 60 MB sınırını aşıyor.")

    ext_map = {
        "image/webp": ".webp",
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "video/webm": ".webm",
        "video/mp4": ".mp4",
    }
    f_ext = ext_map.get(mtype.split(";")[0].strip().lower(), ".webm" if ctype == "video" else ".webp")
    fname = f"{datetime.datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}{f_ext}"
    target_path = _safe_tenant_dir(tk) / fname
    with open(target_path, "wb") as fp:
        fp.write(raw_bytes)

    cap = ScreenCapture(
        tenant_id=tk,
        call_id=(call_id or "").strip(),
        agent_ext=(agent_ext or ctx["extension"] or "").strip(),
        agent_name=(agent_name or "").strip(),
        capture_type="video" if ctype == "video" else "screenshot",
        source="auto" if source == "auto" else "manual",
        file_path=str(target_path),
        mime_type=mtype,
        file_size_bytes=len(raw_bytes),
        duration_sec=max(0, int(duration_sec or 0)),
        captured_by="Otomatik" if source == "auto" else ctx["user_name"],
        note=(note or "").strip()[:500],
    )
    db.add(cap)
    await db.commit()
    await db.refresh(cap)

    return {
        "status": "ok",
        "capture": {
            "id": cap.id,
            "call_id": cap.call_id,
            "agent_ext": cap.agent_ext,
            "agent_name": cap.agent_name,
            "capture_type": cap.capture_type,
            "source": cap.source,
            "mime_type": cap.mime_type,
            "file_size_bytes": cap.file_size_bytes,
            "duration_sec": cap.duration_sec,
            "captured_by": cap.captured_by,
            "note": cap.note,
            "media_url": f"/api/supervisor/screen/media/{cap.id}",
            "created_at": cap.created_at.isoformat() if cap.created_at else None,
        },
    }


@router.get("/screen/captures")
async def list_screen_captures(
    request: Request,
    call_id: str = Query(""),
    agent_ext: str = Query(""),
    capture_type: str = Query("all"),
    limit: int = Query(40, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tid = ctx["tenant_id"]
    scope = await resolve_supervisor_scope(db, tid, ctx["user_id"], ctx["role"], ctx["extension"])

    stmt = _apply_tenant_filter(select(ScreenCapture), ScreenCapture, tid)
    if call_id.strip():
        stmt = stmt.where(ScreenCapture.call_id == call_id.strip())
    if agent_ext.strip():
        stmt = stmt.where(ScreenCapture.agent_ext == agent_ext.strip())
    if capture_type in ("screenshot", "video"):
        stmt = stmt.where(ScreenCapture.capture_type == capture_type)

    stmt = stmt.order_by(desc(ScreenCapture.created_at)).limit(limit * 3 if scope.get("is_scoped") else limit)
    rows = list((await db.execute(stmt)).scalars().all())
    if scope.get("is_scoped"):
        allowed_exts = scope.get("allowed_agent_exts") or set()
        rows = [r for r in rows if (r.agent_ext in allowed_exts)][:limit]

    return {
        "items": [
            {
                "id": r.id,
                "call_id": r.call_id or "",
                "agent_ext": r.agent_ext or "",
                "agent_name": r.agent_name or "",
                "capture_type": r.capture_type,
                "source": r.source,
                "mime_type": r.mime_type,
                "file_size_bytes": int(r.file_size_bytes or 0),
                "duration_sec": int(r.duration_sec or 0),
                "captured_by": r.captured_by or "",
                "note": r.note or "",
                "media_url": f"/api/supervisor/screen/media/{r.id}",
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.get("/screen/media/{capture_id}")
async def get_screen_capture_media(
    capture_id: int,
    db: AsyncSession = Depends(get_db),
):
    cap = await db.get(ScreenCapture, capture_id)
    if not cap or not cap.file_path or not os.path.exists(cap.file_path):
        raise HTTPException(status_code=404, detail="Ekran kaydı bulunamadı.")
    # Guard against path traversal
    resolved = Path(cap.file_path).resolve()
    if _CAPTURE_ROOT.resolve() not in resolved.parents:
        raise HTTPException(status_code=403, detail="Geçersiz dosya yolu.")
    return FileResponse(str(resolved), media_type=cap.mime_type or "application/octet-stream")


@router.delete("/screen/captures/{capture_id}")
async def delete_screen_capture(
    capture_id: int,
    db: AsyncSession = Depends(get_db),
):
    cap = await db.get(ScreenCapture, capture_id)
    if not cap:
        raise HTTPException(status_code=404, detail="Ekran kaydı bulunamadı.")
    try:
        if cap.file_path and os.path.exists(cap.file_path):
            os.remove(cap.file_path)
    except Exception:
        pass
    await db.delete(cap)
    await db.commit()
    return {"status": "ok", "id": capture_id}
