"""
Outbound Dialer Web Service Integration Engine (PULL, PUSH & Result Webhook).

Supports:
  1. PULL (API Sync): Periodically or on-demand fetches leads from an external
     CRM/ERP REST web service (GET/POST, Bearer/Header/Basic Auth, dot-path
     JSON mapping, external_id + phone deduplication, extra AI prompt variables).
  2. PUSH (Public API v1): Merges single/bulk JSON leads pushed directly by
     external systems into a Dialer campaign with deduplication and optional auto-start.
  3. Result Webhook Callback: Dispatches signed (HMAC-SHA256 / Bearer / Header)
     HTTP POST notifications back to the customer's web service when each dialer
     call finishes.
"""

from __future__ import annotations

import asyncio
import base64
import datetime
import hashlib
import hmac
import ipaddress
import json
import re
import time
from typing import Any, Callable, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx

_POLLER_TASK: Optional[asyncio.Task] = None


def normalize_phone_for_dialer(raw: Any) -> str:
    if raw is None:
        return ""
    s = str(raw).strip()
    if not s:
        return ""
    if re.match(r"^\d+(\.\d+)?[eE][+-]?\d+$", s):
        try:
            s = str(int(round(float(s))))
        except Exception:
            pass
    elif re.match(r"^\d+\.0+$", s):
        s = s.split(".", 1)[0]
    digits = re.sub(r"\D", "", s)
    if len(digits) < 7 or len(digits) > 15:
        return ""
    if len(digits) == 10 and digits[0] in "23456789":
        return f"0{digits}"
    return digits


def validate_outbound_url(url: str) -> Tuple[bool, str]:
    raw = str(url or "").strip()
    if not raw:
        return False, "URL boş olamaz."
    try:
        parsed = urlparse(raw)
    except Exception:
        return False, "Geçersiz URL formatı."
    if parsed.scheme not in ("http", "https"):
        return False, "URL http:// veya https:// ile başlamalıdır."
    host = (parsed.hostname or "").strip().lower()
    if not host:
        return False, "URL içinde geçerli bir sunucu adı (host) bulunamadı."
    # Block cloud metadata endpoints (SSRF safety)
    if host in ("169.254.169.254", "metadata.google.internal", "metadata"):
        return False, "Bulut metadata adreslerine erişim güvenlik nedeniyle engellidir."
    try:
        ip_obj = ipaddress.ip_address(host)
        if ip_obj.is_link_local or ip_obj.is_multicast:
            return False, "Link-local / multicast IP adreslerine izin verilmez."
    except ValueError:
        pass
    return True, ""


def extract_by_dot_path(obj: Any, path: str) -> Any:
    p = str(path or "").strip()
    if not p:
        return obj
    cur = obj
    for part in p.split("."):
        part = part.strip()
        if not part:
            continue
        if isinstance(cur, dict):
            if part in cur:
                cur = cur[part]
            else:
                return None
        elif isinstance(cur, list) and part.isdigit():
            idx = int(part)
            if 0 <= idx < len(cur):
                cur = cur[idx]
            else:
                return None
        else:
            return None
    return cur


def _build_auth_headers(auth_type: str, auth_header_name: str, auth_token: str) -> Dict[str, str]:
    headers: Dict[str, str] = {"Accept": "application/json", "User-Agent": "Nornia-Dialer-Sync/1.0"}
    at = str(auth_type or "none").strip().lower()
    tok = str(auth_token or "").strip()
    if not tok or at == "none":
        return headers
    if at == "bearer":
        headers["Authorization"] = tok if tok.lower().startswith("bearer ") else f"Bearer {tok}"
    elif at == "basic":
        if ":" in tok:
            b64 = base64.b64encode(tok.encode("utf-8")).decode("ascii")
            headers["Authorization"] = f"Basic {b64}"
        else:
            headers["Authorization"] = tok if tok.lower().startswith("basic ") else f"Basic {tok}"
    elif at == "header":
        hdr = str(auth_header_name or "X-API-Key").strip() or "X-API-Key"
        headers[hdr] = tok
    return headers


