"""
Nornia Enterprise Production Mobile VoIP Push Gateway (APNs HTTP/2 PushKit + FCM HTTP v1).

Wakes up killed/background iOS (`CallKit` / `PKPushRegistry`) and Android
(`FirebaseMessagingService` / ConnectionService) Runa Mobile apps on incoming SIP calls.
"""

from __future__ import annotations

import base64
import datetime
import json
import os
import time
import uuid
from typing import Any, Dict, List, Optional

import httpx


DEFAULT_MOBILE_PUSH_CONFIG: Dict[str, Any] = {
    "enabled": False,
    "apns_enabled": False,
    "apns_sandbox": False,
    "apns_team_id": "",
    "apns_key_id": "",
    "apns_bundle_id": "com.nornia.runamobile",
    "apns_p8_key": "",
    "fcm_enabled": False,
    "fcm_project_id": "",
    "fcm_service_account_json": "",
    "fcm_legacy_server_key": "",
}


_CACHED_APNS_JWT: Dict[str, Any] = {"token": "", "exp": 0.0}
_CACHED_FCM_ACCESS: Dict[str, Any] = {"token": "", "exp": 0.0}


def get_mobile_push_config() -> Dict[str, Any]:
    cfg = dict(DEFAULT_MOBILE_PUSH_CONFIG)
    try:
        from backend.main import settings_db
        saved = settings_db.get("mobile_push_config")
        if isinstance(saved, dict):
            cfg.update({k: v for k, v in saved.items() if v is not None})
    except Exception:
        pass
    # Optional environment overrides
    if os.getenv("APNS_TEAM_ID"):
        cfg["apns_team_id"] = os.getenv("APNS_TEAM_ID", "")
    if os.getenv("APNS_KEY_ID"):
        cfg["apns_key_id"] = os.getenv("APNS_KEY_ID", "")
    if os.getenv("APNS_BUNDLE_ID"):
        cfg["apns_bundle_id"] = os.getenv("APNS_BUNDLE_ID", "")
    if os.getenv("FCM_PROJECT_ID"):
        cfg["fcm_project_id"] = os.getenv("FCM_PROJECT_ID", "")
    return cfg


def save_mobile_push_config(updates: Dict[str, Any]) -> Dict[str, Any]:
    cfg = get_mobile_push_config()
    for k, v in updates.items():
        if k in DEFAULT_MOBILE_PUSH_CONFIG and v is not None:
            # Do not overwrite existing secrets with masked placeholder
            if k in ("apns_p8_key", "fcm_service_account_json", "fcm_legacy_server_key") and str(v).strip() == "***":
                continue
            cfg[k] = v
    try:
        from backend.main import settings_db, save_settings
        settings_db["mobile_push_config"] = cfg
        save_settings(settings_db)
    except Exception as e:
        print(f"[MobilePush] Save config warning: {e}")
    return cfg


def register_mobile_push_token(
    *,
    extension: str,
    platform: str,
    push_token: str,
    tenant_id: str = "tenant-default",
    device_name: str = "",
) -> Dict[str, Any]:
    """Stores an iOS VoIP PushKit token or Android FCM token against a user's extension."""
    ext = str(extension or "").strip()
    plat = str(platform or "").strip().lower()
    tok = str(push_token or "").strip()
    if not ext or plat not in ("ios", "android") or not tok:
        raise ValueError("Geçerli extension, platform (ios/android) ve push_token gereklidir.")

    record = {
        "extension": ext,
        "tenant_id": str(tenant_id or "tenant-default").strip(),
        "platform": plat,
        "push_token": tok,
        "device_name": str(device_name or plat.upper())[:80],
        "updated_at": datetime.datetime.utcnow().isoformat() + "Z",
    }
    try:
        from backend.main import settings_db, save_settings
        tokens_map = settings_db.setdefault("mobile_push_tokens", {})
        if not isinstance(tokens_map, dict):
            tokens_map = {}
            settings_db["mobile_push_tokens"] = tokens_map
        key = f"{record['tenant_id']}:{ext}"
        existing_list = [
            t for t in (tokens_map.get(key) or [])
            if isinstance(t, dict) and t.get("push_token") != tok
        ]
        existing_list.append(record)
        tokens_map[key] = existing_list[-5:]  # Keep up to 5 devices per extension
        save_settings(settings_db)
    except Exception as e:
        print(f"[MobilePush] Token persist warning: {e}")
    return record


