"""
Nornia Enterprise Global API Rate Limiter Engine.

Provides thread-safe, in-memory sliding-window HTTP rate limiting across all
FastAPI `/api/*` endpoints with:
  - Global per-minute limit + short 10-second burst protection
  - Configurable scoping strategy: IP, User-or-IP, Tenant+IP
  - Custom per-endpoint / prefix rules (e.g., Auth/Login, AI/LLM, Webhooks, Exports)
  - Safe built-in exemptions for Asterisk dialplan callbacks, TFTP/HTTP phone
    provisioning, health checks, and whitelisted IPs / CIDRs
  - Automatic temporary IP quarantine after repeated 429 violations + manual IP block/unblock
  - Live violation ring buffer & per-minute request/block telemetry for the admin UI
  - Dry-run rule simulator for testing any path + method + IP combination
"""

from __future__ import annotations

import copy
import datetime
import ipaddress
import threading
import time
import uuid
from collections import Counter, defaultdict, deque
from typing import Any, Deque, Dict, List, Optional, Tuple


DEFAULT_EXEMPT_PREFIXES: List[str] = [
    "/api/health",
    "/api/system/health",
    "/api/system/ready",
    "/api/version",
    "/api/settings/version",
    "/api/calls/register",
    "/api/calls/end",
    "/api/calls/ivr-event",
    "/api/calls/mark_transfer_leg",
    "/api/subscriber/resolve_forwarding",
    "/api/subscriber/resolve_agent_ring_targets",
    "/api/subscriber/resolve_feature_code",
    "/api/subscriber/dial_feature_code",
    "/api/acl/",
    "/api/trunks/resolve_outbound_dial",
    "/api/trunks/check_emergency",
    "/api/queues/evaluate_routing",
    "/api/queues/resolve_display_name",
    "/api/ring-groups/",
    "/api/inbound/resolve_trunk_forward",
    "/api/voicemail/",
    "/api/hotdesk/",
    "/api/prov/",
    "/api/phonebook/",
    "/api/tftp-root/",
    "/tftp-root/",
    "/uploads/",
    "/static/",
    "/sdk/",
    "/SEP",
    "/sep",
    "/spa",
    "/SPA",
    "/XMLDefault",
    "/xmldefault",
    "/softkeys",
    "/SoftKey",
    "/dialplan.xml",
    "/DefaultFP",
    "/api/system/rate-limit",
    "/api/system/errors",
    "/api/settings/needs-apply",
    "/api/webrtc/",
]


DEFAULT_CUSTOM_RULES: List[Dict[str, Any]] = [
    {
        "id": "rule-auth-strict",
        "name": "Kimlik Doğrulama & Giriş Koruması",
        "path_prefix": "/api/auth/",
        "methods": ["POST"],
        "max_requests": 30,
        "window_seconds": 60,
        "scope": "ip",
        "action": "block",
        "enabled": True,
        "description": "Giriş, 2FA ve parola sıfırlama uç noktalarını kaba kuvvet (brute-force) saldırılarına karşı sınırlar.",
    },
    {
        "id": "rule-ai-llm",
        "name": "Yapay Zeka & LLM Üretim Koruması",
        "path_prefix": "/api/ai/",
        "methods": ["POST", "PUT"],
        "max_requests": 45,
        "window_seconds": 60,
        "scope": "user_or_ip",
        "action": "block",
        "enabled": True,
        "description": "Yüksek maliyetli yapay zeka ve LLM API çağrılarını kullanıcı bazlı dengeler.",
    },
    {
        "id": "rule-public-api",
        "name": "Harici Açık REST API (/api/v1)",
        "path_prefix": "/api/v1/",
        "methods": ["ALL"],
        "max_requests": 120,
        "window_seconds": 60,
        "scope": "ip",
        "action": "block",
        "enabled": True,
        "description": "Harici entegrasyonlar için /api/v1 genel istek hız sınırı.",
    },
    {
        "id": "rule-webhooks",
        "name": "Dış Webhook Alıcıları",
        "path_prefix": "/api/webhooks/",
        "methods": ["POST"],
        "max_requests": 300,
        "window_seconds": 60,
        "scope": "ip",
        "action": "log_only",
        "enabled": True,
        "description": "WhatsApp, Telegram ve Meta webhook trafiğini izler (log_only modunda engellemez).",
    },
    {
        "id": "rule-reports-export",
        "name": "Ağır Rapor & Dışa Aktarma",
        "path_prefix": "/api/reports/",
        "methods": ["GET", "POST"],
        "max_requests": 240,
        "window_seconds": 60,
        "scope": "user_or_ip",
        "action": "block",
        "enabled": True,
        "description": "Veritabanı yoğunluklu rapor sorgularının sistemi kilitlemesini önler.",
    },
]


