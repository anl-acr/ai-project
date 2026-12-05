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
    if isinstance(auth_u, dict) and auth_u.get("tid"):
        return str(auth_u["tid"])
    return (
        request.headers.get("X-Tenant-ID")
        or request.headers.get("Tenant-ID")
        or request.query_params.get("tenant_id")
        or "tenant-default"
    )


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

    tid = _extract_tenant(request)
    actor = _extract_actor(request)
    ua = request.headers.get("user-agent", "")

    recorded = await record_error_event(
        source=payload.source or "frontend",
        severity=payload.severity or "error",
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
