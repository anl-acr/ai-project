"""
Nornia Enterprise Live CRM & ERP Call Dispatch Engine.

Completely isolated from core telephony paths:
- Does ZERO work when no CRM integration is enabled (0 ms overhead).
- Runs all post-call API pushes asynchronously with short timeouts and strict try/except guards,
  ensuring CRM timeouts or errors NEVER impact live audio, recordings, or CDR persistence.
- Supports provider-native caller lookup & post-call activity/ticket logging for:
  Zoho CRM, HubSpot, Salesforce, Bitrix24, Pipedrive, Zendesk, Freshdesk,
  Microsoft Dynamics 365, Paraşüt, Logo/Mikro ERP REST API, and Microsoft Teams Webhook.
"""

from __future__ import annotations

import base64
import datetime
import re
import time
from typing import Any, Dict, List, Optional

import httpx


# In-memory TTL cache for caller lookups: { f"{crm_id}:{last10}": (expire_ts, result_dict) }
_CRM_LOOKUP_CACHE: Dict[str, Any] = {}


def _decrypt_crm_secret(val: Any) -> str:
    s = str(val or "").strip()
    if not s:
        return ""
    if s.startswith("ENC_V1:"):
        try:
            from backend.services.crypto_vault import decrypt_secret
            return str(decrypt_secret(s) or "").strip()
        except Exception as ex:
            print(f"[CRM Live Sync] Secret decrypt warning: {ex}")
            return ""
    return s


def _clean_digits(phone: str) -> str:
    return re.sub(r"\D", "", str(phone or ""))


def _last10(phone: str) -> str:
    d = _clean_digits(phone)
    return d[-10:] if len(d) >= 10 else d


def _get_active_live_crms(settings_db: dict) -> List[Dict[str, Any]]:
    """Returns only enabled, non-simulation CRM items with valid URL/key."""
    try:
        from backend.services.enterprise_integrations_service import get_merged_crm_integrations
        merged = get_merged_crm_integrations(settings_db)
        catalog = merged.get("catalog") or []
        global_cfg = merged.get("global_settings") or {}
        primary_id = str(global_cfg.get("active_primary_crm") or "").strip()
        timeout_sec = max(1.5, min(10.0, float(global_cfg.get("timeout_ms") or 2500) / 1000.0))
        cache_min = max(1, min(120, int(global_cfg.get("cache_lookup_minutes") or 15)))

        active = []
        for item in catalog:
            if not item.get("enabled"):
                continue
            if item.get("simulation_mode", True):
                continue
            c = dict(item)
            c["_api_key_plain"] = _decrypt_crm_secret(c.get("api_key"))
            c["_timeout_sec"] = timeout_sec
            c["_cache_sec"] = cache_min * 60
            c["_is_primary"] = (c.get("id") == primary_id)
            active.append(c)

        active.sort(key=lambda x: (0 if x.get("_is_primary") else 1))
        return active
    except Exception as ex:
        print(f"[CRM Live Sync] Config read warning: {ex}")
        return []


def _build_screen_pop_url(crm: Dict[str, Any], phone: str) -> str:
    tpl = str(crm.get("screen_pop_url") or crm.get("screen_pop_template") or "").strip()
    if not tpl:
        return ""
    return tpl.replace("{caller}", str(phone or "").strip())