DEFAULT_RATE_LIMIT_CONFIG: Dict[str, Any] = {
    "schema_version": 2,
    "enabled": True,
    "default_requests_per_minute": 1200,
    "burst_limit_10s": 300,
    "strategy": "user_or_ip",  # ip | user_or_ip | tenant_ip
    "include_headers": True,
    "whitelist_ips": ["127.0.0.1", "::1"],
    "exempt_prefixes": list(DEFAULT_EXEMPT_PREFIXES),
    "auto_block_enabled": True,
    "auto_block_threshold": 30,   # violations within 5 minutes (unauthenticated traffic only)
    "auto_block_minutes": 10,     # temporary block duration
    "custom_rules": copy.deepcopy(DEFAULT_CUSTOM_RULES),
}


_LOCK = threading.Lock()
_BUCKETS: Dict[str, Deque[float]] = defaultdict(deque)
_BURST_BUCKETS: Dict[str, Deque[float]] = defaultdict(deque)
_VIOLATION_TIMESTAMPS_BY_IP: Dict[str, Deque[float]] = defaultdict(deque)
_TEMP_BLOCKED_IPS: Dict[str, Dict[str, Any]] = {}  # ip -> {until, reason, blocked_at, hits}
_RECENT_VIOLATIONS: Deque[Dict[str, Any]] = deque(maxlen=500)
_MINUTE_STATS: Dict[int, Dict[str, int]] = {}  # epoch_min -> {allowed, blocked, logged_only}
_TOTAL_COUNTERS = {
    "allowed": 0,
    "blocked": 0,
    "logged_only": 0,
    "exempt": 0,
    "started_at": datetime.datetime.utcnow().isoformat() + "Z",
}
_LAST_PRUNE_TS: float = 0.0
_MAX_BUCKET_KEYS = 8000


