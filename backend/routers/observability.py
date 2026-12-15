"""
Nornia Enterprise Observability & Protection Router:
  1. Global API Rate Limiter Management (`/api/system/rate-limit/*`)
  2. Centralized Error Tracking & Triage Center (`/api/system/errors/*`)
"""

from __future__ import annotations

import time
import uuid
from collections import defaultdict, deque
from typing import Any, Deque, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from backend.services.rate_limit_service import (
    block_ip_temporarily,
    clear_rate_limit_violations,
    evaluate_request_rate_limit,
    get_rate_limit_config,
    get_rate_limit_telemetry,
    save_rate_limit_config,
    unblock_ip,
)
from backend.services.error_tracking_service import (
    bulk_update_error_status,
    delete_error_event,
    get_error_event_detail,
    list_error_events,
    purge_error_events,
    record_error_event,
    update_error_event_status,
)

router = APIRouter(tags=["Observability & Rate Limit"])

# Independent anti-flood guard for public frontend error ingest (20 reports / 60s per IP)
_INGEST_BUCKETS: Dict[str, Deque[float]] = defaultdict(deque)


def _extract_tenant(request: Request) -> str:
    auth_u = getattr(request.state, "auth_user", None)
    hdr_tid = (
        request.headers.get("X-Tenant-ID")
        or request.headers.get("Tenant-ID")
        or request.query_params.get("tenant_id")
        or ""
    ).strip()
    if isinstance(auth_u, dict):
        # Provider root may inspect a specific tenant via the UI tenant switcher
        if bool(auth_u.get("root")) and hdr_tid:
            return hdr_tid
        if auth_u.get("tid"):
            return str(auth_u["tid"])
    return hdr_tid or "tenant-default"


def _extract_actor(request: Request) -> str:
    auth_u = getattr(request.state, "auth_user", None)
    if isinstance(auth_u, dict):
        return str(auth_u.get("sub") or auth_u.get("uid") or "admin")
    return str(request.headers.get("X-User-ID") or "admin")


def _extract_client_ip(request: Request) -> str:
    try:
        from backend.main import extract_client_ip
        return extract_client_ip(request)
    except Exception:
        return request.client.host if request.client else "127.0.0.1"


def _require_permission(request: Request, perm_code: str) -> None:
    """Enforces granular RBAC permission (e.g. api_rate_limit:write, error_center:delete)."""
    auth_u = getattr(request.state, "auth_user", None)
    if not isinstance(auth_u, dict):
        raise HTTPException(status_code=401, detail="Oturum doğrulaması gerekli.")
    role_code = str(auth_u.get("role") or "").strip().lower()
    if role_code in ("admin", "superadmin", "root", "provider_root"):
        return
    try:
        from backend.main import settings_db
        roles = settings_db.get("roles") or []
        for r in roles:
            if str(r.get("role_code") or "").strip().lower() == role_code:
                perms = r.get("permissions") or []
                if "*" in perms or perm_code in perms:
                    return
                raise HTTPException(
                    status_code=403,
                    detail=f"Bu işlem için '{perm_code}' yetkisi gereklidir.",
                )
    except HTTPException:
        raise
    except Exception:
        pass
    raise HTTPException(status_code=403, detail=f"Bu işlem için '{perm_code}' yetkisi gereklidir.")


# =============================================================================
# 1. API RATE LIMITER MANAGEMENT ENDPOINTS
# =============================================================================


class RateLimitRuleSchema(BaseModel):
    id: Optional[str] = None
    name: str
    path_prefix: str
    methods: List[str] = Field(default_factory=lambda: ["ALL"])
    max_requests: int = 60
    window_seconds: int = 60
    scope: str = "user_or_ip"
    action: str = "block"
    enabled: bool = True
    description: str = ""