def extract_leads_from_json_payload(payload: Any, mapping: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    cfg = mapping if isinstance(mapping, dict) else {}
    items_path = str(cfg.get("items_path") or "").strip()
    phone_field = str(cfg.get("phone_field") or "phone").strip() or "phone"
    name_field = str(cfg.get("name_field") or "name").strip() or "name"
    ext_id_field = str(cfg.get("external_id_field") or "id").strip() or "id"
    extra_raw = str(cfg.get("extra_fields") or "").strip()
    extra_list = [x.strip() for x in extra_raw.split(",") if x.strip()] if extra_raw and extra_raw != "*" else []
    capture_all_extra = (extra_raw == "*")

    items = extract_by_dot_path(payload, items_path) if items_path else payload
    if isinstance(items, dict):
        # Auto-unwrap common REST response envelopes
        for cand_key in ("items", "leads", "data", "records", "results", "rows", "customers", "list"):
            if isinstance(items.get(cand_key), list):
                items = items[cand_key]
                break
            if isinstance(items.get(cand_key), dict):
                for sub_k in ("items", "leads", "records", "rows", "list"):
                    if isinstance(items[cand_key].get(sub_k), list):
                        items = items[cand_key][sub_k]
                        break
                if isinstance(items, list):
                    break
        if isinstance(items, dict):
            # Treat single object as 1-item list if it has a phone-like key
            items = [items]

    if not isinstance(items, list):
        return []

    phone_fallbacks = [phone_field, "phone", "phone_number", "gsm", "mobile", "tel", "telefon", "numara"]
    name_fallbacks = [name_field, "name", "full_name", "customer_name", "musteri_adi", "ad_soyad", "isim"]
    id_fallbacks = [ext_id_field, "external_id", "lead_id", "id", "crm_id", "record_id"]

    parsed: List[Dict[str, Any]] = []
    for row in items:
        if isinstance(row, (str, int, float)):
            p_clean = normalize_phone_for_dialer(row)
            if p_clean:
                parsed.append({"phone": p_clean, "name": "", "external_id": "", "variables": {}})
            continue
        if not isinstance(row, dict):
            continue

        # Phone resolution
        raw_phone = extract_by_dot_path(row, phone_field)
        if not raw_phone:
            for fk in phone_fallbacks:
                val = row.get(fk)
                if val:
                    raw_phone = val
                    break
        p_clean = normalize_phone_for_dialer(raw_phone)
        if not p_clean:
            continue

        # Name resolution (supports combining first_name + last_name / ad + soyad)
        raw_name = extract_by_dot_path(row, name_field)
        if not raw_name:
            for nk in name_fallbacks:
                val = row.get(nk)
                if val:
                    raw_name = val
                    break
        if not raw_name:
            fn = str(row.get("first_name") or row.get("ad") or "").strip()
            ln = str(row.get("last_name") or row.get("soyad") or "").strip()
            raw_name = f"{fn} {ln}".strip()
        name_clean = str(raw_name or "").strip()

        # External ID resolution
        raw_eid = extract_by_dot_path(row, ext_id_field)
        if raw_eid is None or str(raw_eid).strip() == "":
            for ik in id_fallbacks:
                val = row.get(ik)
                if val is not None and str(val).strip() != "":
                    raw_eid = val
                    break
        eid_clean = str(raw_eid).strip() if raw_eid is not None else ""

        # Variables (for AI assistant prompt & webhook echo)
        variables: Dict[str, Any] = {}
        if isinstance(row.get("variables"), dict):
            variables.update(row["variables"])
        if extra_list:
            for ef in extra_list:
                ev = extract_by_dot_path(row, ef)
                if ev is not None and str(ev).strip() != "":
                    variables[ef.split(".")[-1]] = ev
        elif capture_all_extra:
            skip_keys = {phone_field, name_field, ext_id_field, "variables"}
            for k, v in row.items():
                if k not in skip_keys and isinstance(v, (str, int, float, bool)):
                    variables[k] = v
        else:
            # Automatically preserve useful primitive custom fields (up to 12) for AI context
            reserved = set(phone_fallbacks + name_fallbacks + id_fallbacks + ["variables"])
            for k, v in row.items():
                if k not in reserved and isinstance(v, (str, int, float, bool)) and len(variables) < 12:
                    variables[k] = v

        parsed.append({
            "phone": p_clean,
            "name": name_clean,
            "external_id": eid_clean,
            "variables": variables,
        })

    return parsed


async def fetch_leads_from_web_source(web_source_cfg: Dict[str, Any], timeout_sec: float = 10.0) -> Dict[str, Any]:
    cfg = web_source_cfg if isinstance(web_source_cfg, dict) else {}
    url = str(cfg.get("url") or "").strip()
    ok_url, err_url = validate_outbound_url(url)
    if not ok_url:
        return {"ok": False, "error": err_url, "leads": [], "total_fetched": 0, "status_code": 0, "elapsed_ms": 0}

    method = str(cfg.get("method") or "GET").strip().upper()
    if method not in ("GET", "POST"):
        method = "GET"
    headers = _build_auth_headers(
        cfg.get("auth_type", "none"),
        cfg.get("auth_header_name", "X-API-Key"),
        cfg.get("auth_token", ""),
    )

    req_kwargs: Dict[str, Any] = {"headers": headers}
    if method == "POST":
        body_raw = str(cfg.get("body_json") or "").strip()
        if body_raw:
            try:
                req_kwargs["json"] = json.loads(body_raw)
            except Exception as exc:
                return {
                    "ok": False,
                    "error": f"POST JSON gövdesi geçersiz: {exc}",
                    "leads": [],
                    "total_fetched": 0,
                    "status_code": 0,
                    "elapsed_ms": 0,
                }
        else:
            req_kwargs["json"] = {}

    t0 = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=timeout_sec, verify=False, follow_redirects=True) as client:
            resp = await client.request(method, url, **req_kwargs)
        elapsed_ms = int((time.monotonic() - t0) * 1000)
        if resp.status_code >= 400:
            snippet = (resp.text or "")[:200]
            return {
                "ok": False,
                "error": f"Web servis HTTP {resp.status_code} hatası döndürdü: {snippet}",
                "leads": [],
                "total_fetched": 0,
                "status_code": resp.status_code,
                "elapsed_ms": elapsed_ms,
            }
        try:
            data = resp.json()
        except Exception as exc:
            return {
                "ok": False,
                "error": f"Web servis yanıtı geçerli JSON değil: {exc}",
                "leads": [],
                "total_fetched": 0,
                "status_code": resp.status_code,
                "elapsed_ms": elapsed_ms,
            }
        leads = extract_leads_from_json_payload(data, cfg)
        return {
            "ok": True,
            "error": "",
            "leads": leads,
            "total_fetched": len(leads),
            "status_code": resp.status_code,
            "elapsed_ms": elapsed_ms,
        }
    except httpx.TimeoutException:
        return {
            "ok": False,
            "error": f"Web servis zaman aşımına uğradı ({int(timeout_sec)} sn).",
            "leads": [],
            "total_fetched": 0,
            "status_code": 0,
            "elapsed_ms": int((time.monotonic() - t0) * 1000),
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": f"Bağlantı hatası: {exc}",
            "leads": [],
            "total_fetched": 0,
            "status_code": 0,
            "elapsed_ms": int((time.monotonic() - t0) * 1000),
        }