def get_registered_tokens_for_extension(extension: str, tenant_id: str = "tenant-default") -> List[Dict[str, Any]]:
    try:
        from backend.main import settings_db
        tokens_map = settings_db.get("mobile_push_tokens") or {}
        if not isinstance(tokens_map, dict):
            return []
        key = f"{str(tenant_id or 'tenant-default').strip()}:{str(extension).strip()}"
        return list(tokens_map.get(key) or [])
    except Exception:
        return []


def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _build_apns_es256_jwt(team_id: str, key_id: str, p8_pem: str) -> str:
    now = int(time.time())
    if _CACHED_APNS_JWT["token"] and _CACHED_APNS_JWT["exp"] > now + 300:
        return _CACHED_APNS_JWT["token"]

    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

    header = _b64u(json.dumps({"alg": "ES256", "kid": key_id}, separators=(",", ":")).encode("utf-8"))
    claims = _b64u(json.dumps({"iss": team_id, "iat": now}, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{claims}".encode("ascii")

    priv_key = serialization.load_pem_private_key(p8_pem.encode("utf-8"), password=None)
    der_sig = priv_key.sign(signing_input, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der_sig)
    raw_sig = r.to_bytes(32, "big") + s.to_bytes(32, "big")
    jwt_tok = f"{header}.{claims}.{_b64u(raw_sig)}"
    _CACHED_APNS_JWT["token"] = jwt_tok
    _CACHED_APNS_JWT["exp"] = now + 2700  # APNs allows up to 60 min; refresh at 45 min
    return jwt_tok


async def send_apns_voip_push(
    device_token: str,
    *,
    call_id: str,
    caller_number: str,
    caller_name: str,
    cfg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    c = cfg or get_mobile_push_config()
    if not (c.get("apns_team_id") and c.get("apns_key_id") and c.get("apns_p8_key")):
        return {"ok": False, "platform": "ios", "error": "APNs Team ID, Key ID veya .p8 anahtarı eksik."}

    jwt_tok = _build_apns_es256_jwt(c["apns_team_id"], c["apns_key_id"], c["apns_p8_key"])
    host = "https://api.sandbox.push.apple.com" if c.get("apns_sandbox") else "https://api.push.apple.com"
    topic = f"{str(c.get('apns_bundle_id') or 'com.nornia.runamobile').strip()}.voip"
    url = f"{host}/3/device/{device_token}"

    payload = {
        "aps": {"content-available": 1},
        "uuid": call_id or str(uuid.uuid4()),
        "handle": caller_number,
        "callerName": caller_name or caller_number,
        "hasVideo": False,
    }
    headers = {
        "authorization": f"bearer {jwt_tok}",
        "apns-topic": topic,
        "apns-push-type": "voip",
        "apns-priority": "10",
        "apns-expiration": str(int(time.time()) + 30),
    }
    try:
        async with httpx.AsyncClient(http2=True, timeout=6.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            return {
                "ok": resp.status_code == 200,
                "platform": "ios",
                "status_code": resp.status_code,
                "body": resp.text[:300],
            }
    except Exception as e:
        return {"ok": False, "platform": "ios", "error": str(e)}


async def _get_fcm_v1_oauth_token(sa_json_str: str) -> str:
    now = int(time.time())
    if _CACHED_FCM_ACCESS["token"] and _CACHED_FCM_ACCESS["exp"] > now + 120:
        return _CACHED_FCM_ACCESS["token"]

    sa = json.loads(sa_json_str)
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding

    header = _b64u(json.dumps({"alg": "RS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    claims = _b64u(
        json.dumps(
            {
                "iss": sa["client_email"],
                "scope": "https://www.googleapis.com/auth/firebase.messaging",
                "aud": "https://oauth2.googleapis.com/token",
                "iat": now,
                "exp": now + 3600,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header}.{claims}".encode("ascii")
    priv_key = serialization.load_pem_private_key(sa["private_key"].encode("utf-8"), password=None)
    sig = priv_key.sign(signing_input, padding.PKCS1v15(), hashes.SHA256())
    assertion = f"{header}.{claims}.{_b64u(sig)}"

    async with httpx.AsyncClient(timeout=8.0) as client:
        r = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                "assertion": assertion,
            },
        )
        r.raise_for_status()
        tok_data = r.json()
        access_tok = tok_data["access_token"]
        _CACHED_FCM_ACCESS["token"] = access_tok
        _CACHED_FCM_ACCESS["exp"] = now + int(tok_data.get("expires_in", 3600))
        return access_tok


async def send_fcm_voip_push(
    device_token: str,
    *,
    call_id: str,
    caller_number: str,
    caller_name: str,
    cfg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    c = cfg or get_mobile_push_config()
    sa_raw = str(c.get("fcm_service_account_json") or "").strip()
    proj_id = str(c.get("fcm_project_id") or "").strip()
    legacy_key = str(c.get("fcm_legacy_server_key") or "").strip()

    try:
        if sa_raw:
            sa_obj = json.loads(sa_raw)
            eff_proj = proj_id or sa_obj.get("project_id") or ""
            access_tok = await _get_fcm_v1_oauth_token(sa_raw)
            url = f"https://fcm.googleapis.com/v1/projects/{eff_proj}/messages:send"
            body = {
                "message": {
                    "token": device_token,
                    "android": {"priority": "HIGH", "ttl": "30s"},
                    "data": {
                        "type": "incoming_call",
                        "call_id": str(call_id or ""),
                        "caller_number": str(caller_number or ""),
                        "caller_name": str(caller_name or caller_number or ""),
                    },
                }
            }
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.post(
                    url,
                    headers={"Authorization": f"Bearer {access_tok}", "Content-Type": "application/json"},
                    json=body,
                )
                return {
                    "ok": resp.status_code == 200,
                    "platform": "android",
                    "status_code": resp.status_code,
                    "body": resp.text[:300],
                }
        if legacy_key:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.post(
                    "https://fcm.googleapis.com/fcm/send",
                    headers={"Authorization": f"key={legacy_key}", "Content-Type": "application/json"},
                    json={
                        "to": device_token,
                        "priority": "high",
                        "time_to_live": 30,
                        "data": {
                            "type": "incoming_call",
                            "call_id": str(call_id or ""),
                            "caller_number": str(caller_number or ""),
                            "caller_name": str(caller_name or caller_number or ""),
                        },
                    },
                )
                return {
                    "ok": resp.status_code == 200,
                    "platform": "android",
                    "status_code": resp.status_code,
                    "body": resp.text[:300],
                }
        return {"ok": False, "platform": "android", "error": "FCM Service Account JSON veya Server Key tanımlı değil."}
    except Exception as e:
        return {"ok": False, "platform": "android", "error": str(e)}


async def dispatch_incoming_call_push(
    extension: str,
    caller_number: str,
    caller_name: str = "",
    call_id: str = "",
    tenant_id: str = "tenant-default",
) -> List[Dict[str, Any]]:
    """Dispatches high-priority VoIP wake pushes to all registered mobile devices for an extension."""
    cfg = get_mobile_push_config()
    if not cfg.get("enabled"):
        return []
    devices = get_registered_tokens_for_extension(extension, tenant_id=tenant_id)
    if not devices:
        return []
    results = []
    for dev in devices:
        plat = dev.get("platform")
        tok = dev.get("push_token") or ""
        if plat == "ios" and cfg.get("apns_enabled"):
            results.append(
                await send_apns_voip_push(
                    tok,
                    call_id=call_id,
                    caller_number=caller_number,
                    caller_name=caller_name,
                    cfg=cfg,
                )
            )
        elif plat == "android" and cfg.get("fcm_enabled"):
            results.append(
                await send_fcm_voip_push(
                    tok,
                    call_id=call_id,
                    caller_number=caller_number,
                    caller_name=caller_name,
                    cfg=cfg,
                )
            )
    return results