class RateLimitConfigUpdateSchema(BaseModel):
    enabled: Optional[bool] = None
    default_requests_per_minute: Optional[int] = None
    burst_limit_10s: Optional[int] = None
    strategy: Optional[str] = None
    include_headers: Optional[bool] = None
    whitelist_ips: Optional[List[str]] = None
    exempt_prefixes: Optional[List[str]] = None
    auto_block_enabled: Optional[bool] = None
    auto_block_threshold: Optional[int] = None
    auto_block_minutes: Optional[int] = None
    custom_rules: Optional[List[Dict[str, Any]]] = None


class RateLimitBlockIpSchema(BaseModel):
    ip: str
    minutes: int = 30
    reason: str = "Yönetici tarafından manuel geçici engel"


class RateLimitUnblockIpSchema(BaseModel):
    ip: str


class RateLimitTestSchema(BaseModel):
    path: str = "/api/calls"
    method: str = "GET"
    client_ip: str = "203.0.113.10"
    user_id: str = ""


@router.get("/api/system/rate-limit/config")
async def get_rate_limit_panel_data(
    request: Request,
    violations_limit: int = Query(100, ge=10, le=500),
):
    _require_permission(request, "api_rate_limit:read")
    cfg = get_rate_limit_config()
    telemetry = get_rate_limit_telemetry(limit_violations=violations_limit)
    return {"config": cfg, "telemetry": telemetry}


@router.post("/api/system/rate-limit/config")
async def update_rate_limit_panel_config(
    request: Request,
    payload: RateLimitConfigUpdateSchema,
):
    _require_permission(request, "api_rate_limit:write")
    current = get_rate_limit_config()
    updates = payload.dict(exclude_none=True)
    current.update(updates)
    saved = save_rate_limit_config(current)
    return {"status": "ok", "config": saved}


@router.post("/api/system/rate-limit/rules")
async def upsert_rate_limit_rule(
    request: Request,
    rule: RateLimitRuleSchema,
):
    _require_permission(request, "api_rate_limit:write")
    cfg = get_rate_limit_config()
    rules = list(cfg.get("custom_rules") or [])
    r_dict = rule.dict()
    if not r_dict.get("id"):
        r_dict["id"] = f"rule-{uuid.uuid4().hex[:8]}"

    updated = False
    for idx, existing in enumerate(rules):
        if existing.get("id") == r_dict["id"]:
            rules[idx] = r_dict
            updated = True
            break
    if not updated:
        rules.append(r_dict)

    cfg["custom_rules"] = rules
    saved = save_rate_limit_config(cfg)
    return {"status": "ok", "rule_id": r_dict["id"], "config": saved}


@router.delete("/api/system/rate-limit/rules/{rule_id}")
async def delete_rate_limit_rule(request: Request, rule_id: str):
    _require_permission(request, "api_rate_limit:delete")
    cfg = get_rate_limit_config()
    rules = [r for r in (cfg.get("custom_rules") or []) if r.get("id") != rule_id]
    cfg["custom_rules"] = rules
    saved = save_rate_limit_config(cfg)
    return {"status": "ok", "config": saved}


@router.post("/api/system/rate-limit/block")
async def manual_block_ip_endpoint(request: Request, payload: RateLimitBlockIpSchema):
    _require_permission(request, "api_rate_limit:write")
    try:
        entry = block_ip_temporarily(payload.ip, payload.minutes, payload.reason)
        return {"status": "ok", "blocked": entry}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/api/system/rate-limit/unblock")
async def manual_unblock_ip_endpoint(request: Request, payload: RateLimitUnblockIpSchema):
    _require_permission(request, "api_rate_limit:write")
    existed = unblock_ip(payload.ip)
    try:
        from backend.services.auth_service import clear_login_failures_for_ip
        cleared_login = clear_login_failures_for_ip(payload.ip)
        existed = bool(existed or cleared_login > 0)
    except Exception:
        pass
    return {"status": "ok", "unblocked": payload.ip, "existed": existed}


@router.delete("/api/system/rate-limit/violations")
async def clear_violations_endpoint(request: Request):
    _require_permission(request, "api_rate_limit:delete")
    cleared = clear_rate_limit_violations()
    return {"status": "ok", "cleared": cleared}


