"""
Nornia Enterprise Real-Time Geo-IP Country Blocking Engine (HTTP + SIP Guard).

Features:
- Strict RFC1918 / Loopback / Link-Local / WireGuard (10.200.0.0/16) whitelist so LAN/VPN admins are never locked out.
- 24-hour in-memory TTL cache (O(1) hot path) with optional offline MaxMind GeoLite2-Country.mmdb lookup
  and fast async HTTP fallback (ip-api.com -> ipwho.is) with strict fail-open on timeout.
- Enforces country allow-lists on FastAPI HTTP requests (with webhook bypass option) AND AMI SIP registrations.
- Tracks recent blocked attempts for SecurityPanel visibility.
"""

from __future__ import annotations

import asyncio
import datetime
import ipaddress
import os
import subprocess
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Tuple

import httpx


_GEO_CACHE: Dict[str, Tuple[str, str, float]] = {}  # ip -> (country_code, country_name, expires_ts)
_GEO_CACHE_TTL_OK = 86400.0      # 24 hours for valid lookups
_GEO_CACHE_TTL_FAIL = 300.0      # 5 minutes for failed lookups (fail-open)
_GEO_CACHE_MAX = 5000

_RECENT_GEO_BLOCKS: Deque[Dict[str, Any]] = deque(maxlen=50)
_GEO_BLOCKED_COUNT: int = 0

_MMDB_READER = None
_MMDB_INIT_DONE = False

_EXEMPT_PATH_PREFIXES = (
    "/api/health",
    "/api/v1/telemetry",
    "/api/version",
    "/api/settings/version",
)
_WEBHOOK_PATH_PREFIXES = (
    "/api/webhooks/",
    "/api/webhook/",
)


def _get_mmdb_reader():
    global _MMDB_READER, _MMDB_INIT_DONE
    if _MMDB_INIT_DONE:
        return _MMDB_READER
    _MMDB_INIT_DONE = True
    try:
        import geoip2.database  # type: ignore
        for path in (
            os.getenv("GEOIP_MMDB_PATH", ""),
            "/usr/share/GeoIP/GeoLite2-Country.mmdb",
            "/var/lib/GeoIP/GeoLite2-Country.mmdb",
            "/opt/ai-project/data/GeoLite2-Country.mmdb",
        ):
            if path and os.path.isfile(path):
                _MMDB_READER = geoip2.database.Reader(path)
                print(f"[GeoIP] Loaded local MaxMind database: {path}")
                break
    except Exception:
        _MMDB_READER = None
    return _MMDB_READER


def is_private_or_trusted_ip(raw_ip: str) -> bool:
    ip_s = str(raw_ip or "").strip()
    if not ip_s or ip_s.lower() in ("localhost", "unknown", "testclient"):
        return True
    # Strip port or IPv4-mapped IPv6 prefix
    if ip_s.startswith("::ffff:"):
        ip_s = ip_s[7:]
    if ip_s.count(":") == 1 and "." in ip_s:
        ip_s = ip_s.split(":", 1)[0]
    try:
        addr = ipaddress.ip_address(ip_s)
        if (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_reserved
            or addr.is_multicast
            or addr.is_unspecified
        ):
            return True
        # Explicit CGNAT (100.64.0.0/10) check for Tailscale/carrier NAT
        if isinstance(addr, ipaddress.IPv4Address) and addr in ipaddress.IPv4Network("100.64.0.0/10"):
            return True
        return False
    except ValueError:
        return True


def normalize_geo_config(raw_cfg: Any) -> Dict[str, Any]:
    if not isinstance(raw_cfg, dict):
        raw_cfg = {}
    raw_countries = raw_cfg.get("allowed_countries")
    if not isinstance(raw_countries, list):
        raw_countries = ["TR"]
    countries = sorted({str(c or "").strip().upper() for c in raw_countries if str(c or "").strip()})
    return {
        "enabled": bool(raw_cfg.get("enabled", False)),
        "allowed_countries": countries,
        "block_sip": bool(raw_cfg.get("block_sip", True)),
        "allow_webhooks": bool(raw_cfg.get("allow_webhooks", True)),
        "whitelist_ips": [
            str(x).strip()
            for x in (raw_cfg.get("whitelist_ips") or [])
            if str(x or "").strip()
        ],
    }


async def lookup_ip_country(raw_ip: str) -> Tuple[str, str]:
    """
    Returns (ISO_2_CODE, COUNTRY_NAME). Returns ("", "Bilinmiyor") on lookup failure.
    """
    ip_s = str(raw_ip or "").strip()
    if ip_s.startswith("::ffff:"):
        ip_s = ip_s[7:]
    if ip_s.count(":") == 1 and "." in ip_s:
        ip_s = ip_s.split(":", 1)[0]
    if is_private_or_trusted_ip(ip_s):
        return ("LOCAL", "Yerel / VPN Ağ")

    now_ts = time.time()
    cached = _GEO_CACHE.get(ip_s)
    if cached and cached[2] > now_ts:
        return (cached[0], cached[1])

    # 1. Local MaxMind MMDB (offline, instant)
    reader = _get_mmdb_reader()
    if reader is not None:
        try:
            resp = reader.country(ip_s)
            cc = str(resp.country.iso_code or "").upper()
            cname = str(resp.country.name or cc or "Bilinmiyor")
            if cc:
                _put_cache(ip_s, cc, cname, now_ts + _GEO_CACHE_TTL_OK)
                return (cc, cname)
        except Exception:
            pass

    # 2. Fast async HTTP lookup (ip-api.com -> ipwho.is)
    cc = ""
    cname = ""
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            r = await client.get(f"http://ip-api.com/json/{ip_s}?fields=status,countryCode,country")
            if r.status_code == 200:
                d = r.json()
                if d.get("status") == "success" and d.get("countryCode"):
                    cc = str(d.get("countryCode") or "").strip().upper()
                    cname = str(d.get("country") or cc).strip()
    except Exception:
        pass

    if not cc:
        try:
            async with httpx.AsyncClient(timeout=1.5) as client:
                r2 = await client.get(f"https://ipwho.is/{ip_s}")
                if r2.status_code == 200:
                    d2 = r2.json()
                    if d2.get("success") and d2.get("country_code"):
                        cc = str(d2.get("country_code") or "").strip().upper()
                        cname = str(d2.get("country") or cc).strip()
        except Exception:
            pass

    if cc:
        _put_cache(ip_s, cc, cname, now_ts + _GEO_CACHE_TTL_OK)
        return (cc, cname)

    # Fail-open on lookup timeout
    _put_cache(ip_s, "", "Bilinmiyor", now_ts + _GEO_CACHE_TTL_FAIL)
    return ("", "Bilinmiyor")