async def lookup_caller_in_single_crm(crm: Dict[str, Any], phone: str) -> Dict[str, Any]:
    """Performs a live provider-native caller lookup against one configured CRM."""
    cid = str(crm.get("id") or "")
    api_url = str(crm.get("api_url") or crm.get("default_api_url") or "").strip().rstrip("/")
    token = crm.get("_api_key_plain") or _decrypt_crm_secret(crm.get("api_key"))
    client_id = str(crm.get("client_id") or "").strip()
    org_id = str(crm.get("org_id") or "").strip()
    timeout_sec = float(crm.get("_timeout_sec") or 4.0)
    l10 = _last10(phone)

    if not api_url or not l10:
        return {"ok": False, "crm_id": cid, "error": "Geçersiz API URL veya telefon numarası."}

    t0 = time.time()
    try:
        async with httpx.AsyncClient(timeout=timeout_sec, follow_redirects=False) as client:
            matched = None
            status_code = 0

            if cid == "hubspot":
                resp = await client.post(
                    f"{api_url}/crm/v3/objects/contacts/search",
                    headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                    json={
                        "filterGroups": [{
                            "filters": [{"propertyName": "phone", "operator": "CONTAINS_TOKEN", "value": f"*{l10}"}]
                        }],
                        "properties": ["firstname", "lastname", "company", "email", "phone"],
                        "limit": 3,
                    },
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    results = (resp.json() or {}).get("results") or []
                    if results:
                        p = results[0].get("properties") or {}
                        full = f"{p.get('firstname') or ''} {p.get('lastname') or ''}".strip() or p.get("email") or phone
                        matched = {
                            "id": str(results[0].get("id") or ""),
                            "full_name": full,
                            "company": p.get("company") or "",
                            "email": p.get("email") or "",
                            "phone": p.get("phone") or phone,
                        }

            elif cid == "zoho_crm":
                resp = await client.get(
                    f"{api_url}/Contacts/search",
                    headers={"Authorization": f"Zoho-oauthtoken {token}"},
                    params={"phone": l10},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    rows = (resp.json() or {}).get("data") or []
                    if rows:
                        r0 = rows[0]
                        matched = {
                            "id": str(r0.get("id") or ""),
                            "full_name": r0.get("Full_Name") or f"{r0.get('First_Name') or ''} {r0.get('Last_Name') or ''}".strip() or phone,
                            "company": (r0.get("Account_Name") or {}).get("name") if isinstance(r0.get("Account_Name"), dict) else str(r0.get("Account_Name") or ""),
                            "email": r0.get("Email") or "",
                            "phone": r0.get("Phone") or r0.get("Mobile") or phone,
                        }

            elif cid == "bitrix24":
                base_hook = api_url.rstrip("/")
                resp = await client.post(
                    f"{base_hook}/crm.duplicate.findbycomm.json",
                    json={"type": "PHONE", "values": [phone, l10, f"+90{l10}", f"0{l10}"]},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    res_obj = (resp.json() or {}).get("result") or {}
                    contact_ids = res_obj.get("CONTACT") or res_obj.get("LEAD") or []
                    if contact_ids:
                        ent_id = contact_ids[0]
                        is_contact = bool(res_obj.get("CONTACT"))
                        ep = "crm.contact.get.json" if is_contact else "crm.lead.get.json"
                        r_det = await client.post(f"{base_hook}/{ep}", json={"id": ent_id})
                        det = (r_det.json() or {}).get("result") or {} if r_det.status_code == 200 else {}
                        full = f"{det.get('NAME') or ''} {det.get('LAST_NAME') or ''}".strip() or det.get("TITLE") or f"Bitrix #{ent_id}"
                        matched = {
                            "id": str(ent_id),
                            "full_name": full,
                            "company": det.get("COMPANY_TITLE") or "",
                            "email": ((det.get("EMAIL") or [{}])[0] or {}).get("VALUE") or "",
                            "phone": phone,
                        }

            elif cid == "pipedrive":
                resp = await client.get(
                    f"{api_url}/persons/search",
                    params={"term": l10, "fields": "phone", "api_token": token, "limit": 3},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    items = ((resp.json() or {}).get("data") or {}).get("items") or []
                    if items:
                        it = items[0].get("item") or {}
                        matched = {
                            "id": str(it.get("id") or ""),
                            "full_name": it.get("name") or phone,
                            "company": (it.get("organization") or {}).get("name") if isinstance(it.get("organization"), dict) else "",
                            "email": ((it.get("emails") or [""])[0]) if isinstance(it.get("emails"), list) else "",
                            "phone": phone,
                        }

            elif cid == "zendesk":
                raw_basic = f"{client_id}/token:{token}" if client_id else token
                auth_b64 = base64.b64encode(raw_basic.encode("utf-8")).decode("ascii")
                resp = await client.get(
                    f"{api_url}/users/search.json",
                    headers={"Authorization": f"Basic {auth_b64}"},
                    params={"query": l10},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    users = (resp.json() or {}).get("users") or []
                    if users:
                        u0 = users[0]
                        matched = {
                            "id": str(u0.get("id") or ""),
                            "full_name": u0.get("name") or phone,
                            "company": "",
                            "email": u0.get("email") or "",
                            "phone": u0.get("phone") or phone,
                        }

            elif cid == "freshdesk":
                auth_b64 = base64.b64encode(f"{token}:X".encode("utf-8")).decode("ascii")
                resp = await client.get(
                    f"{api_url}/contacts",
                    headers={"Authorization": f"Basic {auth_b64}"},
                    params={"phone": l10},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    rows = resp.json() if isinstance(resp.json(), list) else []
                    if rows:
                        c0 = rows[0]
                        matched = {
                            "id": str(c0.get("id") or ""),
                            "full_name": c0.get("name") or phone,
                            "company": "",
                            "email": c0.get("email") or "",
                            "phone": c0.get("phone") or c0.get("mobile") or phone,
                        }

            elif cid == "salesforce":
                soql = f"SELECT Id, Name, Phone, Email, Account.Name FROM Contact WHERE Phone LIKE '%{l10}%' LIMIT 3"
                resp = await client.get(
                    f"{api_url}/services/data/v59.0/query",
                    headers={"Authorization": f"Bearer {token}"},
                    params={"q": soql},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    recs = (resp.json() or {}).get("records") or []
                    if recs:
                        r0 = recs[0]
                        matched = {
                            "id": str(r0.get("Id") or ""),
                            "full_name": r0.get("Name") or phone,
                            "company": (r0.get("Account") or {}).get("Name") if isinstance(r0.get("Account"), dict) else "",
                            "email": r0.get("Email") or "",
                            "phone": r0.get("Phone") or phone,
                        }

            elif cid == "dynamics_365":
                resp = await client.get(
                    f"{api_url}/contacts",
                    headers={"Authorization": f"Bearer {token}", "OData-MaxVersion": "4.0", "OData-Version": "4.0"},
                    params={"$filter": f"contains(telephone1,'{l10}') or contains(mobilephone,'{l10}')", "$top": 3},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    vals = (resp.json() or {}).get("value") or []
                    if vals:
                        v0 = vals[0]
                        matched = {
                            "id": str(v0.get("contactid") or ""),
                            "full_name": v0.get("fullname") or phone,
                            "company": "",
                            "email": v0.get("emailaddress1") or "",
                            "phone": v0.get("telephone1") or v0.get("mobilephone") or phone,
                        }

            elif cid == "parasut":
                comp_path = f"{api_url}/{org_id}/contacts" if org_id and not api_url.endswith("/contacts") else api_url
                resp = await client.get(
                    comp_path,
                    headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
                    params={"filter[phone]": l10},
                )
                status_code = resp.status_code
                if resp.status_code == 200:
                    rows = (resp.json() or {}).get("data") or []
                    if rows:
                        attr = rows[0].get("attributes") or {}
                        matched = {
                            "id": str(rows[0].get("id") or ""),
                            "full_name": attr.get("name") or phone,
                            "company": attr.get("short_name") or attr.get("name") or "",
                            "email": attr.get("email") or "",
                            "phone": attr.get("phone") or phone,
                        }

            elif cid == "ms_teams":
                # Teams incoming webhook is push-only; verify URL format cleanly
                status_code = 200
                matched = None

            else:
                # Generic REST ERP / Logo / Mikro lookup
                hdrs = {"Accept": "application/json", "User-Agent": "Nornia-PBX-CRM/3.16"}
                if token:
                    hdrs["Authorization"] = f"Bearer {token}"
                resp = await client.get(api_url, headers=hdrs, params={"phone": l10})
                status_code = resp.status_code
                if 200 <= resp.status_code < 300:
                    body = resp.json() if resp.content else {}
                    if isinstance(body, list) and body:
                        body = body[0]
                    if isinstance(body, dict) and (body.get("full_name") or body.get("name") or body.get("title") or body.get("unvan")):
                        matched = {
                            "id": str(body.get("id") or body.get("code") or ""),
                            "full_name": body.get("full_name") or body.get("name") or body.get("title") or body.get("unvan"),
                            "company": body.get("company") or body.get("unvan") or "",
                            "email": body.get("email") or "",
                            "phone": body.get("phone") or phone,
                        }

            latency_ms = max(1, int((time.time() - t0) * 1000))
            ok = (200 <= status_code < 300) or status_code == 204
            return {
                "ok": ok,
                "crm_id": cid,
                "crm_name": crm.get("name") or cid,
                "http_status": status_code,
                "latency_ms": latency_ms,
                "matched_contact": matched,
                "screen_pop_url": _build_screen_pop_url(crm, phone) if crm.get("screen_pop_enabled", True) else "",
            }
    except Exception as ex:
        return {
            "ok": False,
            "crm_id": cid,
            "crm_name": crm.get("name") or cid,
            "latency_ms": max(1, int((time.time() - t0) * 1000)),
            "error": str(ex),
        }


async def lookup_caller_in_active_crms(phone: str, settings_db: dict) -> Optional[Dict[str, Any]]:
    """Checks active live CRMs (with TTL cache) for caller information & Screen Pop URL."""
    l10 = _last10(phone)
    if len(l10) < 7:
        return None
    active_crms = _get_active_live_crms(settings_db)
    if not active_crms:
        return None

    now = time.time()
    for crm in active_crms:
        if not crm.get("caller_id_lookup", True):
            continue
        if crm.get("id") == "ms_teams":
            continue
        ckey = f"{crm['id']}:{l10}"
        cached = _CRM_LOOKUP_CACHE.get(ckey)
        if cached and cached[0] > now:
            if cached[1] and cached[1].get("matched_contact"):
                return cached[1]
            continue

        res = await lookup_caller_in_single_crm(crm, phone)
        _CRM_LOOKUP_CACHE[ckey] = (now + float(crm.get("_cache_sec") or 900), res)
        if res.get("ok") and res.get("matched_contact"):
            return res
    return None


async def dispatch_crm_call_ended(
    *,
    call_id: str,
    caller_number: str,
    callee_number: str,
    direction: str,
    status: str,
    talk_duration: int,
    agent_name: str = "",
    summary: str = "",
    recording_url: str = "",
    settings_db: Optional[dict] = None,
) -> List[Dict[str, Any]]:
    """
    Background post-call activity / ticket / Teams notification dispatcher.
    Zero overhead if no live CRM is enabled; fully protected against exceptions/timeouts.
    """
    if settings_db is None:
        try:
            from backend.main import settings_db as _sdb
            settings_db = _sdb
        except Exception:
            return []

    active_crms = _get_active_live_crms(settings_db)
    if not active_crms:
        return []

    is_missed = str(status or "").lower() in ("no_answer", "busy", "failed", "cancelled", "missed")
    customer_phone = caller_number if str(direction or "").lower() == "inbound" else callee_number
    l10 = _last10(customer_phone)
    if len(l10) < 7:
        return []

    now_iso = datetime.datetime.utcnow().isoformat() + "Z"
    dir_tr = "Gelen Çağrı" if str(direction or "").lower() == "inbound" else "Giden Çağrı"
    st_tr = "Cevapsız" if is_missed else "Tamamlandı"
    subject = f"[Nornia] {dir_tr} ({st_tr}) — {customer_phone}"
    body_lines = [
        f"Çağrı ID: {call_id}",
        f"Yön / Durum: {dir_tr} • {st_tr}",
        f"Arayan: {caller_number} ➔ Aranan: {callee_number}",
        f"Temsilci: {agent_name or '-'}",
        f"Konuşma Süresi: {int(talk_duration or 0)} sn",
    ]
    if recording_url:
        body_lines.append(f"Ses Kaydı: {recording_url}")
    if summary:
        body_lines.append(f"AI Özeti: {summary[:1000]}")
    note_text = "\n".join(body_lines)

    results: List[Dict[str, Any]] = []
    for crm in active_crms:
        if not crm.get("auto_log_calls", True) and not (is_missed and crm.get("create_task_on_missed", True)):
            continue
        cid = str(crm.get("id") or "")
        api_url = str(crm.get("api_url") or crm.get("default_api_url") or "").strip().rstrip("/")
        token = crm.get("_api_key_plain") or ""
        client_id = str(crm.get("client_id") or "").strip()
        timeout_sec = max(3.0, float(crm.get("_timeout_sec") or 4.0))
        if not api_url:
            continue

        try:
            async with httpx.AsyncClient(timeout=timeout_sec, follow_redirects=False) as client:
                resp = None
                if cid == "hubspot":
                    resp = await client.post(
                        f"{api_url}/crm/v3/objects/calls",
                        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                        json={
                            "properties": {
                                "hs_timestamp": now_iso,
                                "hs_call_title": subject,
                                "hs_call_body": note_text,
                                "hs_call_direction": "INBOUND" if direction == "inbound" else "OUTBOUND",
                                "hs_call_duration": str(int(talk_duration or 0) * 1000),
                                "hs_call_from_number": caller_number,
                                "hs_call_to_number": callee_number,
                                "hs_call_status": "COMPLETED" if not is_missed else "NO_ANSWER",
                                **({"hs_call_recording_url": recording_url} if recording_url else {}),
                            }
                        },
                    )

                elif cid == "bitrix24":
                    base_hook = api_url.rstrip("/")
                    reg = await client.post(
                        f"{base_hook}/telephony.externalcall.register.json",
                        json={
                            "USER_ID": 1,
                            "PHONE_NUMBER": customer_phone,
                            "TYPE": 2 if direction == "inbound" else 1,
                            "SHOW": 0,
                        },
                    )
                    b_call_id = ((reg.json() or {}).get("result") or {}).get("CALL_ID") if reg.status_code == 200 else None
                    if b_call_id:
                        resp = await client.post(
                            f"{base_hook}/telephony.externalcall.finish.json",
                            json={
                                "CALL_ID": b_call_id,
                                "USER_ID": 1,
                                "DURATION": int(talk_duration or 0),
                                "STATUS_CODE": "304" if is_missed else "200",
                                **({"RECORD_URL": recording_url} if recording_url else {}),
                                "ADD_TO_CHAT": 1,
                            },
                        )
                    else:
                        resp = reg

                elif cid == "zoho_crm":
                    resp = await client.post(
                        f"{api_url}/Calls",
                        headers={"Authorization": f"Zoho-oauthtoken {token}", "Content-Type": "application/json"},
                        json={
                            "data": [{
                                "Subject": subject,
                                "Call_Type": "Inbound" if direction == "inbound" else "Outbound",
                                "Call_Duration": f"{int(talk_duration or 0) // 60:02d}:{int(talk_duration or 0) % 60:02d}",
                                "Description": note_text,
                                "Call_Result": st_tr,
                            }]
                        },
                    )

                elif cid == "pipedrive":
                    resp = await client.post(
                        f"{api_url}/activities",
                        params={"api_token": token},
                        json={
                            "subject": subject,
                            "type": "call",
                            "done": 0 if is_missed else 1,
                            "note": note_text,
                        },
                    )

                elif cid == "zendesk":
                    if is_missed or crm.get("auto_log_calls", True):
                        raw_basic = f"{client_id}/token:{token}" if client_id else token
                        auth_b64 = base64.b64encode(raw_basic.encode("utf-8")).decode("ascii")
                        resp = await client.post(
                            f"{api_url}/tickets.json",
                            headers={"Authorization": f"Basic {auth_b64}", "Content-Type": "application/json"},
                            json={
                                "ticket": {
                                    "subject": subject,
                                    "comment": {"body": note_text},
                                    "priority": "high" if is_missed else "normal",
                                    "tags": ["nornia_pbx", direction, status],
                                }
                            },
                        )

                elif cid == "freshdesk":
                    auth_b64 = base64.b64encode(f"{token}:X".encode("utf-8")).decode("ascii")
                    resp = await client.post(
                        f"{api_url}/tickets",
                        headers={"Authorization": f"Basic {auth_b64}", "Content-Type": "application/json"},
                        json={
                            "subject": subject,
                            "description": note_text.replace("\n", "<br/>"),
                            "phone": customer_phone,
                            "priority": 3 if is_missed else 1,
                            "status": 2 if is_missed else 5,
                            "source": 3,
                        },
                    )

                elif cid == "salesforce":
                    resp = await client.post(
                        f"{api_url}/services/data/v59.0/sobjects/Task",
                        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                        json={
                            "Subject": subject,
                            "TaskSubtype": "Call",
                            "CallType": "Inbound" if direction == "inbound" else "Outbound",
                            "CallDurationInSeconds": int(talk_duration or 0),
                            "Status": "Not Started" if is_missed else "Completed",
                            "Description": note_text,
                        },
                    )

                elif cid == "dynamics_365":
                    resp = await client.post(
                        f"{api_url}/phonecalls",
                        headers={
                            "Authorization": f"Bearer {token}",
                            "Content-Type": "application/json",
                            "OData-MaxVersion": "4.0",
                            "OData-Version": "4.0",
                        },
                        json={
                            "subject": subject,
                            "phonenumber": customer_phone,
                            "directioncode": direction != "inbound",
                            "actualdurationminutes": max(1, int(talk_duration or 0) // 60) if talk_duration else 0,
                            "description": note_text,
                        },
                    )

                elif cid == "ms_teams":
                    resp = await client.post(
                        api_url,
                        headers={"Content-Type": "application/json"},
                        json={
                            "@type": "MessageCard",
                            "@context": "http://schema.org/extensions",
                            "themeColor": "E11D48" if is_missed else "10B981",
                            "summary": subject,
                            "sections": [{
                                "activityTitle": subject,
                                "facts": [
                                    {"name": "Arayan", "value": caller_number},
                                    {"name": "Aranan", "value": callee_number},
                                    {"name": "Temsilci", "value": agent_name or "-"},
                                    {"name": "Süre", "value": f"{int(talk_duration or 0)} sn"},
                                ],
                                "text": summary[:600] if summary else "",
                            }],
                        },
                    )

                else:
                    # Generic ERP / Logo / Mikro / Paraşüt webhook log
                    hdrs = {"Content-Type": "application/json", "User-Agent": "Nornia-PBX-CRM/3.16"}
                    if token:
                        hdrs["Authorization"] = f"Bearer {token}"
                    resp = await client.post(
                        api_url,
                        headers=hdrs,
                        json={
                            "event": "call.ended",
                            "call_id": call_id,
                            "direction": direction,
                            "status": status,
                            "caller_number": caller_number,
                            "callee_number": callee_number,
                            "talk_duration": int(talk_duration or 0),
                            "agent_name": agent_name,
                            "summary": summary,
                            "recording_url": recording_url,
                            "timestamp": now_iso,
                        },
                    )

                ok = bool(resp is not None and 200 <= resp.status_code < 300)
                print(
                    f"[CRM Live Sync] {cid} call={call_id} status={'OK' if ok else 'WARN'} "
                    f"http={getattr(resp, 'status_code', '-')}"
                )
                results.append({"crm_id": cid, "ok": ok, "http_status": getattr(resp, "status_code", 0)})
        except Exception as ex:
            print(f"[CRM Live Sync] {cid} call={call_id} warning: {ex}")
            results.append({"crm_id": cid, "ok": False, "error": str(ex)})

    return results
