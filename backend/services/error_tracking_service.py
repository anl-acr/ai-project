"""
Nornia Enterprise Centralized Error Tracking & Management Service.

Captures backend unhandled exceptions, HTTP 5xx responses, and frontend React/JS
runtime errors (`window.onerror`, `unhandledrejection`, `ErrorBoundary`),
deduplicates them via deterministic SHA-256 fingerprints, persists them in
PostgreSQL (`system_error_events`), and provides Sentry-style triage workflows
(`open`, `investigating`, `resolved`, `ignored`) with multi-tenant isolation.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import re
import traceback
from typing import Any, Dict, List, Optional

from sqlalchemy import desc, func, or_, select, text

from backend.database.config import AsyncSessionLocal, engine
from backend.database.models import Base, SystemErrorEvent


_TABLE_READY = False
_UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
_NUM_RE = re.compile(r"\b\d{4,}\b")
_HEX_RE = re.compile(r"\b0x[0-9a-fA-F]+\b")
_SENSITIVE_KEYS = {
    "password",
    "pass",
    "secret",
    "token",
    "authorization",
    "cookie",
    "api_key",
    "apikey",
    "access_token",
    "refresh_token",
    "pin",
    "otp",
}


def _norm_tid(tenant_id: Optional[str]) -> str:
    t = str(tenant_id or "tenant-default").strip()
    return "tenant-default" if t in ("", "default") else t


def _tenant_filter(model_col, tenant_id: str):
    tid = _norm_tid(tenant_id)
    if tid in ("all", "global"):
        return None
    if tid == "tenant-default":
        return or_(model_col.in_(["tenant-default", "default"]), model_col.is_(None))
    return model_col == tid


def _sanitize_context(obj: Any, depth: int = 0) -> Any:
    if depth > 4:
        return "[truncated]"
    if isinstance(obj, dict):
        out = {}
        for k, v in list(obj.items())[:40]:
            kl = str(k).lower()
            if any(sk in kl for sk in _SENSITIVE_KEYS):
                out[str(k)] = "***REDACTED***"
            else:
                out[str(k)] = _sanitize_context(v, depth + 1)
        return out
    if isinstance(obj, list):
        return [_sanitize_context(x, depth + 1) for x in obj[:30]]
    if isinstance(obj, str):
        return obj[:1200]
    if isinstance(obj, (int, float, bool)) or obj is None:
        return obj
    return str(obj)[:400]


def normalize_error_message_for_fingerprint(message: str) -> str:
    s = (message or "").strip()
    s = _UUID_RE.sub("<UUID>", s)
    s = _HEX_RE.sub("<HEX>", s)
    s = _NUM_RE.sub("<NUM>", s)
    s = re.sub(r"\s+", " ", s)
    return s[:240]


def compute_error_fingerprint(
    *,
    tenant_id: str,
    source: str,
    error_type: str,
    endpoint: str,
    message: str,
) -> str:
    norm_ep = _NUM_RE.sub("{id}", _UUID_RE.sub("{uuid}", (endpoint or "").split("?")[0].strip()))[:200]
    norm_msg = normalize_error_message_for_fingerprint(message)
    raw = f"{_norm_tid(tenant_id)}|{(source or 'backend').lower()}|{(error_type or 'Exception')[:100]}|{norm_ep}|{norm_msg}"
    return hashlib.sha256(raw.encode("utf-8", errors="ignore")).hexdigest()[:32]


def compute_short_error_code(fingerprint: str) -> str:
    return f"ERR-{fingerprint[:8].upper()}"


async def ensure_error_events_table() -> None:
    global _TABLE_READY
    if _TABLE_READY:
        return
    try:
        async with engine.begin() as conn:
            await conn.run_sync(
                lambda sync_conn: Base.metadata.create_all(
                    bind=sync_conn,
                    tables=[SystemErrorEvent.__table__],
                    checkfirst=True,
                )
            )
        _TABLE_READY = True
    except Exception as e:
        print(f"[ErrorCenter] Table init warning: {e}")


def serialize_error_event(row: SystemErrorEvent, include_stack: bool = False) -> Dict[str, Any]:
    ctx_obj: Any = {}
    try:
        ctx_obj = json.loads(row.request_context or "{}")
    except Exception:
        ctx_obj = {"raw": str(row.request_context or "")[:500]}

    data = {
        "id": row.id,
        "error_code": row.error_code,
        "tenant_id": row.tenant_id or "tenant-default",
        "fingerprint": row.fingerprint,
        "source": row.source or "backend",
        "severity": row.severity or "error",
        "status": row.status or "open",
        "error_type": row.error_type or "Exception",
        "message": row.message or "",
        "http_method": row.http_method or "",
        "endpoint": row.endpoint or "",
        "status_code": int(row.status_code or 0),
        "client_ip": row.client_ip or "",
        "user_label": row.user_label or "",
        "user_agent": row.user_agent or "",
        "occurrence_count": int(row.occurrence_count or 1),
        "first_seen": (row.first_seen.isoformat() + "Z") if row.first_seen else None,
        "last_seen": (row.last_seen.isoformat() + "Z") if row.last_seen else None,
        "resolved_by": row.resolved_by or "",
        "resolved_at": (row.resolved_at.isoformat() + "Z") if row.resolved_at else None,
        "resolution_note": row.resolution_note or "",
    }
    if include_stack:
        data["stack_trace"] = row.stack_trace or ""
        data["request_context"] = ctx_obj
    else:
        # Include short preview so list rows can show snippet
        st = row.stack_trace or ""
        data["has_stack_trace"] = bool(st.strip())
    return data


async def record_error_event(
    *,
    source: str = "backend",
    severity: str = "error",
    error_type: str = "Exception",
    message: str = "",
    stack_trace: str = "",
    http_method: str = "",
    endpoint: str = "",
    status_code: int = 500,
    client_ip: str = "",
    user_label: str = "",
    user_agent: str = "",
    tenant_id: str = "tenant-default",
    request_context: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """
    Upserts a grouped error event into PostgreSQL.
    Never raises — safe to call inside global exception handlers & middleware.
    """
    try:
        await ensure_error_events_table()
        tid = _norm_tid(tenant_id)
        src = str(source or "backend").strip().lower()
        if src not in ("backend", "frontend", "sip", "worker"):
            src = "backend"
        sev = str(severity or "error").strip().lower()
        if sev not in ("critical", "error", "warning"):
            sev = "error"

        etype = str(error_type or "Exception").strip()[:160]
        msg = str(message or "").strip()[:2000]
        stack = str(stack_trace or "")[:12000]
        ep = str(endpoint or "").strip()[:300]
        method = str(http_method or "").strip().upper()[:16]
        ip = str(client_ip or "").strip()[:64]
        ulabel = str(user_label or "").strip()[:160]
        ua = str(user_agent or "").strip()[:300]
        ctx_json = json.dumps(_sanitize_context(request_context or {}), ensure_ascii=False)[:6000]

        fp = compute_error_fingerprint(
            tenant_id=tid,
            source=src,
            error_type=etype,
            endpoint=ep,
            message=msg,
        )
        now = datetime.datetime.utcnow()

        async with AsyncSessionLocal() as db:
            q = select(SystemErrorEvent).where(
                SystemErrorEvent.fingerprint == fp,
                SystemErrorEvent.tenant_id == tid,
            )
            res = await db.execute(q)
            existing = res.scalars().first()

            if existing:
                existing.occurrence_count = int(existing.occurrence_count or 1) + 1
                existing.last_seen = now
                if stack:
                    existing.stack_trace = stack
                if msg:
                    existing.message = msg
                if ip:
                    existing.client_ip = ip
                if ulabel:
                    existing.user_label = ulabel
                if ua:
                    existing.user_agent = ua
                if ctx_json and ctx_json != "{}":
                    existing.request_context = ctx_json
                # Elevate severity if a newer occurrence is more severe
                sev_rank = {"warning": 1, "error": 2, "critical": 3}
                if sev_rank.get(sev, 2) > sev_rank.get(existing.severity or "error", 2):
                    existing.severity = sev
                # Auto-reopen resolved issues when they recur (ignored stays ignored)
                if existing.status == "resolved":
                    existing.status = "open"
                    existing.resolved_at = None
                await db.commit()
                await db.refresh(existing)
                return serialize_error_event(existing, include_stack=False)

            row = SystemErrorEvent(
                error_code=compute_short_error_code(fp),
                tenant_id=tid,
                fingerprint=fp,
                source=src,
                severity=sev,
                status="open",
                error_type=etype,
                message=msg,
                stack_trace=stack,
                http_method=method,
                endpoint=ep,
                status_code=int(status_code or 0),
                client_ip=ip,
                user_label=ulabel,
                user_agent=ua,
                request_context=ctx_json,
                occurrence_count=1,
                first_seen=now,
                last_seen=now,
            )
            db.add(row)
            await db.commit()
            await db.refresh(row)
            return serialize_error_event(row, include_stack=False)
    except Exception as e:
        print(f"[ErrorCenter] record_error_event failed safely: {e}")
        return None


def format_exception_stack(exc: BaseException) -> str:
    try:
        return "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))[:12000]
    except Exception:
        return str(exc)[:2000]


async def list_error_events(
    *,
    tenant_id: str = "tenant-default",
    status: str = "all",
    severity: str = "all",
    source: str = "all",
    search: str = "",
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    await ensure_error_events_table()
    now = datetime.datetime.utcnow()
    since_24h = now - datetime.timedelta(hours=24)

    async with AsyncSessionLocal() as db:
        base_conds = []
        tf = _tenant_filter(SystemErrorEvent.tenant_id, tenant_id)
        if tf is not None:
            base_conds.append(tf)

        # KPI summary across the tenant (independent of list filter so cards stay informative)
        kpi_q = select(SystemErrorEvent)
        if base_conds:
            kpi_q = kpi_q.where(*base_conds)
        all_rows = (await db.execute(kpi_q)).scalars().all()

        open_count = 0
        investigating_count = 0
        resolved_count = 0
        ignored_count = 0
        critical_open_count = 0
        last_24h_occurrences = 0
        backend_count = 0
        frontend_count = 0
        endpoint_hits: Dict[str, int] = {}

        for r in all_rows:
            st = (r.status or "open").lower()
            if st == "open":
                open_count += 1
            elif st == "investigating":
                investigating_count += 1
            elif st == "resolved":
                resolved_count += 1
            elif st == "ignored":
                ignored_count += 1

            if st in ("open", "investigating") and (r.severity or "").lower() == "critical":
                critical_open_count += 1

            if r.last_seen and r.last_seen >= since_24h:
                last_24h_occurrences += int(r.occurrence_count or 1)

            if (r.source or "backend") == "frontend":
                frontend_count += 1
            else:
                backend_count += 1

            if r.endpoint and st in ("open", "investigating"):
                endpoint_hits[r.endpoint] = endpoint_hits.get(r.endpoint, 0) + int(r.occurrence_count or 1)

        top_endpoints = sorted(
            [{"endpoint": k, "count": v} for k, v in endpoint_hits.items()],
            key=lambda x: x["count"],
            reverse=True,
        )[:6]

        # Filtered list query
        conds = list(base_conds)
        if status and status != "all":
            conds.append(SystemErrorEvent.status == status)
        if severity and severity != "all":
            conds.append(SystemErrorEvent.severity == severity)
        if source and source != "all":
            conds.append(SystemErrorEvent.source == source)
        if search and search.strip():
            like_pat = f"%{search.strip()}%"
            conds.append(
                or_(
                    SystemErrorEvent.error_code.ilike(like_pat),
                    SystemErrorEvent.error_type.ilike(like_pat),
                    SystemErrorEvent.message.ilike(like_pat),
                    SystemErrorEvent.endpoint.ilike(like_pat),
                    SystemErrorEvent.user_label.ilike(like_pat),
                    SystemErrorEvent.client_ip.ilike(like_pat),
                )
            )

        count_q = select(func.count(SystemErrorEvent.id))
        if conds:
            count_q = count_q.where(*conds)
        total_filtered = int((await db.execute(count_q)).scalar() or 0)

        list_q = select(SystemErrorEvent)
        if conds:
            list_q = list_q.where(*conds)
        list_q = (
            list_q.order_by(desc(SystemErrorEvent.last_seen), desc(SystemErrorEvent.id))
            .offset(max(0, int(offset or 0)))
            .limit(max(1, min(300, int(limit or 100))))
        )
        rows = (await db.execute(list_q)).scalars().all()

        return {
            "summary": {
                "total_groups": len(all_rows),
                "open_count": open_count,
                "investigating_count": investigating_count,
                "resolved_count": resolved_count,
                "ignored_count": ignored_count,
                "critical_open_count": critical_open_count,
                "last_24h_occurrences": last_24h_occurrences,
                "backend_count": backend_count,
                "frontend_count": frontend_count,
                "top_endpoints": top_endpoints,
            },
            "total": total_filtered,
            "items": [serialize_error_event(r, include_stack=False) for r in rows],
        }


async def get_error_event_detail(error_id: int, tenant_id: str = "tenant-default") -> Optional[Dict[str, Any]]:
    await ensure_error_events_table()
    async with AsyncSessionLocal() as db:
        q = select(SystemErrorEvent).where(SystemErrorEvent.id == int(error_id))
        tf = _tenant_filter(SystemErrorEvent.tenant_id, tenant_id)
        if tf is not None:
            q = q.where(tf)
        row = (await db.execute(q)).scalars().first()
        if not row:
            return None
        return serialize_error_event(row, include_stack=True)


async def update_error_event_status(
    *,
    error_id: int,
    tenant_id: str,
    status: str,
    resolution_note: Optional[str] = None,
    actor: str = "admin",
) -> Optional[Dict[str, Any]]:
    await ensure_error_events_table()
    st = str(status or "open").strip().lower()
    if st not in ("open", "investigating", "resolved", "ignored"):
        raise ValueError("Geçersiz hata durumu.")

    async with AsyncSessionLocal() as db:
        q = select(SystemErrorEvent).where(SystemErrorEvent.id == int(error_id))
        tf = _tenant_filter(SystemErrorEvent.tenant_id, tenant_id)
        if tf is not None:
            q = q.where(tf)
        row = (await db.execute(q)).scalars().first()
        if not row:
            return None

        row.status = st
        if resolution_note is not None:
            row.resolution_note = str(resolution_note).strip()[:2000]
        if st in ("resolved", "ignored"):
            row.resolved_by = str(actor or "admin")[:120]
            row.resolved_at = datetime.datetime.utcnow()
        elif st == "open":
            row.resolved_at = None

        await db.commit()
        await db.refresh(row)
        return serialize_error_event(row, include_stack=True)


async def bulk_update_error_status(
    *,
    ids: List[int],
    tenant_id: str,
    status: str,
    actor: str = "admin",
) -> int:
    await ensure_error_events_table()
    st = str(status or "resolved").strip().lower()
    if st not in ("open", "investigating", "resolved", "ignored"):
        raise ValueError("Geçersiz hata durumu.")
    clean_ids = [int(x) for x in ids if str(x).isdigit()]
    if not clean_ids:
        return 0

    now = datetime.datetime.utcnow()
    async with AsyncSessionLocal() as db:
        q = select(SystemErrorEvent).where(SystemErrorEvent.id.in_(clean_ids))
        tf = _tenant_filter(SystemErrorEvent.tenant_id, tenant_id)
        if tf is not None:
            q = q.where(tf)
        rows = (await db.execute(q)).scalars().all()
        for row in rows:
            row.status = st
            if st in ("resolved", "ignored"):
                row.resolved_by = str(actor or "admin")[:120]
                row.resolved_at = now
            elif st == "open":
                row.resolved_at = None
        await db.commit()
        return len(rows)


async def delete_error_event(error_id: int, tenant_id: str = "tenant-default") -> bool:
    await ensure_error_events_table()
    async with AsyncSessionLocal() as db:
        q = select(SystemErrorEvent).where(SystemErrorEvent.id == int(error_id))
        tf = _tenant_filter(SystemErrorEvent.tenant_id, tenant_id)
        if tf is not None:
            q = q.where(tf)
        row = (await db.execute(q)).scalars().first()
        if not row:
            return False
        await db.delete(row)
        await db.commit()
        return True


async def purge_error_events(
    *,
    tenant_id: str = "tenant-default",
    scope: str = "resolved",  # resolved | ignored | all
) -> int:
    await ensure_error_events_table()
    sc = str(scope or "resolved").strip().lower()
    async with AsyncSessionLocal() as db:
        q = select(SystemErrorEvent)
        tf = _tenant_filter(SystemErrorEvent.tenant_id, tenant_id)
        if tf is not None:
            q = q.where(tf)
        if sc == "resolved":
            q = q.where(SystemErrorEvent.status == "resolved")
        elif sc == "ignored":
            q = q.where(SystemErrorEvent.status == "ignored")
        elif sc == "resolved_and_ignored":
            q = q.where(SystemErrorEvent.status.in_(["resolved", "ignored"]))
        elif sc != "all":
            raise ValueError("Geçersiz temizleme kapsamı.")

        rows = (await db.execute(q)).scalars().all()
        cnt = len(rows)
        for r in rows:
            await db.delete(r)
        await db.commit()
        return cnt