@router.post("/api/system/rate-limit/test")
async def simulate_rate_limit_endpoint(request: Request, payload: RateLimitTestSchema):
    _require_permission(request, "api_rate_limit:read")
    path = payload.path if payload.path.startswith("/") else "/" + payload.path
    res = evaluate_request_rate_limit(
        path=path,
        method=payload.method,
        client_ip=payload.client_ip,
        user_id=payload.user_id,
        tenant_id=_extract_tenant(request),
        dry_run=True,
    )
    return {"status": "ok", "simulation": res}


# =============================================================================
# 2. CENTRALIZED ERROR MANAGEMENT CENTER ENDPOINTS
# =============================================================================


class FrontendErrorIngestSchema(BaseModel):
    source: str = "frontend"
    severity: str = "error"
    error_type: str = "FrontendError"
    message: str
    stack_trace: str = ""
    endpoint: str = ""
    http_method: str = ""
    status_code: int = 0
    request_context: Optional[Dict[str, Any]] = None


class ErrorStatusPatchSchema(BaseModel):
    status: str  # open | investigating | resolved | ignored
    resolution_note: Optional[str] = None


class ErrorBulkStatusSchema(BaseModel):
    ids: List[int]
    status: str


class ErrorPurgeSchema(BaseModel):
    scope: str = "resolved"  # resolved | ignored | resolved_and_ignored | all


@router.post("/api/system/errors/ingest")
async def ingest_client_error_endpoint(request: Request, payload: FrontendErrorIngestSchema):
    """
    Receives runtime JS / React ErrorBoundary / Unhandled Promise errors from the frontend.
    Protected by an independent 20 req/min per-IP flood cap so crash loops never overwhelm PostgreSQL.
    """
    ip = _extract_client_ip(request)
    now = time.time()
    dq = _INGEST_BUCKETS[ip]
    while dq and now - dq[0] > 60.0:
        dq.popleft()
    if len(dq) >= 20:
        return {"status": "throttled", "recorded": False}
    dq.append(now)

    auth_u = getattr(request.state, "auth_user", None)
    is_authed = isinstance(auth_u, dict) and bool(auth_u.get("uid"))
    # Unauthenticated login-page reports are strictly clamped to frontend/error/tenant-default
    # so anonymous callers cannot poison arbitrary tenants or trigger fake backend/critical alerts.
    if is_authed:
        tid = _extract_tenant(request)
        actor = _extract_actor(request)
        safe_source = payload.source or "frontend"
        safe_severity = payload.severity or "error"
    else:
        tid = "tenant-default"
        actor = "anonymous-login"
        safe_source = "frontend"
        safe_severity = "error" if (payload.severity or "error") != "warning" else "warning"
    ua = request.headers.get("user-agent", "")

    recorded = await record_error_event(
        source=safe_source,
        severity=safe_severity,
        error_type=payload.error_type or "FrontendError",
        message=payload.message,
        stack_trace=payload.stack_trace,
        http_method=payload.http_method,
        endpoint=payload.endpoint,
        status_code=payload.status_code,
        client_ip=ip,
        user_label=actor,
        user_agent=ua,
        tenant_id=tid,
        request_context=payload.request_context or {},
    )
    return {
        "status": "ok",
        "recorded": bool(recorded),
        "error_code": recorded.get("error_code") if recorded else None,
    }