def _merge_config(raw: Any) -> Dict[str, Any]:
    cfg = copy.deepcopy(DEFAULT_RATE_LIMIT_CONFIG)
    if not isinstance(raw, dict):
        return cfg
    for key in (
        "enabled",
        "default_requests_per_minute",
        "burst_limit_10s",
        "strategy",
        "include_headers",
        "auto_block_enabled",
        "auto_block_threshold",
        "auto_block_minutes",
    ):
        if key in raw and raw[key] is not None:
            cfg[key] = raw[key]

    cfg["enabled"] = bool(cfg["enabled"])
    cfg["include_headers"] = bool(cfg["include_headers"])
    cfg["auto_block_enabled"] = bool(cfg["auto_block_enabled"])
    cfg["default_requests_per_minute"] = max(10, min(50000, int(cfg.get("default_requests_per_minute") or 1200)))
    cfg["burst_limit_10s"] = max(5, min(10000, int(cfg.get("burst_limit_10s") or 300)))
    cfg["auto_block_threshold"] = max(3, min(1000, int(cfg.get("auto_block_threshold") or 30)))
    cfg["auto_block_minutes"] = max(1, min(1440, int(cfg.get("auto_block_minutes") or 10)))

    # One-time seamless migration for legacy v1 configs that saved the old aggressive defaults
    raw_schema_ver = int(raw.get("schema_version") or 1)
    if raw_schema_ver < 2:
        if cfg["default_requests_per_minute"] == 300:
            cfg["default_requests_per_minute"] = 1200
        if cfg["burst_limit_10s"] == 90:
            cfg["burst_limit_10s"] = 300
        if cfg["auto_block_threshold"] == 15:
            cfg["auto_block_threshold"] = 30
    cfg["schema_version"] = 2

    if cfg.get("strategy") not in ("ip", "user_or_ip", "tenant_ip"):
        cfg["strategy"] = "user_or_ip"

    if isinstance(raw.get("whitelist_ips"), list):
        cfg["whitelist_ips"] = [str(x).strip() for x in raw["whitelist_ips"] if str(x).strip()]
    if isinstance(raw.get("exempt_prefixes"), list):
        cfg["exempt_prefixes"] = [str(x).strip() for x in raw["exempt_prefixes"] if str(x).strip()]
    if isinstance(raw.get("custom_rules"), list):
        cleaned_rules = []
        for idx, r in enumerate(raw["custom_rules"]):
            if not isinstance(r, dict):
                continue
            pfx = str(r.get("path_prefix") or "").strip()
            if not pfx:
                continue
            if not pfx.startswith("/"):
                pfx = "/" + pfx
            methods_raw = r.get("methods") or ["ALL"]
            if isinstance(methods_raw, str):
                methods = [m.strip().upper() for m in methods_raw.split(",") if m.strip()]
            elif isinstance(methods_raw, list):
                methods = [str(m).strip().upper() for m in methods_raw if str(m).strip()]
            else:
                methods = ["ALL"]
            if not methods:
                methods = ["ALL"]
            scope = str(r.get("scope") or "user_or_ip").strip().lower()
            if scope not in ("ip", "user_or_ip", "tenant_ip"):
                scope = "user_or_ip"
            action = str(r.get("action") or "block").strip().lower()
            if action not in ("block", "log_only"):
                action = "block"
            cleaned_rules.append(
                {
                    "id": str(r.get("id") or f"rule-{uuid.uuid4().hex[:8]}"),
                    "name": str(r.get("name") or f"Kural #{idx + 1}").strip(),
                    "path_prefix": pfx,
                    "methods": methods,
                    "max_requests": (
                        240
                        if (raw_schema_ver < 2 and str(r.get("id") or "") == "rule-reports-export" and int(r.get("max_requests") or 0) == 90)
                        else max(1, min(50000, int(r.get("max_requests") or 60)))
                    ),
                    "window_seconds": max(1, min(3600, int(r.get("window_seconds") or 60))),
                    "scope": scope,
                    "action": action,
                    "enabled": bool(r.get("enabled", True)),
                    "description": str(r.get("description") or "").strip(),
                }
            )
        cfg["custom_rules"] = cleaned_rules
    return cfg


def get_rate_limit_config() -> Dict[str, Any]:
    try:
        from backend.main import settings_db
        raw = settings_db.get("api_rate_limit_config")
        return _merge_config(raw)
    except Exception:
        return copy.deepcopy(DEFAULT_RATE_LIMIT_CONFIG)


def save_rate_limit_config(new_cfg: Dict[str, Any]) -> Dict[str, Any]:
    merged = _merge_config(new_cfg)
    try:
        from backend.main import settings_db, save_settings
        settings_db["api_rate_limit_config"] = merged
        # Also keep security_advanced.api_rate_limit synchronized for unified reporting
        if isinstance(settings_db.get("security_advanced"), dict):
            settings_db["security_advanced"]["api_rate_limit"] = merged["default_requests_per_minute"]
        save_settings(settings_db)
    except Exception as e:
        print(f"[RateLimit] Config save warning: {e}")
    return merged


def _ip_in_whitelist(client_ip: str, whitelist: List[str]) -> bool:
    ip_clean = (client_ip or "").strip()
    if not ip_clean:
        return False
    if ip_clean in whitelist:
        return True
    try:
        ip_obj = ipaddress.ip_address(ip_clean)
    except ValueError:
        return False
    for entry in whitelist:
        e = entry.strip()
        if not e:
            continue
        try:
            if "/" in e:
                if ip_obj in ipaddress.ip_network(e, strict=False):
                    return True
            else:
                if ip_obj == ipaddress.ip_address(e):
                    return True
        except ValueError:
            continue
    return False