def merge_leads_into_campaign(
    camp: Dict[str, Any],
    incoming_leads: List[Dict[str, Any]],
    source_label: str = "web_source",
    deduplicate: bool = True,
) -> Dict[str, Any]:
    records = camp.get("records")
    if not isinstance(records, list):
        records = []
        camp["records"] = records

    existing_phones = set()
    existing_ext_ids = set()
    max_id = 0
    for r in records:
        if not isinstance(r, dict):
            continue
        rid = int(r.get("id") or 0)
        if rid > max_id:
            max_id = rid
        p_norm = normalize_phone_for_dialer(r.get("phone"))
        if p_norm:
            existing_phones.add(p_norm)
        eid = str(r.get("external_id") or "").strip()
        if eid:
            existing_ext_ids.add(eid)

    added_records = []
    skipped_dup = 0
    now_iso = datetime.datetime.utcnow().isoformat() + "Z"

    for item in incoming_leads:
        if not isinstance(item, dict):
            continue
        phone = normalize_phone_for_dialer(item.get("phone"))
        if not phone:
            continue
        ext_id = str(item.get("external_id") or "").strip()

        if deduplicate:
            if (ext_id and ext_id in existing_ext_ids) or (phone in existing_phones):
                skipped_dup += 1
                continue

        max_id += 1
        existing_phones.add(phone)
        if ext_id:
            existing_ext_ids.add(ext_id)

        name = str(item.get("name") or "").strip() or f"Müşteri #{max_id}"
        variables = item.get("variables") if isinstance(item.get("variables"), dict) else {}

        rec = {
            "id": max_id,
            "name": name,
            "phone": phone,
            "external_id": ext_id,
            "variables": variables,
            "source": source_label,
            "status": "Pending",
            "retries": 0,
            "last_call": "-",
            "imported_at": now_iso,
        }
        records.append(rec)
        added_records.append(rec)

    return {
        "added": len(added_records),
        "skipped_duplicates": skipped_dup,
        "total_records": len(records),
        "added_records": added_records,
    }