def _put_cache(ip_s: str, cc: str, cname: str, exp: float):
    if len(_GEO_CACHE) >= _GEO_CACHE_MAX:
        now_ts = time.time()
        expired = [k for k, v in list(_GEO_CACHE.items()) if v[2] <= now_ts]
        for k in expired[:1000]:
            _GEO_CACHE.pop(k, None)
        if len(_GEO_CACHE) >= _GEO_CACHE_MAX:
            for k in list(_GEO_CACHE.keys())[:500]:
                _GEO_CACHE.pop(k, None)
    _GEO_CACHE[ip_s] = (cc, cname, exp)


def _record_geo_block(ip_s: str, country_code: str, country_name: str, channel: str, target: str):
    global _GEO_BLOCKED_COUNT
    _GEO_BLOCKED_COUNT += 1
    _RECENT_GEO_BLOCKS.appendleft({
        "ip": ip_s,
        "country_code": country_code,
        "country_name": country_name,
        "channel": channel,
        "target": str(target or "")[:120],
        "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
    })


def get_geo_stats() -> Dict[str, Any]:
    return {
        "blocked_count": _GEO_BLOCKED_COUNT,
        "recent_blocks": list(_RECENT_GEO_BLOCKS)[:25],
        "cache_size": len(_GEO_CACHE),
    }


async def check_http_geo_access(client_ip: str, path: str, settings_db: dict) -> Tuple[bool, str, str]:
    """
    Returns (allowed, country_code, reason).
    """
    cfg = normalize_geo_config((settings_db or {}).get("security_geo"))
    if not cfg["enabled"]:
        return (True, "", "disabled")
    if not cfg["allowed_countries"]:
        return (True, "", "empty_allowlist")

    req_path = str(path or "").strip()
    if any(req_path.startswith(p) for p in _EXEMPT_PATH_PREFIXES):
        return (True, "", "exempt_path")
    if cfg["allow_webhooks"] and any(req_path.startswith(p) for p in _WEBHOOK_PATH_PREFIXES):
        return (True, "", "webhook_bypass")

    ip_s = str(client_ip or "").strip()
    if ip_s.startswith("::ffff:"):
        ip_s = ip_s[7:]
    if is_private_or_trusted_ip(ip_s):
        return (True, "LOCAL", "private_ip")
    if ip_s in cfg["whitelist_ips"]:
        return (True, "WHITELIST", "whitelist_ip")

    cc, cname = await lookup_ip_country(ip_s)
    if not cc or cc == "LOCAL":
        return (True, cc, "lookup_fail_open")

    if cc in cfg["allowed_countries"]:
        return (True, cc, "allowed_country")

    _record_geo_block(ip_s, cc, cname, "HTTP", req_path)
    return (False, cc, f"Ülke erişimi engellendi: {cname} ({cc})")


async def check_sip_geo_and_guard(client_ip: str, endpoint_name: str, settings_db: dict) -> bool:
    """
    Checks an incoming SIP registration IP against GeoIP policy.
    Returns True if allowed, False if blocked (and triggers optional fail2ban ban).
    """
    cfg = normalize_geo_config((settings_db or {}).get("security_geo"))
    if not cfg["enabled"] or not cfg["block_sip"] or not cfg["allowed_countries"]:
        return True

    ip_s = str(client_ip or "").strip()
    if ip_s.startswith("::ffff:"):
        ip_s = ip_s[7:]
    if is_private_or_trusted_ip(ip_s) or ip_s in cfg["whitelist_ips"]:
        return True

    cc, cname = await lookup_ip_country(ip_s)
    if not cc or cc == "LOCAL" or cc in cfg["allowed_countries"]:
        return True

    _record_geo_block(ip_s, cc, cname, "SIP", endpoint_name)
    try:
        from backend.main import add_system_log
        add_system_log(
            "SECURITY",
            "WARNING",
            f"GeoIP SIP Engeli: {endpoint_name} ({ip_s} - {cname}/{cc}) izinli ülkeler ({','.join(cfg['allowed_countries'])}) dışında!",
        )
    except Exception:
        pass

    # Best-effort Fail2Ban Asterisk jail ban (non-blocking)
    def _ban_ip_sync():
        try:
            subprocess.run(
                ["fail2ban-client", "set", "asterisk", "banip", ip_s],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=3.0,
                check=False,
            )
        except Exception:
            pass

    try:
        await asyncio.to_thread(_ban_ip_sync)
    except Exception:
        pass
    return False
