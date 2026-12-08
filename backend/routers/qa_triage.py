"""
Nornia Enterprise AI Kalite Triyaj & Anomali Merkezi API Router.

Provides:
- GET  /api/qa-triage/inbox               (Tier-3 Supervisor Exception Inbox + counts)
- GET  /api/qa-triage/cases/{case_id}     (Full case detail, audio URL, timestamped transcript, flags)
- POST /api/qa-triage/cases/{case_id}/action (Coach, Recovery Callback, False Positive, Dismiss, Re-Analyze)
- GET  /api/qa-triage/radar               (Phase-2 Topic Spikes, Agent Outliers, Executive Digest + Phase-3 Telemetry)
- GET  /api/qa-triage/config              (Per-tenant 3-tier funnel rules & thresholds)
- POST /api/qa-triage/config              (Save per-tenant 3-tier funnel rules & thresholds)
- POST /api/qa-triage/backfill            (Scan recent calls through 3-tier funnel on demand)
- GET  /api/qa-triage/telemetry           (Live Phase-3 worker queue metrics & sidebar badge counts)
- GET  /api/qa-triage/coaching/my         (Agent self-coaching & supervisor feedback inbox)
- POST /api/qa-triage/coaching/{note_id}/read
"""

from __future__ import annotations

import datetime
import json
import os
import re
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.config import get_db
from backend.database.models import (
    Call,
    EventLog,
    QACoachingNote,
    QATriageCase,
    SystemSetting,
    Transcript,
)
from backend.services.qa_triage_service import (
    _apply_tenant_filter,
    _estimate_turn_offset_sec,
    _tenant_key,
    backfill_recent_calls,
    case_matches_supervisor_scope,
    compute_anomaly_radar_and_digest,
    get_qa_triage_config,
    maybe_schedule_initial_auto_sync,
    process_call_through_funnel,
    qa_funnel_manager,
    resolve_supervisor_scope,
    save_qa_triage_config,
)

router = APIRouter(prefix="/api/qa-triage", tags=["QA Triage & Anomaly Center"])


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
    user_name = (request.headers.get("X-User-Name") or "").strip()
    return {
        "tenant_id": tenant_id,
        "tenant_key": _tenant_key(tenant_id),
        "user_id": user_id,
        "role": role,
        "extension": ext,
        "user_name": user_name or user_id,
    }