async def sync_campaign_from_web_source(
    camp: Dict[str, Any],
    save_fn: Optional[Callable[[], None]] = None,
) -> Dict[str, Any]:
    ws_cfg = camp.get("web_source")
    if not isinstance(ws_cfg, dict) or not str(ws_cfg.get("url") or "").strip():
        return {"ok": False, "error": "Bu kampanya için Web Servis URL tanımlı değil.", "added": 0, "skipped_duplicates": 0}

    fetch_res = await fetch_leads_from_web_source(ws_cfg, timeout_sec=10.0)
    now_iso = datetime.datetime.utcnow().isoformat() + "Z"

    if not fetch_res["ok"]:
        camp["web_source_meta"] = {
            "last_sync_at": now_iso,
            "last_status": "error",
            "last_error": fetch_res["error"],
            "last_added": 0,
            "last_skipped": 0,
            "last_fetched": 0,
            "elapsed_ms": fetch_res["elapsed_ms"],
        }
        if save_fn:
            save_fn()
        return {"ok": False, "error": fetch_res["error"], "added": 0, "skipped_duplicates": 0, "meta": camp["web_source_meta"]}

    merge_res = merge_leads_into_campaign(camp, fetch_res["leads"], source_label="web_source", deduplicate=True)
    camp["web_source_meta"] = {
        "last_sync_at": now_iso,
        "last_status": "ok",
        "last_error": "",
        "last_added": merge_res["added"],
        "last_skipped": merge_res["skipped_duplicates"],
        "last_fetched": fetch_res["total_fetched"],
        "elapsed_ms": fetch_res["elapsed_ms"],
    }
    if save_fn:
        save_fn()

    return {
        "ok": True,
        "error": "",
        "added": merge_res["added"],
        "skipped_duplicates": merge_res["skipped_duplicates"],
        "total_fetched": fetch_res["total_fetched"],
        "total_records": merge_res["total_records"],
        "meta": camp["web_source_meta"],
    }