def _match_custom_rule(path: str, method: str, rules: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Returns the most specific enabled rule (longest matching path_prefix)."""
    best_rule = None
    best_len = -1
    m_up = (method or "GET").upper()
    for rule in rules:
        if not rule.get("enabled", True):
            continue
        pfx = rule.get("path_prefix") or ""
        if not pfx:
            continue
        if path == pfx or path.startswith(pfx):
            methods = rule.get("methods") or ["ALL"]
            if "ALL" in methods or "*" in methods or m_up in methods:
                if len(pfx) > best_len:
                    best_len = len(pfx)
                    best_rule = rule
    return best_rule


def _build_scope_key(scope: str, client_ip: str, user_id: str, tenant_id: str) -> str:
    ip_part = (client_ip or "unknown").strip() or "unknown"
    uid_part = (user_id or "").strip()
    tid_part = (tenant_id or "tenant-default").strip() or "tenant-default"
    if scope == "ip":
        return f"ip:{ip_part}"
    if scope == "tenant_ip":
        return f"t:{tid_part}|ip:{ip_part}"
    # user_or_ip
    if uid_part and uid_part.lower() not in ("system", "anonymous", "none"):
        return f"u:{tid_part}:{uid_part}"
    return f"ip:{ip_part}"


def _prune_locked(now: float) -> None:
    global _LAST_PRUNE_TS
    if now - _LAST_PRUNE_TS < 30.0 and len(_BUCKETS) < _MAX_BUCKET_KEYS:
        return
    _LAST_PRUNE_TS = now
    # Remove expired temp blocks
    expired_ips = [ip for ip, info in _TEMP_BLOCKED_IPS.items() if info.get("until", 0) <= now]
    for ip in expired_ips:
        _TEMP_BLOCKED_IPS.pop(ip, None)

    # Prune old minute stats (> 60 minutes)
    curr_min = int(now // 60)
    stale_mins = [m for m in _MINUTE_STATS.keys() if curr_min - m > 60]
    for m in stale_mins:
        _MINUTE_STATS.pop(m, None)

    # Prune empty/stale buckets
    if len(_BUCKETS) > _MAX_BUCKET_KEYS // 2:
        stale_keys = [k for k, dq in _BUCKETS.items() if not dq or (now - dq[-1]) > 3600]
        for k in stale_keys:
            _BUCKETS.pop(k, None)
    if len(_BURST_BUCKETS) > _MAX_BUCKET_KEYS // 2:
        stale_b = [k for k, dq in _BURST_BUCKETS.items() if not dq or (now - dq[-1]) > 60]
        for k in stale_b:
            _BURST_BUCKETS.pop(k, None)


def _record_minute_stat_locked(now: float, field: str) -> None:
    m = int(now // 60)
    slot = _MINUTE_STATS.get(m)
    if slot is None:
        slot = {"allowed": 0, "blocked": 0, "logged_only": 0}
        _MINUTE_STATS[m] = slot
    slot[field] = slot.get(field, 0) + 1


def evaluate_request_rate_limit(
    *,
    path: str,
    method: str,
    client_ip: str,
    user_id: str = "",
    tenant_id: str = "tenant-default",
    is_authenticated: bool = False,
    config_override: Optional[Dict[str, Any]] = None,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """
    Evaluates a single incoming HTTP request against the active rate limit policy.
    Returns dict:
      {
        "allowed": bool,
        "action": "allow" | "block" | "log_only" | "exempt" | "temp_blocked",
        "rule_id": str,
        "rule_name": str,
        "limit": int,
        "remaining": int,
        "window_seconds": int,
        "reset_epoch": int,
        "retry_after": int,
        "scope_key": str,
        "reason": str,
        "include_headers": bool,
      }
    """
    cfg = _merge_config(config_override) if config_override is not None else get_rate_limit_config()
    now = time.time()
    m_up = (method or "GET").upper()

    if not cfg.get("enabled", True) or m_up == "OPTIONS":
        return {
            "allowed": True,
            "action": "exempt",
            "rule_id": "disabled",
            "rule_name": "Devre Dışı / OPTIONS",
            "limit": cfg["default_requests_per_minute"],
            "remaining": cfg["default_requests_per_minute"],
            "window_seconds": 60,
            "reset_epoch": int(now + 60),
            "retry_after": 0,
            "scope_key": "",
            "reason": "Rate limiting disabled or OPTIONS preflight",
            "include_headers": False,
        }

    # Check IP whitelist
    if _ip_in_whitelist(client_ip, cfg.get("whitelist_ips") or []):
        if not dry_run:
            with _LOCK:
                _TOTAL_COUNTERS["exempt"] += 1
        return {
            "allowed": True,
            "action": "exempt",
            "rule_id": "whitelist",
            "rule_name": "Beyaz Liste (IP Whitelist)",
            "limit": cfg["default_requests_per_minute"],
            "remaining": cfg["default_requests_per_minute"],
            "window_seconds": 60,
            "reset_epoch": int(now + 60),
            "retry_after": 0,
            "scope_key": f"ip:{client_ip}",
            "reason": f"IP {client_ip} beyaz listede",
            "include_headers": False,
        }

    # Check exempt prefixes (Asterisk dialplan, provisioning, health, etc.)
    for ep in cfg.get("exempt_prefixes") or []:
        if ep and (path == ep or path.startswith(ep)):
            if not dry_run:
                with _LOCK:
                    _TOTAL_COUNTERS["exempt"] += 1
            return {
                "allowed": True,
                "action": "exempt",
                "rule_id": "exempt-prefix",
                "rule_name": f"Muaf Yol ({ep})",
                "limit": cfg["default_requests_per_minute"],
                "remaining": cfg["default_requests_per_minute"],
                "window_seconds": 60,
                "reset_epoch": int(now + 60),
                "retry_after": 0,
                "scope_key": "",
                "reason": f"Muaf prefix eşleşmesi: {ep}",
                "include_headers": False,
            }

    matched_rule = _match_custom_rule(path, m_up, cfg.get("custom_rules") or [])
    if matched_rule:
        rule_id = matched_rule["id"]
        rule_name = matched_rule["name"]
        limit = int(matched_rule["max_requests"])
        window_s = int(matched_rule["window_seconds"])
        scope = matched_rule["scope"]
        rule_action = matched_rule["action"]
    else:
        rule_id = "global-default"
        rule_name = "Genel API Hız Limiti"
        limit = int(cfg["default_requests_per_minute"])
        window_s = 60
        scope = cfg["strategy"]
        rule_action = "block"

    scope_key = _build_scope_key(scope, client_ip, user_id, tenant_id)
    bucket_key = f"{rule_id}|{scope_key}"
    burst_limit = int(cfg["burst_limit_10s"])

    if dry_run:
        with _LOCK:
            temp_info = _TEMP_BLOCKED_IPS.get(client_ip)
            is_temp_blocked = bool(temp_info and temp_info.get("until", 0) > now)
            dq = _BUCKETS.get(bucket_key)
            current_used = sum(1 for ts in (dq or ()) if now - ts < window_s)
        return {
            "allowed": not is_temp_blocked and current_used < limit,
            "action": "temp_blocked" if is_temp_blocked else (rule_action if current_used >= limit else "allow"),
            "rule_id": rule_id,
            "rule_name": rule_name,
            "limit": limit,
            "remaining": max(0, limit - current_used),
            "window_seconds": window_s,
            "reset_epoch": int(now + window_s),
            "retry_after": int(max(1, (temp_info["until"] - now))) if is_temp_blocked else (window_s if current_used >= limit else 0),
            "scope_key": scope_key,
            "reason": "Geçici IP karantinası aktif" if is_temp_blocked else f"Eşleşen kural: {rule_name} ({current_used}/{limit} / {window_s}sn)",
            "include_headers": bool(cfg.get("include_headers", True)),
        }

    with _LOCK:
        _prune_locked(now)

        # 1. Check temporary IP quarantine first (local + optional shared Redis)
        # Note: Manual admin blocks apply to everyone; automatic quarantines only block
        # unauthenticated traffic so legitimate logged-in users behind a shared office NAT IP
        # (Web + Desktop + iOS/Android) are never locked out of the PBX.
        temp_info = _TEMP_BLOCKED_IPS.get(client_ip)
        if not temp_info and client_ip:
            try:
                from backend.services.redis_state import kv_get
                r_blk = kv_get(f"rl_quarantine:{client_ip}")
                if isinstance(r_blk, dict) and r_blk.get("until", 0) > now:
                    temp_info = r_blk
                    _TEMP_BLOCKED_IPS[client_ip] = r_blk
            except Exception:
                pass
        if temp_info and temp_info.get("until", 0) > now and (bool(temp_info.get("manual")) or not is_authenticated):
            temp_info["hits"] = temp_info.get("hits", 0) + 1
            retry_after = max(1, int(temp_info["until"] - now))
            _TOTAL_COUNTERS["blocked"] += 1
            _record_minute_stat_locked(now, "blocked")
            _RECENT_VIOLATIONS.appendleft(
                {
                    "id": uuid.uuid4().hex[:10],
                    "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
                    "client_ip": client_ip,
                    "user_id": user_id or "-",
                    "tenant_id": tenant_id or "tenant-default",
                    "method": m_up,
                    "path": path,
                    "rule_id": "temp-block",
                    "rule_name": "Geçici IP Karantinası",
                    "action": "temp_blocked",
                    "limit": limit,
                    "window_seconds": window_s,
                    "retry_after": retry_after,
                }
            )
            return {
                "allowed": False,
                "action": "temp_blocked",
                "rule_id": "temp-block",
                "rule_name": "Geçici IP Karantinası",
                "limit": limit,
                "remaining": 0,
                "window_seconds": window_s,
                "reset_epoch": int(temp_info["until"]),
                "retry_after": retry_after,
                "scope_key": scope_key,
                "reason": temp_info.get("reason") or "Tekrarlayan hız limiti ihlali nedeniyle geçici engel",
                "include_headers": bool(cfg.get("include_headers", True)),
            }

        # 2. Check sliding window (Redis shared cluster counter when active, else local deque)
        redis_res = None
        try:
            from backend.services.redis_state import sliding_window_hit
            redis_res = sliding_window_hit(bucket_key, window_s, limit)
        except Exception:
            redis_res = None

        dq = _BUCKETS[bucket_key]
        cutoff = now - window_s
        while dq and dq[0] <= cutoff:
            dq.popleft()

        if redis_res is not None:
            r_allowed, r_used, r_retry = redis_res
            exceeded_rule = not r_allowed
        else:
            exceeded_rule = len(dq) >= limit
            r_used = len(dq)
            r_retry = 0
        exceeded_burst = False
        burst_retry = 0

        # 3. Also check 10-second burst limit on global default traffic (custom rules can exceed burst if configured higher)
        if not exceeded_rule and rule_id == "global-default" and burst_limit > 0:
            bdq = _BURST_BUCKETS[scope_key]
            b_cutoff = now - 10.0
            while bdq and bdq[0] <= b_cutoff:
                bdq.popleft()
            if len(bdq) >= burst_limit:
                exceeded_burst = True
                burst_retry = max(1, int(10.0 - (now - bdq[0])) + 1)

        if exceeded_rule or exceeded_burst:
            if exceeded_rule:
                retry_after = max(1, int(window_s - (now - dq[0])) + 1) if dq else window_s
                eff_rule_name = rule_name
                eff_limit = limit
                eff_window = window_s
            else:
                retry_after = burst_retry or 5
                eff_rule_name = "Ani Trafik (10sn Burst) Koruması"
                eff_limit = burst_limit
                eff_window = 10

            is_log_only = (rule_action == "log_only" and not exceeded_burst)
            if is_log_only:
                dq.append(now)
                _TOTAL_COUNTERS["logged_only"] += 1
                _record_minute_stat_locked(now, "logged_only")
            else:
                _TOTAL_COUNTERS["blocked"] += 1
                _record_minute_stat_locked(now, "blocked")

                # Track violations per IP for optional auto-quarantine (unauthenticated traffic only:
                # never quarantine an entire office/home NAT IP due to verified logged-in user polling).
                if cfg.get("auto_block_enabled", True) and client_ip and not is_authenticated:
                    vdq = _VIOLATION_TIMESTAMPS_BY_IP[client_ip]
                    v_cutoff = now - 300.0  # 5-minute window
                    while vdq and vdq[0] <= v_cutoff:
                        vdq.popleft()
                    vdq.append(now)
                    if len(vdq) >= int(cfg["auto_block_threshold"]):
                        block_mins = int(cfg["auto_block_minutes"])
                        q_entry = {
                            "ip": client_ip,
                            "until": now + block_mins * 60,
                            "blocked_at": datetime.datetime.utcnow().isoformat() + "Z",
                            "reason": f"5 dakikada {len(vdq)} hız limiti ihlali (Otomatik {block_mins} dk karantina)",
                            "hits": 1,
                            "manual": False,
                        }
                        _TEMP_BLOCKED_IPS[client_ip] = q_entry
                        try:
                            from backend.services.redis_state import kv_set
                            kv_set(f"rl_quarantine:{client_ip}", q_entry, block_mins * 60)
                        except Exception:
                            pass
                        try:
                            import asyncio
                            from backend.services.error_tracking_service import (
                                dispatch_observability_alert,
                                get_observability_alert_config,
                            )
                            al_cfg = get_observability_alert_config()
                            if al_cfg.get("enabled") and al_cfg.get("alert_on_ip_quarantine", True):
                                loop = asyncio.get_running_loop()
                                loop.create_task(
                                    dispatch_observability_alert(
                                        event_key=f"rlq:{client_ip}",
                                        title=f"Otomatik IP Karantinası: {client_ip}",
                                        message=f"{q_entry['reason']} | Son istek: {m_up} {path}",
                                        severity="warning",
                                        tenant_id=tenant_id or "tenant-default",
                                        extra={"ip": client_ip, "path": path},
                                    )
                                )
                        except Exception:
                            pass
                        vdq.clear()

            _RECENT_VIOLATIONS.appendleft(
                {
                    "id": uuid.uuid4().hex[:10],
                    "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
                    "client_ip": client_ip or "unknown",
                    "user_id": user_id or "-",
                    "tenant_id": tenant_id or "tenant-default",
                    "method": m_up,
                    "path": path,
                    "rule_id": rule_id if not exceeded_burst else "burst-10s",
                    "rule_name": eff_rule_name,
                    "action": "log_only" if is_log_only else "block",
                    "limit": eff_limit,
                    "window_seconds": eff_window,
                    "retry_after": retry_after,
                }
            )

            return {
                "allowed": is_log_only,
                "action": "log_only" if is_log_only else "block",
                "rule_id": rule_id if not exceeded_burst else "burst-10s",
                "rule_name": eff_rule_name,
                "limit": eff_limit,
                "remaining": 0,
                "window_seconds": eff_window,
                "reset_epoch": int(now + retry_after),
                "retry_after": retry_after,
                "scope_key": scope_key,
                "reason": f"{eff_rule_name} limiti aşıldı ({eff_limit} istek / {eff_window} sn)",
                "include_headers": bool(cfg.get("include_headers", True)),
            }

        # Allowed: record timestamps
        dq.append(now)
        if rule_id == "global-default" and burst_limit > 0:
            _BURST_BUCKETS[scope_key].append(now)
        remaining = max(0, limit - len(dq))
        reset_epoch = int((dq[0] + window_s) if dq else (now + window_s))
        _TOTAL_COUNTERS["allowed"] += 1
        _record_minute_stat_locked(now, "allowed")

        return {
            "allowed": True,
            "action": "allow",
            "rule_id": rule_id,
            "rule_name": rule_name,
            "limit": limit,
            "remaining": remaining,
            "window_seconds": window_s,
            "reset_epoch": reset_epoch,
            "retry_after": 0,
            "scope_key": scope_key,
            "reason": "OK",
            "include_headers": bool(cfg.get("include_headers", True)),
        }


def block_ip_temporarily(ip: str, minutes: int = 30, reason: str = "Yönetici tarafından manuel engellendi") -> Dict[str, Any]:
    ip_clean = (ip or "").strip()
    if not ip_clean:
        raise ValueError("Geçerli bir IP adresi giriniz.")
    now = time.time()
    mins = max(1, min(1440 * 7, int(minutes or 30)))
    entry = {
        "ip": ip_clean,
        "until": now + mins * 60,
        "blocked_at": datetime.datetime.utcnow().isoformat() + "Z",
        "reason": str(reason or "Yönetici tarafından manuel engellendi").strip(),
        "hits": 0,
        "manual": True,
    }
    with _LOCK:
        _TEMP_BLOCKED_IPS[ip_clean] = entry
    try:
        from backend.services.redis_state import kv_set
        kv_set(f"rl_quarantine:{ip_clean}", entry, mins * 60)
    except Exception:
        pass
    return entry


def unblock_ip(ip: str) -> bool:
    ip_clean = (ip or "").strip()
    try:
        from backend.services.redis_state import kv_delete
        kv_delete(f"rl_quarantine:{ip_clean}")
    except Exception:
        pass
    with _LOCK:
        existed = ip_clean in _TEMP_BLOCKED_IPS
        _TEMP_BLOCKED_IPS.pop(ip_clean, None)
        _VIOLATION_TIMESTAMPS_BY_IP.pop(ip_clean, None)
        # Also clear buckets belonging to this IP so user can immediately retry
        for k in list(_BUCKETS.keys()):
            if f"ip:{ip_clean}" in k:
                _BUCKETS.pop(k, None)
        for k in list(_BURST_BUCKETS.keys()):
            if f"ip:{ip_clean}" in k:
                _BURST_BUCKETS.pop(k, None)
    return existed


def clear_rate_limit_violations() -> int:
    with _LOCK:
        cnt = len(_RECENT_VIOLATIONS)
        _RECENT_VIOLATIONS.clear()
    return cnt


def reset_rate_limit_runtime_state() -> None:
    """Helper for unit tests or admin full reset."""
    with _LOCK:
        _BUCKETS.clear()
        _BURST_BUCKETS.clear()
        _VIOLATION_TIMESTAMPS_BY_IP.clear()
        _TEMP_BLOCKED_IPS.clear()
        _RECENT_VIOLATIONS.clear()
        _MINUTE_STATS.clear()
        _TOTAL_COUNTERS["allowed"] = 0
        _TOTAL_COUNTERS["blocked"] = 0
        _TOTAL_COUNTERS["logged_only"] = 0
        _TOTAL_COUNTERS["exempt"] = 0


def get_rate_limit_telemetry(limit_violations: int = 100) -> Dict[str, Any]:
    now = time.time()
    curr_min = int(now // 60)
    with _LOCK:
        _prune_locked(now)
        violations = list(_RECENT_VIOLATIONS)[: max(1, min(500, int(limit_violations or 100)))]
        blocked_ips = []
        for ip, info in _TEMP_BLOCKED_IPS.items():
            rem = max(0, int(info.get("until", 0) - now))
            if rem > 0:
                blocked_ips.append(
                    {
                        "ip": ip,
                        "remaining_seconds": rem,
                        "blocked_at": info.get("blocked_at"),
                        "reason": info.get("reason"),
                        "hits": info.get("hits", 0),
                        "manual": bool(info.get("manual", False)),
                    }
                )
        blocked_ips.sort(key=lambda x: x["remaining_seconds"], reverse=True)

        # Last 15 minutes sparkline series
        timeline = []
        for m in range(curr_min - 14, curr_min + 1):
            slot = _MINUTE_STATS.get(m) or {"allowed": 0, "blocked": 0, "logged_only": 0}
            dt_label = datetime.datetime.utcfromtimestamp(m * 60).strftime("%H:%M")
            timeline.append(
                {
                    "minute": dt_label,
                    "allowed": slot.get("allowed", 0),
                    "blocked": slot.get("blocked", 0),
                    "logged_only": slot.get("logged_only", 0),
                }
            )

        ip_counts = Counter(v.get("client_ip") for v in _RECENT_VIOLATIONS if v.get("client_ip"))
        path_counts = Counter(v.get("path") for v in _RECENT_VIOLATIONS if v.get("path"))
        last_1m = _MINUTE_STATS.get(curr_min) or {"allowed": 0, "blocked": 0, "logged_only": 0}

        return {
            "counters": dict(_TOTAL_COUNTERS),
            "current_rpm": last_1m.get("allowed", 0) + last_1m.get("blocked", 0),
            "current_blocked_rpm": last_1m.get("blocked", 0),
            "active_buckets": len(_BUCKETS),
            "blocked_ips": blocked_ips,
            "recent_violations": violations,
            "top_offending_ips": [{"ip": ip, "count": cnt} for ip, cnt in ip_counts.most_common(8)],
            "top_throttled_paths": [{"path": p, "count": cnt} for p, cnt in path_counts.most_common(8)],
            "timeline": timeline,
        }