@router.get("/api/system/errors")
async def list_system_errors_endpoint(
    request: Request,
    status: str = Query("all"),
    severity: str = Query("all"),
    source: str = Query("all"),
    search: str = Query(""),
    limit: int = Query(100, ge=1, le=300),
    offset: int = Query(0, ge=0),
):
    _require_permission(request, "error_center:read")
    tid = _extract_tenant(request)
    return await list_error_events(
        tenant_id=tid,
        status=status,
        severity=severity,
        source=source,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/api/system/errors/{error_id}")
async def get_system_error_detail_endpoint(request: Request, error_id: int):
    _require_permission(request, "error_center:read")
    tid = _extract_tenant(request)
    detail = await get_error_event_detail(error_id, tenant_id=tid)
    if not detail:
        raise HTTPException(status_code=404, detail="Hata kaydı bulunamadı.")
    return detail


@router.patch("/api/system/errors/{error_id}")
async def patch_system_error_endpoint(
    request: Request,
    error_id: int,
    payload: ErrorStatusPatchSchema,
):
    _require_permission(request, "error_center:write")
    tid = _extract_tenant(request)
    actor = _extract_actor(request)
    try:
        updated = await update_error_event_status(
            error_id=error_id,
            tenant_id=tid,
            status=payload.status,
            resolution_note=payload.resolution_note,
            actor=actor,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    if not updated:
        raise HTTPException(status_code=404, detail="Hata kaydı bulunamadı.")
    return {"status": "ok", "item": updated}


@router.post("/api/system/errors/bulk-status")
async def bulk_update_system_errors_endpoint(request: Request, payload: ErrorBulkStatusSchema):
    _require_permission(request, "error_center:write")
    tid = _extract_tenant(request)
    actor = _extract_actor(request)
    try:
        updated_count = await bulk_update_error_status(
            ids=payload.ids,
            tenant_id=tid,
            status=payload.status,
            actor=actor,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    return {"status": "ok", "updated": updated_count}


@router.delete("/api/system/errors/{error_id}")
async def delete_system_error_endpoint(request: Request, error_id: int):
    _require_permission(request, "error_center:delete")
    tid = _extract_tenant(request)
    deleted = await delete_error_event(error_id, tenant_id=tid)
    if not deleted:
        raise HTTPException(status_code=404, detail="Hata kaydı bulunamadı.")
    return {"status": "ok", "deleted": error_id}


@router.post("/api/system/errors/purge")
async def purge_system_errors_endpoint(request: Request, payload: ErrorPurgeSchema):
    _require_permission(request, "error_center:delete")
    tid = _extract_tenant(request)
    try:
        deleted_count = await purge_error_events(tenant_id=tid, scope=payload.scope)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    return {"status": "ok", "deleted_count": deleted_count}


@router.post("/api/system/errors/test")
async def create_test_error_endpoint(request: Request):
    _require_permission(request, "error_center:write")
    tid = _extract_tenant(request)
    actor = _extract_actor(request)
    ip = _extract_client_ip(request)
    recorded = await record_error_event(
        source="backend",
        severity="warning",
        error_type="TestDiagnosticError",
        message="Merkezi Hata Yönetim Merkezi doğrulama testi başarıyla kaydedildi.",
        stack_trace=(
            "Traceback (most recent call last):\n"
            "  File \"backend/routers/observability.py\", in create_test_error_endpoint\n"
            "    raise TestDiagnosticError(\"Merkezi Hata Yönetim Merkezi doğrulama testi\")\n"
            "TestDiagnosticError: Sistem izleme hattı aktif ve sağlıklı."
        ),
        http_method="POST",
        endpoint="/api/system/errors/test",
        status_code=500,
        client_ip=ip,
        user_label=actor,
        user_agent=request.headers.get("user-agent", ""),
        tenant_id=tid,
        request_context={"triggered_by": actor, "diagnostic": True},
    )
    return {"status": "ok", "item": recorded}


# =============================================================================
# 3. OBSERVABILITY ALERTS, PROMETHEUS /api/metrics & MOBILE VOIP PUSH GATEWAY
# =============================================================================


class ObservabilityAlertsSchema(BaseModel):
    enabled: Optional[bool] = None
    webhook_url: Optional[str] = None
    email_recipients: Optional[List[str]] = None
    alert_on_critical_error: Optional[bool] = None
    alert_on_ip_quarantine: Optional[bool] = None
    cooldown_seconds: Optional[int] = None
    error_retention_days: Optional[int] = None


class MobilePushConfigSchema(BaseModel):
    enabled: Optional[bool] = None
    apns_enabled: Optional[bool] = None
    apns_sandbox: Optional[bool] = None
    apns_team_id: Optional[str] = None
    apns_key_id: Optional[str] = None
    apns_bundle_id: Optional[str] = None
    apns_p8_key: Optional[str] = None
    fcm_enabled: Optional[bool] = None
    fcm_project_id: Optional[str] = None
    fcm_service_account_json: Optional[str] = None
    fcm_legacy_server_key: Optional[str] = None


class MobilePushTokenRegisterSchema(BaseModel):
    extension: str
    platform: str  # ios | android
    push_token: str
    device_name: str = ""


class MobilePushTestSchema(BaseModel):
    extension: str
    caller_number: str = "+908503607390"
    caller_name: str = "Nornia Push Test"


@router.get("/api/system/observability/alerts")
async def get_observability_alerts_endpoint(request: Request):
    _require_permission(request, "error_center:read")
    from backend.services.error_tracking_service import get_observability_alert_config
    from backend.services.redis_state import is_redis_active
    return {
        "config": get_observability_alert_config(),
        "redis_active": is_redis_active(),
    }


@router.post("/api/system/observability/alerts")
async def update_observability_alerts_endpoint(request: Request, payload: ObservabilityAlertsSchema):
    _require_permission(request, "error_center:write")
    from backend.services.error_tracking_service import save_observability_alert_config
    saved = save_observability_alert_config(payload.dict(exclude_none=True))
    return {"status": "ok", "config": saved}


@router.get("/api/metrics")
async def prometheus_metrics_endpoint(request: Request):
    """Standard Prometheus text exposition format for Grafana / Prometheus scraping."""
    from fastapi.responses import PlainTextResponse
    from backend.services.redis_state import is_redis_active

    tel = get_rate_limit_telemetry(limit_violations=10)
    counters = tel.get("counters") or {}
    err_data = await list_error_events(tenant_id="all", limit=1, offset=0)
    err_sum = err_data.get("summary") or {}
    redis_up = 1 if is_redis_active() else 0

    lines = [
        "# HELP nornia_http_rate_limit_requests_total Total HTTP requests evaluated by rate limiter",
        "# TYPE nornia_http_rate_limit_requests_total counter",
        f'nornia_http_rate_limit_requests_total{{action="allowed"}} {int(counters.get("allowed", 0))}',
        f'nornia_http_rate_limit_requests_total{{action="blocked"}} {int(counters.get("blocked", 0))}',
        f'nornia_http_rate_limit_requests_total{{action="logged_only"}} {int(counters.get("logged_only", 0))}',
        f'nornia_http_rate_limit_requests_total{{action="exempt"}} {int(counters.get("exempt", 0))}',
        "# HELP nornia_http_rate_limit_quarantined_ips Currently quarantined IP count",
        "# TYPE nornia_http_rate_limit_quarantined_ips gauge",
        f'nornia_http_rate_limit_quarantined_ips {len(tel.get("blocked_ips") or [])}',
        "# HELP nornia_error_center_groups Error groups by status",
        "# TYPE nornia_error_center_groups gauge",
        f'nornia_error_center_groups{{status="open"}} {int(err_sum.get("open_count", 0))}',
        f'nornia_error_center_groups{{status="investigating"}} {int(err_sum.get("investigating_count", 0))}',
        f'nornia_error_center_groups{{status="resolved"}} {int(err_sum.get("resolved_count", 0))}',
        f'nornia_error_center_groups{{status="critical_open"}} {int(err_sum.get("critical_open_count", 0))}',
        "# HELP nornia_redis_connected Whether Redis shared state backend is connected (1=yes, 0=no)",
        "# TYPE nornia_redis_connected gauge",
        f"nornia_redis_connected {redis_up}",
        "",
    ]
    return PlainTextResponse("\n".join(lines), media_type="text/plain; version=0.0.4")


@router.get("/api/system/mobile-push/config")
async def get_mobile_push_config_endpoint(request: Request):
    _require_permission(request, "api_rate_limit:read")
    from backend.services.mobile_push_service import get_mobile_push_config
    cfg = dict(get_mobile_push_config())
    # Mask sensitive keys when returning to UI
    for sec_k in ("apns_p8_key", "fcm_service_account_json", "fcm_legacy_server_key"):
        if cfg.get(sec_k):
            cfg[sec_k] = "***"
    return {"config": cfg}


@router.post("/api/system/mobile-push/config")
async def save_mobile_push_config_endpoint(request: Request, payload: MobilePushConfigSchema):
    _require_permission(request, "api_rate_limit:write")
    from backend.services.mobile_push_service import save_mobile_push_config
    saved = save_mobile_push_config(payload.dict(exclude_none=True))
    return {"status": "ok", "enabled": bool(saved.get("enabled"))}


@router.post("/api/system/mobile-push/register-token")
async def register_mobile_push_token_endpoint(request: Request, payload: MobilePushTokenRegisterSchema):
    from backend.services.mobile_push_service import register_mobile_push_token
    tid = _extract_tenant(request)
    try:
        rec = register_mobile_push_token(
            extension=payload.extension,
            platform=payload.platform,
            push_token=payload.push_token,
            tenant_id=tid,
            device_name=payload.device_name,
        )
        return {"status": "ok", "device": rec}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/api/system/mobile-push/test")
async def test_mobile_push_endpoint(request: Request, payload: MobilePushTestSchema):
    _require_permission(request, "api_rate_limit:write")
    from backend.services.mobile_push_service import dispatch_incoming_call_push
    tid = _extract_tenant(request)
    results = await dispatch_incoming_call_push(
        extension=payload.extension,
        caller_number=payload.caller_number,
        caller_name=payload.caller_name,
        call_id=f"test-{uuid.uuid4().hex[:8]}",
        tenant_id=tid,
    )
    return {"status": "ok", "dispatched": len(results), "results": results}


@router.get("/api/settings/custom-apis/logs")
async def get_custom_api_live_logs_endpoint(request: Request, limit: int = Query(50, ge=1, le=200)):
    """Returns real tenant-scoped external/custom API invocation logs (replaces hardcoded UI mocks)."""
    from backend.main import settings_db, is_default_tenant
    tid = _extract_tenant(request)
    raw = settings_db.get("external_api_logs") or []
    out = []
    for row in raw:
        if not isinstance(row, dict):
            continue
        r_tid = str(row.get("tenant_id") or "tenant-default")
        if tid in ("all", "global") or (is_default_tenant(tid) and is_default_tenant(r_tid)) or r_tid == tid:
            out.append(row)
        if len(out) >= limit:
            break
    return {"logs": out}


# =============================================================================
# 4. INTERACTIVE UAT / ACCEPTANCE TEST CENTER PERSISTENCE
# =============================================================================


class UatProgressSaveSchema(BaseModel):
    results: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    current_test_id: str = "UAT-01.1"
    tester_name: str = ""
    updated_at: Optional[str] = None


@router.get("/api/system/uat-progress")
async def get_uat_progress_endpoint(request: Request):
    _require_permission(request, "uat_qa_center:read")
    from backend.main import settings_db
    tid = _extract_tenant(request)
    store = settings_db.get("uat_qa_progress") or {}
    if not isinstance(store, dict):
        store = {}
    data = store.get(tid) or {"results": {}, "current_test_id": "UAT-01.1", "tester_name": "", "updated_at": None}
    return {"status": "ok", "progress": data}


@router.post("/api/system/uat-progress")
async def save_uat_progress_endpoint(request: Request, payload: UatProgressSaveSchema):
    _require_permission(request, "uat_qa_center:write")
    import datetime as _dt
    from backend.main import settings_db, save_settings
    tid = _extract_tenant(request)
    actor = _extract_actor(request)
    store = settings_db.setdefault("uat_qa_progress", {})
    if not isinstance(store, dict):
        store = {}
        settings_db["uat_qa_progress"] = store
    entry = {
        "results": payload.results or {},
        "current_test_id": payload.current_test_id or "UAT-01.1",
        "tester_name": payload.tester_name or actor,
        "updated_at": _dt.datetime.utcnow().isoformat() + "Z",
    }
    store[tid] = entry
    save_settings(settings_db)
    return {"status": "ok", "progress": entry}


@router.delete("/api/system/uat-progress")
async def reset_uat_progress_endpoint(request: Request):
    _require_permission(request, "uat_qa_center:delete")
    from backend.main import settings_db, save_settings
    tid = _extract_tenant(request)
    store = settings_db.get("uat_qa_progress")
    if isinstance(store, dict):
        store.pop(tid, None)
        save_settings(settings_db)
    return {"status": "ok", "reset": True}


@router.post("/api/system/uat-quick-check")
async def run_uat_quick_check_endpoint(request: Request):
    """Runs fast live infrastructure checks directly from the UAT panel UI."""
    _require_permission(request, "uat_qa_center:read")
    import shutil
    import subprocess
    from backend.services.redis_state import is_redis_active

    checks = []
    # 1. Redis
    redis_ok = is_redis_active()
    checks.append({
        "name": "Redis Paylaşımlı Güvenlik Katmanı",
        "status": "pass" if redis_ok else "warn",
        "detail": "Bağlı (nornia_redis_connected=1)" if redis_ok else "Pasif (RAM fallback)",
    })
    # 2. Disk
    try:
        du = shutil.disk_usage("/")
        free_gb = round(du.free / (1024 ** 3), 1)
        free_pct = round((du.free / du.total) * 100, 1)
        checks.append({
            "name": "Sunucu Disk Alanı (/)",
            "status": "pass" if free_pct >= 15 else ("warn" if free_pct >= 8 else "fail"),
            "detail": f"Boş: {free_gb} GB (%{free_pct})",
        })
    except Exception:
        pass
    # 3. Asterisk
    if shutil.which("asterisk"):
        try:
            r_up = subprocess.run(["asterisk", "-rx", "core show uptime"], capture_output=True, text=True, timeout=3)
            ok_ast = r_up.returncode == 0 and "System uptime" in r_up.stdout
            checks.append({
                "name": "Asterisk Santral Çekirdeği",
                "status": "pass" if ok_ast else "fail",
                "detail": r_up.stdout.strip().splitlines()[0] if ok_ast else "Erişilemedi",
            })
            r_tr = subprocess.run(["asterisk", "-rx", "pjsip show registrations"], capture_output=True, text=True, timeout=3)
            tr_ok = r_tr.returncode == 0 and "Registered" in r_tr.stdout
            checks.append({
                "name": "PJSIP Dış Hat (Trunk) Kaydı",
                "status": "pass" if tr_ok else "warn",
                "detail": "Registered (Aktif)" if tr_ok else "Kayıtlı trunk görünmüyor",
            })
        except Exception as e:
            checks.append({"name": "Asterisk Kontrolü", "status": "warn", "detail": str(e)[:120]})
    # 4. Rate Limit
    rl_cfg = get_rate_limit_config()
    checks.append({
        "name": "Global API Rate Limit",
        "status": "pass" if rl_cfg.get("enabled") else "warn",
        "detail": f"Aktif ({rl_cfg.get('default_requests_per_minute')}/dk)" if rl_cfg.get("enabled") else "Devre Dışı",
    })
    # 5. Open Critical Errors
    tid = _extract_tenant(request)
    err_data = await list_error_events(tenant_id=tid, status="open", limit=1, offset=0)
    err_sum = err_data.get("summary") or {}
    open_c = int(err_sum.get("open_count") or 0)
    crit_c = int(err_sum.get("critical_open_count") or 0)
    checks.append({
        "name": "Merkezi Hata Yönetimi (Açık Hatalar)",
        "status": "pass" if open_c == 0 else ("fail" if crit_c > 0 else "warn"),
        "detail": f"Açık: {open_c}, Kritik: {crit_c}",
    })
    return {"status": "ok", "checks": checks}