async def dispatch_dialer_result_webhook(
    camp: Dict[str, Any],
    rec: Dict[str, Any],
    db_call: Any = None,
    save_fn: Optional[Callable[[], None]] = None,
) -> Dict[str, Any]:
    rw = camp.get("result_webhook")
    if not isinstance(rw, dict) or not rw.get("enabled"):
        return {"ok": False, "skipped": True}
    url = str(rw.get("url") or "").strip()
    ok_url, err_url = validate_outbound_url(url)
    if not ok_url:
        return {"ok": False, "error": err_url}

    status_norm = str(rec.get("status") or "").strip().lower()
    allowed_events = rw.get("events")
    if isinstance(allowed_events, list) and allowed_events:
        norm_allowed = {str(e).strip().lower() for e in allowed_events}
        # Map internal statuses to event keys
        ev_map = {
            "answered": "answered",
            "completed": "answered",
            "noanswer": "no_answer",
            "no_answer": "no_answer",
            "busy": "busy",
            "voicemail": "voicemail",
            "failed": "failed",
            "retry": "retry",
        }
        ev_key = ev_map.get(status_norm, status_norm)
        if ev_key not in norm_allowed and "all" not in norm_allowed:
            return {"ok": False, "skipped": True}

    payload = {
        "event": "dialer.call.completed",
        "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
        "campaign_id": str(camp.get("id") or ""),
        "campaign_name": str(camp.get("name") or ""),
        "record_id": rec.get("id"),
        "external_id": str(rec.get("external_id") or ""),
        "call_id": str(rec.get("call_id") or ""),
        "phone": str(rec.get("phone") or ""),
        "name": str(rec.get("name") or ""),
        "status": status_norm,
        "dialstatus": str(rec.get("last_dialstatus") or ""),
        "duration_seconds": int(rec.get("talk_duration") or 0),
        "retries_used": int(rec.get("retries") or 0),
        "agent_name": str(rec.get("agent_name") or ""),
        "disposition": str(rec.get("disposition") or ""),
        "recording_url": str(rec.get("recording_path") or ""),
        "ai_summary": str(getattr(db_call, "summary", None) or getattr(db_call, "agent_notes", None) or ""),
        "variables": rec.get("variables") if isinstance(rec.get("variables"), dict) else {},
        "completed_at": str(rec.get("completed_at") or ""),
    }

    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    auth_type = str(rw.get("auth_type") or "none").strip().lower()
    auth_secret = str(rw.get("auth_secret") or "").strip()
    auth_hdr = str(rw.get("auth_header_name") or "X-Webhook-Secret").strip() or "X-Webhook-Secret"

    headers: Dict[str, str] = {
        "Content-Type": "application/json",
        "User-Agent": "Nornia-Dialer-Webhook/1.0",
    }
    if auth_secret:
        if auth_type == "hmac":
            sig = hmac.new(auth_secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
            headers["X-Nornia-Signature"] = f"sha256={sig}"
        elif auth_type == "bearer":
            headers["Authorization"] = auth_secret if auth_secret.lower().startswith("bearer ") else f"Bearer {auth_secret}"
        elif auth_type == "header":
            headers[auth_hdr] = auth_secret

    now_iso = datetime.datetime.utcnow().isoformat() + "Z"
    try:
        async with httpx.AsyncClient(timeout=8.0, verify=False) as client:
            resp = await client.post(url, content=body_bytes, headers=headers)
        ok_resp = 200 <= resp.status_code < 300
        rec["webhook_status"] = f"HTTP {resp.status_code}"
        camp["result_webhook_meta"] = {
            "last_sent_at": now_iso,
            "last_status": "ok" if ok_resp else f"http_{resp.status_code}",
            "last_error": "" if ok_resp else (resp.text or "")[:180],
        }
        if save_fn:
            save_fn()
        return {"ok": ok_resp, "status_code": resp.status_code}
    except Exception as exc:
        rec["webhook_status"] = "ERROR"
        camp["result_webhook_meta"] = {
            "last_sent_at": now_iso,
            "last_status": "error",
            "last_error": str(exc)[:180],
        }
        if save_fn:
            save_fn()
        print(f"[Dialer Result Webhook Warning] camp={camp.get('id')} url={url}: {exc}")
        return {"ok": False, "error": str(exc)}


async def _poller_loop():
    await asyncio.sleep(8.0)
    while True:
        try:
            from backend.main import settings_db, save_settings
            campaigns = settings_db.get("dialer_campaigns", []) or []
            now_dt = datetime.datetime.utcnow()
            for camp in list(campaigns):
                if not isinstance(camp, dict):
                    continue
                ws_cfg = camp.get("web_source")
                if not isinstance(ws_cfg, dict) or not ws_cfg.get("enabled"):
                    continue
                if str(camp.get("status") or "").lower() != "running":
                    continue
                interval_min = max(1, min(1440, int(ws_cfg.get("sync_interval_minutes") or 5)))
                meta = camp.get("web_source_meta") or {}
                last_sync_s = str(meta.get("last_sync_at") or "").strip()
                should_sync = True
                if last_sync_s:
                    try:
                        last_dt = datetime.datetime.fromisoformat(last_sync_s.replace("Z", ""))
                        if (now_dt - last_dt).total_seconds() < (interval_min * 60):
                            should_sync = False
                    except Exception:
                        pass
                if should_sync:
                    await sync_campaign_from_web_source(camp, save_fn=lambda: save_settings(settings_db))
        except Exception as exc:
            print(f"[Dialer WebSource Poller Warning]: {exc}")
        await asyncio.sleep(30.0)


def start_dialer_web_source_poller():
    global _POLLER_TASK
    try:
        if _POLLER_TASK is None or _POLLER_TASK.done():
            _POLLER_TASK = asyncio.create_task(_poller_loop())
    except Exception as exc:
        print(f"[Dialer WebSource Poller Startup Warning]: {exc}")