def _case_to_dict(c: QATriageCase) -> Dict[str, Any]:
    return {
        "id": c.id,
        "tenant_id": c.tenant_id,
        "call_id": c.call_id,
        "caller_number": c.caller_number or "",
        "callee_number": c.callee_number or "",
        "agent_name": c.agent_name or "",
        "agent_ext": c.agent_ext or "",
        "queue_name": c.queue_name or "",
        "call_duration": int(c.call_duration or 0),
        "funnel_tier": c.funnel_tier or "tier1_clean",
        "tier1_score": int(c.tier1_score or 0),
        "final_risk_score": int(c.final_risk_score or 0),
        "qa_score": c.qa_score,
        "churn_risk": int(c.churn_risk or 0),
        "compliance_breach": bool(c.compliance_breach),
        "compliance_reason": c.compliance_reason or "",
        "root_cause_tag": c.root_cause_tag or "",
        "severity": c.severity or "low",
        "status": c.status or "pending",
        "risk_flags": c.risk_flags if isinstance(c.risk_flags, list) else [],
        "evidence_quote": c.evidence_quote or "",
        "evidence_offset_sec": int(c.evidence_offset_sec or 0),
        "ai_summary": c.ai_summary or "",
        "ai_coaching": c.ai_coaching or "",
        "qa_breakdown": c.qa_breakdown if isinstance(c.qa_breakdown, list) else [],
        "assigned_supervisor": c.assigned_supervisor or "",
        "reviewed_by": c.reviewed_by or "",
        "reviewed_at": c.reviewed_at.isoformat() if c.reviewed_at else None,
        "resolution_note": c.resolution_note or "",
        "callback_id": c.callback_id or "",
        "coaching_sent": bool(c.coaching_sent),
        "call_started_at": c.call_started_at.isoformat() if c.call_started_at else None,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


class TriageActionPayload(BaseModel):
    action: str  # coach | callback | false_positive | dismiss | in_review | reanalyze_ai
    note: Optional[str] = ""
    coaching_message: Optional[str] = ""
    coaching_category: Optional[str] = "quality"
    callback_minutes_from_now: Optional[int] = 30
    callback_priority: Optional[str] = "urgent"
    callback_assign_team: Optional[bool] = False
    supervisor_name: Optional[str] = ""


class BackfillPayload(BaseModel):
    hours: Optional[int] = 72
    limit: Optional[int] = 150
    run_ai: Optional[bool] = False


# ---------------------------------------------------------------------------
# 1. Supervisor Exception Inbox
# ---------------------------------------------------------------------------

@router.get("/inbox")
async def get_qa_triage_inbox(
    request: Request,
    status: str = Query("pending"),
    severity: str = Query("all"),
    root_cause: str = Query(""),
    agent: str = Query(""),
    search: str = Query(""),
    hours: int = Query(0, ge=0, le=720),
    start_date: str = Query(""),
    end_date: str = Query(""),
    compliance_only: bool = Query(False),
    include_all_tiers: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tid = ctx["tenant_id"]

    # Resolve optional date/time filter window
    now_utc = datetime.datetime.utcnow()
    win_start = None
    win_end = None
    if start_date.strip():
        try:
            win_start = datetime.datetime.strptime(start_date.strip()[:10], "%Y-%m-%d") - datetime.timedelta(hours=3)
        except Exception:
            win_start = None
    elif hours and hours > 0:
        win_start = now_utc - datetime.timedelta(hours=hours)
    if end_date.strip():
        try:
            win_end = datetime.datetime.strptime(end_date.strip()[:10], "%Y-%m-%d") + datetime.timedelta(days=1) - datetime.timedelta(hours=3)
        except Exception:
            win_end = None

    # Base counts for badges/tabs (Tier 3 triage cases)
    base_t3 = _apply_tenant_filter(
        select(QATriageCase).where(QATriageCase.funnel_tier == "tier3_triage"),
        QATriageCase,
        tid,
    )
    if win_start is not None:
        base_t3 = base_t3.where(or_(QATriageCase.call_started_at >= win_start, QATriageCase.created_at >= win_start))
    if win_end is not None:
        base_t3 = base_t3.where(or_(QATriageCase.call_started_at <= win_end, QATriageCase.created_at <= win_end))

    all_t3_rows = list((await db.execute(base_t3.order_by(desc(QATriageCase.final_risk_score), desc(QATriageCase.created_at)).limit(1000))).scalars().all())
    scope = await resolve_supervisor_scope(db, tid, ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped"):
        all_t3_rows = [r for r in all_t3_rows if case_matches_supervisor_scope(r, scope)]

    if len(all_t3_rows) == 0:
        # Silently bootstrap recent calls in background once if tenant has no triage rows yet
        cnt_any = int((await db.execute(_apply_tenant_filter(select(func.count(QATriageCase.id)), QATriageCase, tid))).scalar() or 0)
        if cnt_any == 0:
            maybe_schedule_initial_auto_sync(tid)

    counts = {
        "pending": 0,
        "in_review": 0,
        "critical_pending": 0,
        "compliance_pending": 0,
        "coached": 0,
        "callback_scheduled": 0,
        "false_positive": 0,
        "dismissed": 0,
        "total_triage": len(all_t3_rows),
    }
    for r in all_t3_rows:
        st = r.status or "pending"
        if st in counts:
            counts[st] += 1
        if st in ("pending", "in_review"):
            if r.severity == "critical":
                counts["critical_pending"] += 1
            if r.compliance_breach:
                counts["compliance_pending"] += 1

    # Filtered query
    stmt = _apply_tenant_filter(select(QATriageCase), QATriageCase, tid)
    if not include_all_tiers:
        stmt = stmt.where(QATriageCase.funnel_tier == "tier3_triage")
    if win_start is not None:
        stmt = stmt.where(or_(QATriageCase.call_started_at >= win_start, QATriageCase.created_at >= win_start))
    if win_end is not None:
        stmt = stmt.where(or_(QATriageCase.call_started_at <= win_end, QATriageCase.created_at <= win_end))

    if status == "open":
        stmt = stmt.where(QATriageCase.status.in_(["pending", "in_review"]))
    elif status and status != "all":
        stmt = stmt.where(QATriageCase.status == status)

    if severity and severity != "all":
        stmt = stmt.where(QATriageCase.severity == severity)
    if compliance_only:
        stmt = stmt.where(QATriageCase.compliance_breach == True)
    if root_cause.strip():
        stmt = stmt.where(QATriageCase.root_cause_tag == root_cause.strip())
    if agent.strip():
        stmt = stmt.where(QATriageCase.agent_name.ilike(f"%{agent.strip()}%"))
    if search.strip():
        q_like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                QATriageCase.caller_number.ilike(q_like),
                QATriageCase.agent_name.ilike(q_like),
                QATriageCase.root_cause_tag.ilike(q_like),
                QATriageCase.evidence_quote.ilike(q_like),
                QATriageCase.ai_summary.ilike(q_like),
                QATriageCase.call_id.ilike(q_like),
            )
        )

    stmt = stmt.order_by(
        desc(QATriageCase.compliance_breach),
        desc(QATriageCase.final_risk_score),
        desc(QATriageCase.call_started_at),
    )
    if scope.get("is_scoped"):
        candidate_rows = list((await db.execute(stmt.limit(1000))).scalars().all())
        scoped_rows = [r for r in candidate_rows if case_matches_supervisor_scope(r, scope)]
        rows = scoped_rows[offset : offset + limit]
    else:
        rows = list((await db.execute(stmt.offset(offset).limit(limit))).scalars().all())
    return {
        "items": [_case_to_dict(r) for r in rows],
        "counts": counts,
        "limit": limit,
        "offset": offset,
    }


# ---------------------------------------------------------------------------
# 2. Case Detail (Audio Jump + Highlighted Transcript + Coaching History)
# ---------------------------------------------------------------------------

@router.get("/cases/{case_id}")
async def get_qa_triage_case_detail(
    case_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    case_obj = await db.get(QATriageCase, case_id)
    if not case_obj:
        raise HTTPException(status_code=404, detail="Triyaj vakası bulunamadı.")
    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped") and not case_matches_supervisor_scope(case_obj, scope):
        raise HTTPException(status_code=403, detail="Bu triyaj vakası yetkili olduğunuz kuyruk/ekip kapsamı dışındadır.")

    call = await db.get(Call, case_obj.call_id)
    res_t = await db.execute(
        select(Transcript).where(Transcript.call_id == case_obj.call_id).order_by(Transcript.timestamp.asc())
    )
    turns = list(res_t.scalars().all())

    cfg = await get_qa_triage_config(db, ctx["tenant_id"])
    all_kws = [
        str(k).strip().lower()
        for k in ((cfg.get("critical_keywords") or []) + (cfg.get("warning_keywords") or []))
        if str(k).strip()
    ]
    ev_low = (case_obj.evidence_quote or "").strip().lower()[:60]

    dur = int(case_obj.call_duration or (call.talk_duration if call and call.talk_duration else 0))
    total_t = len(turns)
    transcript_items = []
    for idx, t in enumerate(turns):
        txt = (t.text or "").strip()
        low = txt.lower()
        off = _estimate_turn_offset_sec(
            call.start_time if call else case_obj.call_started_at,
            t.timestamp,
            idx,
            total_t,
            dur,
        )
        matched = [k for k in all_kws if k in low][:4]
        is_flagged = bool(matched) or (bool(ev_low) and ev_low in low)
        transcript_items.append({
            "id": t.id,
            "speaker": t.speaker,
            "text": txt,
            "timestamp": t.timestamp.isoformat() if t.timestamp else None,
            "offset_sec": off,
            "is_flagged": is_flagged,
            "matched_keywords": matched,
        })

    # Resolve recording URL safely
    recording_url = None
    if call and call.recording_path and call.recording_path not in ("DISABLED_BY_USER_SETTING", "DELETED_BY_DYNAMIC_POLICY"):
        recording_url = call.recording_path
    else:
        # Check common local recording file path
        if os.path.exists(f"/var/spool/asterisk/monitor/{case_obj.call_id}.wav"):
            recording_url = f"/api/recordings/{case_obj.call_id}.wav"

    # Fetch coaching notes for this call
    res_cn = await db.execute(
        select(QACoachingNote)
        .where(QACoachingNote.call_id == case_obj.call_id)
        .order_by(desc(QACoachingNote.created_at))
    )
    coaching_notes = [
        {
            "id": n.id,
            "supervisor_name": n.supervisor_name,
            "source": n.source,
            "category": n.category,
            "message": n.message,
            "is_read": bool(n.is_read),
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in res_cn.scalars().all()
    ]

    return {
        "case": _case_to_dict(case_obj),
        "recording_url": recording_url,
        "call_meta": {
            "status": call.status if call else "",
            "sentiment": call.sentiment if call else "",
            "agent_topic": call.agent_topic if call else "",
            "agent_notes": call.agent_notes if call else "",
            "hangup_source": call.hangup_source if call else "",
            "acoustic_metrics": call.acoustic_metrics if call else None,
        },
        "transcript": transcript_items,
        "coaching_notes": coaching_notes,
    }


# ---------------------------------------------------------------------------
# 3. One-Click Supervisor Closure Actions
# ---------------------------------------------------------------------------

@router.post("/cases/{case_id}/action")
async def execute_qa_triage_action(
    case_id: int,
    payload: TriageActionPayload,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    case_obj = await db.get(QATriageCase, case_id)
    if not case_obj:
        raise HTTPException(status_code=404, detail="Triyaj vakası bulunamadı.")
    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped") and not case_matches_supervisor_scope(case_obj, scope):
        raise HTTPException(status_code=403, detail="Bu triyaj vakası yetkili olduğunuz kuyruk/ekip kapsamı dışındadır.")

    act = (payload.action or "").strip().lower()
    sup_name = (payload.supervisor_name or ctx["user_name"] or ctx["user_id"] or "Süpervizör").strip()
    now_utc = datetime.datetime.utcnow()

    if act == "reanalyze_ai":
        updated = await process_call_through_funnel(
            case_obj.call_id,
            tenant_id=case_obj.tenant_id,
            force_ai=True,
            allow_llm=True,
        )
        await db.refresh(case_obj)
        return {"status": "ok", "action": act, "case": _case_to_dict(case_obj), "result": updated}

    if act == "in_review":
        case_obj.status = "in_review"
        case_obj.assigned_supervisor = sup_name
        case_obj.updated_at = now_utc
        await db.commit()
        return {"status": "ok", "action": act, "case": _case_to_dict(case_obj)}

    if act == "coach":
        msg = (payload.coaching_message or payload.note or case_obj.ai_coaching or "").strip()
        if not msg:
            msg = f"'{case_obj.root_cause_tag}' konulu çağrı incelendi. İletişim ve süreç standartlarına dikkat edilmesi önerilir."
        note_obj = QACoachingNote(
            tenant_id=case_obj.tenant_id or ctx["tenant_key"],
            triage_case_id=case_obj.id,
            call_id=case_obj.call_id,
            agent_name=case_obj.agent_name or "",
            agent_ext=case_obj.agent_ext or "",
            supervisor_name=sup_name,
            source="supervisor",
            category=payload.coaching_category or ("compliance" if case_obj.compliance_breach else "quality"),
            message=msg,
            is_read=False,
        )
        db.add(note_obj)
        case_obj.status = "coached"
        case_obj.coaching_sent = True
        case_obj.reviewed_by = sup_name
        case_obj.reviewed_at = now_utc
        case_obj.resolution_note = (payload.note or msg)[:500]
        case_obj.updated_at = now_utc
        db.add(
            EventLog(
                tenant_id=case_obj.tenant_id or ctx["tenant_key"],
                level="INFO",
                source="QA_TRIAGE_COACH",
                message=f"Süpervizör ({sup_name}) vaka #{case_obj.id} ({case_obj.agent_name or case_obj.call_id}) için koçluk gönderdi.",
            )
        )
        await db.commit()
        return {"status": "ok", "action": act, "case": _case_to_dict(case_obj), "coaching_note_id": note_obj.id}

    if act == "callback":
        phone = (case_obj.caller_number or "").strip()
        if not phone:
            raise HTTPException(status_code=400, detail="Bu vakada geri aranacak müşteri numarası bulunamadı.")

        mins = max(5, min(1440, int(payload.callback_minutes_from_now or 30)))
        sched_dt = (now_utc + datetime.timedelta(minutes=mins)).isoformat()
        cb_key = f"callback_tasks::{ctx['tenant_key']}"
        res_s = await db.execute(select(SystemSetting).where(SystemSetting.key == cb_key))
        row_s = res_s.scalar_one_or_none()
        items = []
        if row_s and row_s.value is not None:
            try:
                parsed = row_s.value if isinstance(row_s.value, list) else json.loads(row_s.value)
                if isinstance(parsed, list):
                    items = parsed
            except Exception:
                items = []

        cb_id = f"cb_{uuid.uuid4().hex[:10]}"
        is_team = bool(payload.callback_assign_team)
        cb_note = (payload.note or "").strip() or (
            f"[AI Triyaj Kurtarma #{case_obj.id}] {case_obj.root_cause_tag} (Risk: {case_obj.final_risk_score}/100)"
        )
        new_cb = {
            "id": cb_id,
            "customer_phone": phone,
            "customer_name": f"Kurtarma: {phone}",
            "scheduled_at": sched_dt,
            "assigned_user_id": "" if is_team else ctx["user_id"],
            "assigned_user_name": "Kuyruk / Ekip Havuzu" if is_team else sup_name,
            "assigned_extension": "" if is_team else ctx["extension"],
            "priority": payload.callback_priority if payload.callback_priority in ("normal", "high", "urgent") else "urgent",
            "note": cb_note,
            "status": "pending",
            "created_at": now_utc.isoformat(),
        }
        items.append(new_cb)
        if len(items) > 500:
            items = items[-500:]
        if row_s:
            row_s.value = items
        else:
            db.add(SystemSetting(key=cb_key, value=items))

        case_obj.status = "callback_scheduled"
        case_obj.callback_id = cb_id
        case_obj.reviewed_by = sup_name
        case_obj.reviewed_at = now_utc
        case_obj.resolution_note = cb_note[:500]
        case_obj.updated_at = now_utc
        db.add(
            EventLog(
                tenant_id=case_obj.tenant_id or ctx["tenant_key"],
                level="INFO",
                source="QA_TRIAGE_CALLBACK",
                message=f"Süpervizör ({sup_name}) vaka #{case_obj.id} ({phone}) için acil müşteri kurtarma geri araması planladı.",
            )
        )
        await db.commit()
        return {"status": "ok", "action": act, "case": _case_to_dict(case_obj), "callback": new_cb}

    if act in ("false_positive", "dismiss"):
        case_obj.status = "false_positive" if act == "false_positive" else "dismissed"
        case_obj.reviewed_by = sup_name
        case_obj.reviewed_at = now_utc
        case_obj.resolution_note = (payload.note or ("Yanlış alarm olarak işaretlendi." if act == "false_positive" else "İncelendi ve kapatıldı."))[:500]
        case_obj.updated_at = now_utc
        await db.commit()
        return {"status": "ok", "action": act, "case": _case_to_dict(case_obj)}

    raise HTTPException(status_code=400, detail=f"Geçersiz triyaj aksiyonu: {act}")


# ---------------------------------------------------------------------------
# 4. Phase 2 Anomaly Radar, Executive Digest & Phase 3 Telemetry
# ---------------------------------------------------------------------------

@router.get("/radar")
async def get_qa_triage_radar(
    request: Request,
    hours: int = Query(24, ge=1, le=720),
    start_date: str = Query(""),
    end_date: str = Query(""),
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    scope = await resolve_supervisor_scope(db, ctx["tenant_id"], ctx["user_id"], ctx["role"], ctx["extension"])
    radar = await compute_anomaly_radar_and_digest(
        db,
        ctx["tenant_id"],
        hours=hours,
        start_date=start_date.strip() or None,
        end_date=end_date.strip() or None,
        supervisor_scope=scope,
    )
    radar["telemetry"] = qa_funnel_manager.get_telemetry()
    return radar


@router.get("/telemetry")
async def get_qa_triage_telemetry(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    tid = ctx["tenant_id"]
    scope = await resolve_supervisor_scope(db, tid, ctx["user_id"], ctx["role"], ctx["extension"])
    if scope.get("is_scoped"):
        stmt_open = _apply_tenant_filter(
            select(QATriageCase).where(
                QATriageCase.funnel_tier == "tier3_triage",
                QATriageCase.status.in_(["pending", "in_review"]),
            ),
            QATriageCase,
            tid,
        ).limit(1000)
        open_rows = [r for r in (await db.execute(stmt_open)).scalars().all() if case_matches_supervisor_scope(r, scope)]
        pending_count = len(open_rows)
        critical_count = sum(1 for r in open_rows if r.severity == "critical")
    else:
        stmt_p = _apply_tenant_filter(
            select(func.count(QATriageCase.id)).where(
                QATriageCase.funnel_tier == "tier3_triage",
                QATriageCase.status.in_(["pending", "in_review"]),
            ),
            QATriageCase,
            tid,
        )
        stmt_c = _apply_tenant_filter(
            select(func.count(QATriageCase.id)).where(
                QATriageCase.funnel_tier == "tier3_triage",
                QATriageCase.status.in_(["pending", "in_review"]),
                QATriageCase.severity == "critical",
            ),
            QATriageCase,
            tid,
        )
        pending_count = int((await db.execute(stmt_p)).scalar() or 0)
        critical_count = int((await db.execute(stmt_c)).scalar() or 0)
    return {
        "pending_count": pending_count,
        "critical_count": critical_count,
        "telemetry": qa_funnel_manager.get_telemetry(),
    }


# ---------------------------------------------------------------------------
# 5. Per-Tenant 3-Tier Funnel Config & On-Demand Backfill
# ---------------------------------------------------------------------------

@router.get("/config")
async def read_qa_triage_config(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    cfg = await get_qa_triage_config(db, ctx["tenant_id"])
    return {"config": cfg, "telemetry": qa_funnel_manager.get_telemetry()}


@router.post("/config")
async def update_qa_triage_config(
    payload: Dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    saved = await save_qa_triage_config(db, ctx["tenant_id"], payload)
    return {"status": "ok", "config": saved}


@router.post("/backfill")
async def trigger_qa_funnel_backfill(
    payload: BackfillPayload,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    res = await backfill_recent_calls(
        db,
        ctx["tenant_id"],
        hours=int(payload.hours or 72),
        limit=int(payload.limit or 150),
        run_ai=bool(payload.run_ai),
    )
    return {"status": "ok", **res}


# ---------------------------------------------------------------------------
# 6. Agent Self-Coaching & Supervisor Coaching Feed
# ---------------------------------------------------------------------------

@router.get("/coaching/my")
async def get_my_coaching_notes(
    request: Request,
    limit: int = Query(30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    ctx = _extract_ctx(request)
    stmt = _apply_tenant_filter(select(QACoachingNote), QACoachingNote, ctx["tenant_id"])
    is_priv = ctx["role"] in ("admin", "supervisor", "superadmin", "manager", "sef") or ctx["user_id"] == "admin"
    if not is_priv:
        conds = []
        if ctx["extension"]:
            conds.append(QACoachingNote.agent_ext == ctx["extension"])
        if ctx["user_name"]:
            conds.append(QACoachingNote.agent_name.ilike(f"%{ctx['user_name']}%"))
        if conds:
            stmt = stmt.where(or_(*conds))
    stmt = stmt.order_by(desc(QACoachingNote.created_at)).limit(limit)
    notes = list((await db.execute(stmt)).scalars().all())
    return {
        "items": [
            {
                "id": n.id,
                "triage_case_id": n.triage_case_id,
                "call_id": n.call_id,
                "agent_name": n.agent_name,
                "agent_ext": n.agent_ext,
                "supervisor_name": n.supervisor_name,
                "source": n.source,
                "category": n.category,
                "message": n.message,
                "is_read": bool(n.is_read),
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in notes
        ]
    }


@router.post("/coaching/{note_id}/read")
async def mark_coaching_note_read(
    note_id: int,
    db: AsyncSession = Depends(get_db),
):
    note = await db.get(QACoachingNote, note_id)
    if not note:
        raise HTTPException(status_code=404, detail="Koçluk notu bulunamadı.")
    note.is_read = True
    await db.commit()
    return {"status": "ok", "id": note_id}
