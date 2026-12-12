"""
Starter / Core IP PBX Reports Service
1. Abone Çağrı Adet & Özet Raporu + Pasif Dahililer & Cihaz Kullanımı (`reports_subscriber_summary`)
2. Doğrudan Cevapsız Çağrı & Geri Dönüş Takibi (`reports_direct_missed`)
"""

import datetime
import re
from typing import Any, Dict, List, Optional, Set, Tuple

MISSED_STATUSES = {
    "no_answer",
    "missed",
    "busy",
    "failed",
    "cancelled",
    "canceled",
    "abandoned",
    "rejected",
    "timeout",
    "congestion",
    "unanswered",
}

ANSWERED_STATUSES = {
    "completed",
    "answered",
    "transferred",
    "connected",
}


def _digits_only(val: Any) -> str:
    return re.sub(r"\D+", "", str(val or ""))


def _phone_key(val: Any) -> str:
    d = _digits_only(val)
    if len(d) >= 10:
        return d[-10:]
    return d


def _is_external_number(val: Any, ext_set: Set[str]) -> bool:
    raw = str(val or "").strip()
    if not raw or raw.lower() in ("anonymous", "unknown", "s", "none"):
        return False
    if raw in ext_set:
        return False
    d = _digits_only(raw)
    if d in ext_set:
        return False
    return len(d) >= 7


def _is_call_answered(call_obj: Any) -> bool:
    status = str(getattr(call_obj, "status", "") or "").strip().lower()
    if status in MISSED_STATUSES:
        return False
    talk_dur = int(getattr(call_obj, "talk_duration", None) or 0)
    answered_at = getattr(call_obj, "answered_at", None)
    if talk_dur > 0 or answered_at is not None:
        return True
    if status in ANSWERED_STATUSES:
        return True
    return False


def _call_talk_sec(call_obj: Any) -> int:
    td = getattr(call_obj, "talk_duration", None)
    if td is not None:
        try:
            return max(0, int(td))
        except Exception:
            pass
    ans = getattr(call_obj, "answered_at", None)
    end = getattr(call_obj, "end_time", None)
    if ans and end and end >= ans:
        return max(0, int((end - ans).total_seconds()))
    return 0


def _call_ring_sec(call_obj: Any) -> int:
    st = getattr(call_obj, "start_time", None)
    ans = getattr(call_obj, "answered_at", None)
    end = getattr(call_obj, "end_time", None)
    if st and ans and ans >= st:
        return max(0, int((ans - st).total_seconds()))
    if st and end and end >= st and not _is_call_answered(call_obj):
        return max(0, int((end - st).total_seconds()))
    return 0


def _to_tr_iso(dt: Optional[datetime.datetime]) -> Optional[str]:
    if not dt:
        return None
    try:
        tr = dt + datetime.timedelta(hours=3)
        return tr.strftime("%Y-%m-%d %H:%M:%S")
    except Exception:
        return str(dt)


def _resolve_ext_from_text(text: Any, ext_set: Set[str], name_to_ext: Dict[str, str]) -> Optional[str]:
    raw = str(text or "").strip()
    if not raw:
        return None
    if raw in ext_set:
        return raw
    d = _digits_only(raw)
    if d in ext_set:
        return d
    low = raw.lower()
    if low in name_to_ext:
        return name_to_ext[low]
    # Extract trailing/parenthesized extension e.g. "Anıl Acar (1000)" or "PJSIP/1000-001"
    for m in re.findall(r"\b(\d{2,6})\b", raw):
        if m in ext_set:
            return m
    return None


def _build_contact_lookup(contacts: List[Dict[str, Any]]) -> Dict[str, str]:
    lookup: Dict[str, str] = {}
    for c in contacts or []:
        if not isinstance(c, dict):
            continue
        name = str(c.get("name") or c.get("full_name") or "").strip()
        if not name:
            continue
        for field in ("phone", "phone_number", "mobile", "gsm", "work_phone"):
            pk = _phone_key(c.get(field))
            if pk and len(pk) >= 7:
                lookup[pk] = name
    return lookup


def _extract_pickup_ext(call_obj: Any, ext_set: Set[str], name_to_ext: Dict[str, str]) -> Optional[str]:
    hsrc = str(getattr(call_obj, "hangup_source", "") or "").strip()
    if hsrc.lower().startswith("pickup:"):
        raw = hsrc.split(":", 1)[1].strip()
        resolved = _resolve_ext_from_text(raw, ext_set, name_to_ext)
        if resolved:
            return resolved
    td = getattr(call_obj, "transfer_details", None)
    if isinstance(td, str):
        try:
            import json as _json_pbx
            td = _json_pbx.loads(td)
        except Exception:
            td = None
    if isinstance(td, dict):
        pi = td.get("pickup_info")
        if isinstance(pi, dict) and (pi.get("is_picked_up") or pi.get("picker_ext")):
            resolved = _resolve_ext_from_text(pi.get("picker_ext") or pi.get("picker_name"), ext_set, name_to_ext)
            if resolved:
                return resolved
    return None


def _extract_queue_answered_ext(call_obj: Any, ext_set: Set[str], name_to_ext: Dict[str, str]) -> Optional[str]:
    hsrc = str(getattr(call_obj, "hangup_source", "") or "").strip()
    if ":answered:" in hsrc.lower():
        idx = hsrc.lower().rfind(":answered:")
        raw = hsrc[idx + len(":answered:"):].strip()
        resolved = _resolve_ext_from_text(raw, ext_set, name_to_ext)
        if resolved:
            return resolved
    return None


def _resolve_subscriber_group_member_exts(
    group_obj: Dict[str, Any],
    ext_by_uid: Dict[str, str],
    ext_set: Set[str],
) -> Set[str]:
    out: Set[str] = set()
    raw_members = group_obj.get("extensions") or group_obj.get("members") or group_obj.get("user_ids") or []
    if not isinstance(raw_members, list):
        return out
    for m in raw_members:
        if isinstance(m, dict):
            cand_ext = str(m.get("extension") or "").strip()
            cand_uid = str(m.get("user_id") or m.get("id") or "").strip()
            if cand_ext in ext_set:
                out.add(cand_ext)
            elif cand_uid and cand_uid in ext_by_uid:
                out.add(ext_by_uid[cand_uid])
        else:
            s = str(m or "").strip()
            if not s:
                continue
            if s in ext_set:
                out.add(s)
            elif s in ext_by_uid:
                out.add(ext_by_uid[s])
    return out


def build_subscriber_summary_report(
    calls: List[Any],
    users: List[Dict[str, Any]],
    registered_endpoints: Optional[Dict[str, Any]] = None,
    all_time_last_call_by_ext: Optional[Dict[str, datetime.datetime]] = None,
    department: str = "",
    subscriber_group: str = "",
    subscriber_groups: Optional[List[Dict[str, Any]]] = None,
    direction: str = "all",
    search: str = "",
    extensions: str = "",
    contacts: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Aggregates per-subscriber call counts & talk durations for Starter IP PBX,
    plus identifies passive (0-call) subscribers and their live registration state.
    """
    reg_map = registered_endpoints if isinstance(registered_endpoints, dict) else {}
    last_all_map = all_time_last_call_by_ext if isinstance(all_time_last_call_by_ext, dict) else {}
    contact_lookup = _build_contact_lookup(contacts or [])

    ext_set: Set[str] = set()
    ext_by_uid: Dict[str, str] = {}
    name_to_ext: Dict[str, str] = {}
    buckets: Dict[str, Dict[str, Any]] = {}
    departments_set: Set[str] = set()

    for u in users or []:
        if not isinstance(u, dict):
            continue
        ext = str(u.get("extension") or "").strip()
        if not ext:
            continue
        # Exclude non-callable system administrator accounts (e.g. "admin", "superadmin")
        ext_low = ext.lower()
        uname_low = str(u.get("username") or "").strip().lower()
        if ext_low in ("admin", "superadmin", "root", "system") or uname_low == "admin" and not any(ch.isdigit() for ch in ext):
            continue
        if not any(ch.isdigit() for ch in ext):
            continue
        name = str(u.get("name") or u.get("full_name") or f"Dahili {ext}").strip()
        dept = str(u.get("department") or u.get("location") or u.get("group") or "").strip()
        if dept:
            departments_set.add(dept)

        ext_set.add(ext)
        uid_s = str(u.get("id") or "").strip()
        if uid_s:
            ext_by_uid[uid_s] = ext
        if name:
            name_to_ext[name.lower()] = ext

        reg_info = reg_map.get(ext) or reg_map.get(f"PJSIP/{ext}") or reg_map.get(f"SIP/{ext}") or reg_map.get(f"SCCP/{ext}")
        is_online = False
        ip_addr = ""
        device_info = ""
        if isinstance(reg_info, dict):
            st = str(reg_info.get("status") or "").lower()
            is_online = bool(reg_info.get("online") or st in ("registered", "reachable", "online", "available", "ok", "created", "updated"))
            ip_addr = str(reg_info.get("ip_address") or reg_info.get("ip") or reg_info.get("uri") or "").strip()
            device_info = str(reg_info.get("user_agent") or reg_info.get("device") or reg_info.get("driver") or "").strip()
        elif isinstance(reg_info, str) and reg_info.strip():
            is_online = True
            ip_addr = reg_info.strip()
        elif bool(reg_info):
            is_online = True

        # Check user's configured desk phone brand/MAC if available
        mac = str(u.get("mac_address") or u.get("phone_mac") or "").strip()
        phone_model = str(u.get("phone_model") or u.get("device_model") or "").strip()
        if not device_info and (phone_model or mac):
            device_info = f"{phone_model} ({mac})".strip() if phone_model and mac else (phone_model or mac)

        buckets[ext] = {
            "extension": ext,
            "name": name,
            "department": dept,
            "subscriber_groups": [],
            "role": str(u.get("role") or "user"),
            "is_online": is_online,
            "ip_address": ip_addr,
            "device_info": device_info,
            "inbound_total": 0,
            "inbound_answered": 0,
            "inbound_missed": 0,
            "outbound_total": 0,
            "outbound_answered": 0,
            "outbound_missed": 0,
            "internal_total": 0,
            "internal_answered": 0,
            "internal_missed": 0,
            "total_calls": 0,
            "answered_calls": 0,
            "missed_calls": 0,
            "answer_rate_pct": 0.0,
            "total_talk_sec": 0,
            "avg_talk_sec": 0,
            "last_call_dt": None,
            "last_call_at": _to_tr_iso(last_all_map.get(ext)),
            "recent_calls": [],
        }

    # Map subscriber groups -> member extensions
    sg_catalog: List[Dict[str, Any]] = []
    sg_members_by_key: Dict[str, Set[str]] = {}
    for g in subscriber_groups or []:
        if not isinstance(g, dict):
            continue
        g_id = str(g.get("id") or "").strip()
        g_name = str(g.get("name") or "").strip()
        if not g_name:
            continue
        m_exts = _resolve_subscriber_group_member_exts(g, ext_by_uid, ext_set)
        sg_catalog.append({"id": g_id or g_name, "name": g_name, "member_count": len(m_exts)})
        if g_id:
            sg_members_by_key[g_id.lower()] = m_exts
        sg_members_by_key[g_name.lower()] = m_exts
        for me in m_exts:
            if me in buckets and g_name not in buckets[me]["subscriber_groups"]:
                buckets[me]["subscriber_groups"].append(g_name)
    sg_catalog.sort(key=lambda x: x["name"].lower())

    dir_filter = str(direction or "all").strip().lower()

    for c in calls or []:
        caller_raw = str(getattr(c, "caller_number", "") or "").strip()
        callee_raw = str(getattr(c, "callee_number", "") or "").strip()
        agent_raw = str(getattr(c, "agent_name", "") or "").strip()

        caller_ext = _resolve_ext_from_text(caller_raw, ext_set, name_to_ext)
        orig_callee_ext = _resolve_ext_from_text(callee_raw, ext_set, name_to_ext)
        pickup_ext = _extract_pickup_ext(c, ext_set, name_to_ext)
        q_ans_ext = _extract_queue_answered_ext(c, ext_set, name_to_ext)

        callee_ext = pickup_ext or q_ans_ext or orig_callee_ext
        _callee_is_ext_phone = bool(caller_ext and len(re.sub(r"\D", "", callee_raw)) >= 7)
        if not callee_ext and agent_raw and not _callee_is_ext_phone:
            _cand_ag_ext = _resolve_ext_from_text(agent_raw, ext_set, name_to_ext)
            if _cand_ag_ext and _cand_ag_ext != caller_ext:
                callee_ext = _cand_ag_ext

        if not caller_ext and not callee_ext:
            continue

        answered = _is_call_answered(c) or bool(pickup_ext)
        talk_sec = _call_talk_sec(c) if answered else 0
        st_dt = getattr(c, "start_time", None)
        st_str = _to_tr_iso(st_dt)
        status_str = str(getattr(c, "status", "") or ("completed" if answered else "no_answer"))

        def _append_recent(bkt: Dict[str, Any], dir_label: str, peer_num: str):
            if len(bkt["recent_calls"]) < 500:
                pk = _phone_key(peer_num)
                peer_name = contact_lookup.get(pk) or (buckets[peer_num]["name"] if peer_num in buckets else "")
                bkt["recent_calls"].append({
                    "id": str(getattr(c, "id", "") or ""),
                    "start_time": st_str,
                    "direction": dir_label,
                    "peer_number": peer_num,
                    "peer_name": peer_name,
                    "answered": answered,
                    "status": status_str,
                    "talk_duration": talk_sec,
                })

        def _touch_last(bkt: Dict[str, Any]):
            if st_dt and (bkt["last_call_dt"] is None or st_dt > bkt["last_call_dt"]):
                bkt["last_call_dt"] = st_dt
                bkt["last_call_at"] = st_str

        is_internal_call = bool(caller_ext and callee_ext)

        if is_internal_call:
            if dir_filter == "external":
                continue
            # Count for caller
            if caller_ext in buckets:
                b = buckets[caller_ext]
                b["internal_total"] += 1
                b["total_calls"] += 1
                if answered:
                    b["internal_answered"] += 1
                    b["answered_calls"] += 1
                    b["total_talk_sec"] += talk_sec
                else:
                    b["internal_missed"] += 1
                    b["missed_calls"] += 1
                _touch_last(b)
                _append_recent(b, "internal_out", callee_ext)
            # Count for callee (if distinct extension)
            if callee_ext in buckets and callee_ext != caller_ext:
                b = buckets[callee_ext]
                b["internal_total"] += 1
                b["total_calls"] += 1
                if answered:
                    b["internal_answered"] += 1
                    b["answered_calls"] += 1
                    b["total_talk_sec"] += talk_sec
                else:
                    b["internal_missed"] += 1
                    b["missed_calls"] += 1
                _touch_last(b)
                _append_recent(b, "internal_in", caller_ext)
        elif callee_ext and callee_ext in buckets:
            # External inbound to subscriber
            if dir_filter == "internal":
                continue
            b = buckets[callee_ext]
            b["inbound_total"] += 1
            b["total_calls"] += 1
            if answered:
                b["inbound_answered"] += 1
                b["answered_calls"] += 1
                b["total_talk_sec"] += talk_sec
            else:
                b["inbound_missed"] += 1
                b["missed_calls"] += 1
            _touch_last(b)
            _append_recent(b, "inbound", caller_raw)
        elif caller_ext and caller_ext in buckets:
            # External outbound from subscriber
            if dir_filter == "internal":
                continue
            b = buckets[caller_ext]
            b["outbound_total"] += 1
            b["total_calls"] += 1
            if answered:
                b["outbound_answered"] += 1
                b["answered_calls"] += 1
                b["total_talk_sec"] += talk_sec
            else:
                b["outbound_missed"] += 1
                b["missed_calls"] += 1
            _touch_last(b)
            _append_recent(b, "outbound", callee_raw)

    dept_q = str(department or "").strip().lower()
    sg_q = str(subscriber_group or "").strip().lower()
    sg_allowed_exts: Optional[Set[str]] = sg_members_by_key.get(sg_q) if sg_q else None
    search_q = str(search or "").strip().lower()
    selected_exts = {e.strip() for e in str(extensions or "").split(",") if e.strip()}

    all_subscribers_catalog = [
        {"extension": ext, "name": b["name"], "department": b["department"], "subscriber_groups": b["subscriber_groups"]}
        for ext, b in sorted(buckets.items(), key=lambda kv: kv[0])
    ]

    rows: List[Dict[str, Any]] = []
    for ext, b in buckets.items():
        if selected_exts and ext not in selected_exts:
            continue
        if dept_q and b["department"].lower() != dept_q:
            continue
        if sg_q and (sg_allowed_exts is None or ext not in sg_allowed_exts):
            continue
        if search_q and search_q not in ext.lower() and search_q not in b["name"].lower() and search_q not in b["department"].lower():
            continue

        denom = b["inbound_total"] if b["inbound_total"] > 0 else b["total_calls"]
        numer = b["inbound_answered"] if b["inbound_total"] > 0 else b["answered_calls"]
        b["answer_rate_pct"] = round((numer / denom) * 100.0, 1) if denom > 0 else 0.0
        b["avg_talk_sec"] = int(round(b["total_talk_sec"] / b["answered_calls"])) if b["answered_calls"] > 0 else 0
        b["is_passive"] = b["total_calls"] == 0
        b.pop("last_call_dt", None)
        rows.append(b)

    rows.sort(key=lambda r: (-r["total_calls"], r["extension"]))
    passive_rows = [r for r in rows if r["is_passive"]]
    passive_rows.sort(key=lambda r: (1 if r["is_online"] else 0, r["extension"]))

    total_in = sum(r["inbound_total"] for r in rows)
    total_in_ans = sum(r["inbound_answered"] for r in rows)
    total_in_miss = sum(r["inbound_missed"] for r in rows)
    total_out = sum(r["outbound_total"] for r in rows)
    total_out_ans = sum(r["outbound_answered"] for r in rows)
    total_out_miss = sum(r["outbound_missed"] for r in rows)
    total_int = sum(r["internal_total"] for r in rows)
    total_int_ans = sum(r["internal_answered"] for r in rows)
    total_int_miss = sum(r["internal_missed"] for r in rows)
    total_calls = sum(r["total_calls"] for r in rows)
    total_answered = sum(r["answered_calls"] for r in rows)
    total_talk = sum(r["total_talk_sec"] for r in rows)

    return {
        "summary": {
            "total_subscribers": len(rows),
            "active_subscribers": len(rows) - len(passive_rows),
            "passive_subscribers": len(passive_rows),
            "online_subscribers": sum(1 for r in rows if r["is_online"]),
            "offline_subscribers": sum(1 for r in rows if not r["is_online"]),
            "total_calls": total_calls,
            "inbound_total": total_in,
            "inbound_answered": total_in_ans,
            "inbound_missed": total_in_miss,
            "outbound_total": total_out,
            "outbound_answered": total_out_ans,
            "outbound_missed": total_out_miss,
            "internal_total": total_int,
            "internal_answered": total_int_ans,
            "internal_missed": total_int_miss,
            "total_talk_sec": total_talk,
            "avg_talk_sec": int(round(total_talk / total_answered)) if total_answered > 0 else 0,
            "overall_answer_rate_pct": round((total_in_ans / total_in) * 100.0, 1) if total_in > 0 else 0.0,
        },
        "departments": sorted(departments_set),
        "subscriber_groups": sg_catalog,
        "all_subscribers": all_subscribers_catalog,
        "subscribers": rows,
        "passive_subscribers": passive_rows,
    }


def build_direct_missed_report(
    calls: List[Any],
    users: List[Dict[str, Any]],
    ring_groups: Optional[List[Dict[str, Any]]] = None,
    queues: Optional[List[Dict[str, Any]]] = None,
    contacts: Optional[List[Dict[str, Any]]] = None,
    start_utc: Optional[datetime.datetime] = None,
    end_utc: Optional[datetime.datetime] = None,
    status_filter: str = "all",
    target_ext: str = "",
    extensions: str = "",
    search: str = "",
) -> Dict[str, Any]:
    """
    Pure-PBX Direct Missed Calls & Automatic Callback Detection report.
    Excludes ACD Queue calls (those belong to Call Center's Kaçan Çağrı Analizi)
    and checks whether each missed external caller was called back or reconnected within 48h.
    """
    ext_to_name: Dict[str, str] = {}
    ext_set: Set[str] = set()
    for u in users or []:
        if not isinstance(u, dict):
            continue
        ext = str(u.get("extension") or "").strip()
        if ext:
            ext_set.add(ext)
            ext_to_name[ext] = str(u.get("name") or u.get("full_name") or f"Dahili {ext}").strip()

    rg_map: Dict[str, str] = {}
    for rg in ring_groups or []:
        if not isinstance(rg, dict):
            continue
        ext = str(rg.get("extension") or "").strip()
        name = str(rg.get("name") or f"Çalma Grubu {ext}").strip()
        if ext:
            rg_map[ext] = name
            ext_set.add(ext)

    queue_exts: Set[str] = set()
    for q in queues or []:
        if not isinstance(q, dict):
            continue
        qext = str(q.get("extension") or "").strip()
        if qext:
            queue_exts.add(qext)

    contact_lookup = _build_contact_lookup(contacts or [])

    # Build chronological index of outbound calls & answered inbound calls by 10-digit phone key
    outbound_by_pk: Dict[str, List[Tuple[datetime.datetime, str, str, bool]]] = {}
    answered_in_by_pk: Dict[str, List[Tuple[datetime.datetime, str, str]]] = {}

    for c in calls or []:
        st_dt = getattr(c, "start_time", None)
        if not st_dt:
            continue
        caller_raw = str(getattr(c, "caller_number", "") or "").strip()
        callee_raw = str(getattr(c, "callee_number", "") or "").strip()
        answered = _is_call_answered(c)

        caller_is_ext = caller_raw in ext_set or _digits_only(caller_raw) in ext_set
        callee_is_ext = callee_raw in ext_set or _digits_only(callee_raw) in ext_set

        if caller_is_ext and not callee_is_ext:
            pk = _phone_key(callee_raw)
            if pk and len(pk) >= 7:
                c_ext = caller_raw if caller_raw in ext_set else _digits_only(caller_raw)
                outbound_by_pk.setdefault(pk, []).append((st_dt, c_ext, ext_to_name.get(c_ext, f"Dahili {c_ext}"), answered))
        elif not caller_is_ext and answered:
            pk = _phone_key(caller_raw)
            if pk and len(pk) >= 7:
                t_ext = callee_raw if callee_raw in ext_set else (_digits_only(callee_raw) if _digits_only(callee_raw) in ext_set else str(getattr(c, "agent_name", "") or callee_raw))
                t_name = ext_to_name.get(t_ext) or rg_map.get(t_ext) or str(getattr(c, "agent_name", "") or t_ext)
                answered_in_by_pk.setdefault(pk, []).append((st_dt, t_ext, t_name))

    for pk in outbound_by_pk:
        outbound_by_pk[pk].sort(key=lambda x: x[0])
    for pk in answered_in_by_pk:
        answered_in_by_pk[pk].sort(key=lambda x: x[0])

    # Identify direct PBX missed calls within [start_utc, end_utc]
    sf = str(status_filter or "all").strip().lower()
    t_filter = str(target_ext or "").strip()
    sq = str(search or "").strip().lower()

    items: List[Dict[str, Any]] = []
    target_stats: Dict[str, Dict[str, Any]] = {}
    delay_samples: List[int] = []
    returned_total = 0
    pending_total = 0
    outbound_cb_total = 0
    reconnected_total = 0

    for c in calls or []:
        st_dt = getattr(c, "start_time", None)
        if not st_dt:
            continue
        if start_utc and st_dt < start_utc:
            continue
        if end_utc and st_dt > end_utc:
            continue

        # Must be unanswered
        if _is_call_answered(c):
            continue

        caller_raw = str(getattr(c, "caller_number", "") or "").strip()
        callee_raw = str(getattr(c, "callee_number", "") or "").strip()
        hangup_src = str(getattr(c, "hangup_source", "") or "").strip().lower()

        # Must be an external caller
        if not _is_external_number(caller_raw, ext_set):
            continue

        # Exclude ACD Queue calls (those belong to Pro Call Center)
        if callee_raw in queue_exts or hangup_src.startswith("queue:"):
            continue

        # Resolve target label (Direct Extension, Ring Group, or DID/Main Line)
        t_code = callee_raw
        target_type = "did"
        if hangup_src.startswith("ring_group:"):
            rg_ext = hangup_src.split(":", 1)[1].split(":")[0].strip()
            if rg_ext:
                t_code = rg_ext
                target_type = "ring_group"
        elif callee_raw in rg_map:
            target_type = "ring_group"
        elif callee_raw in ext_to_name:
            target_type = "extension"

        if target_type == "ring_group":
            t_label = f"{rg_map.get(t_code, 'Çalma Grubu')} ({t_code})"
        elif target_type == "extension":
            t_label = f"{ext_to_name.get(t_code, 'Dahili')} ({t_code})"
        else:
            t_label = f"Hat / DID ({t_code or '-'})"

        pk = _phone_key(caller_raw)
        contact_name = contact_lookup.get(pk, "")

        # Look for callback within 48 hours
        cutoff = st_dt + datetime.timedelta(hours=48)
        cb_type = "none"
        cb_at: Optional[datetime.datetime] = None
        cb_by_ext = ""
        cb_by_name = ""

        # Priority 1: Outbound call back from our PBX
        for ob_dt, ob_ext, ob_name, _ob_ans in outbound_by_pk.get(pk, []):
            if st_dt < ob_dt <= cutoff:
                cb_type = "outbound_callback"
                cb_at = ob_dt
                cb_by_ext = ob_ext
                cb_by_name = ob_name
                break

        # Priority 2: Caller called again and connected
        if cb_type == "none":
            for in_dt, in_ext, in_name in answered_in_by_pk.get(pk, []):
                if st_dt < in_dt <= cutoff:
                    cb_type = "inbound_reconnected"
                    cb_at = in_dt
                    cb_by_ext = in_ext
                    cb_by_name = in_name
                    break

        is_returned = cb_type != "none"
        cb_delay = int(max(0, (cb_at - st_dt).total_seconds())) if cb_at else None

        # Aggregate target stats BEFORE status_filter so dropdown & target cards remain complete
        if t_code not in target_stats:
            target_stats[t_code] = {
                "target": t_code,
                "target_type": target_type,
                "label": t_label,
                "total_missed": 0,
                "returned": 0,
                "pending": 0,
            }
        target_stats[t_code]["total_missed"] += 1
        if is_returned:
            target_stats[t_code]["returned"] += 1
        else:
            target_stats[t_code]["pending"] += 1

        selected_exts = {e.strip() for e in str(extensions or "").split(",") if e.strip()}
        if t_filter and t_code != t_filter:
            continue
        if selected_exts and t_code not in selected_exts and (not cb_by_ext or cb_by_ext not in selected_exts):
            continue
        if sq and sq not in caller_raw.lower() and sq not in contact_name.lower() and sq not in t_label.lower() and sq not in cb_by_name.lower():
            continue

        if is_returned:
            returned_total += 1
            if cb_type == "outbound_callback":
                outbound_cb_total += 1
            else:
                reconnected_total += 1
            if cb_delay is not None:
                delay_samples.append(cb_delay)
        else:
            pending_total += 1

        if sf == "pending" and is_returned:
            continue
        if sf == "returned" and not is_returned:
            continue

        items.append({
            "id": str(getattr(c, "id", "") or ""),
            "start_time": _to_tr_iso(st_dt),
            "caller_number": caller_raw,
            "contact_name": contact_name,
            "target_code": t_code,
            "target_type": target_type,
            "target_label": t_label,
            "ring_duration_sec": _call_ring_sec(c),
            "status": str(getattr(c, "status", "") or "no_answer"),
            "callback_status": "returned" if is_returned else "pending",
            "callback_type": cb_type,
            "callback_at": _to_tr_iso(cb_at),
            "callback_by_ext": cb_by_ext,
            "callback_by_name": cb_by_name,
            "callback_delay_sec": cb_delay,
        })

    items.sort(key=lambda x: x["start_time"] or "", reverse=True)
    by_target = sorted(target_stats.values(), key=lambda x: (-x["pending"], -x["total_missed"], x["target"]))

    total_missed = returned_total + pending_total
    return {
        "summary": {
            "total_missed": total_missed,
            "returned_count": returned_total,
            "pending_count": pending_total,
            "outbound_callback_count": outbound_cb_total,
            "inbound_reconnected_count": reconnected_total,
            "return_rate_pct": round((returned_total / total_missed) * 100.0, 1) if total_missed > 0 else 0.0,
            "avg_callback_delay_sec": int(round(sum(delay_samples) / len(delay_samples))) if delay_samples else 0,
        },
        "by_target": by_target,
        "items": items[:1000],
    }


def build_group_summary_report(
    calls: List[Any],
    users: List[Dict[str, Any]],
    departments_cfg: Optional[List[Dict[str, Any]]] = None,
    subscriber_groups_cfg: Optional[List[Dict[str, Any]]] = None,
    locations_cfg: Optional[List[Dict[str, Any]]] = None,
    pickup_groups_cfg: Optional[List[Dict[str, Any]]] = None,
    registered_endpoints: Optional[Dict[str, Any]] = None,
    contacts: Optional[List[Dict[str, Any]]] = None,
    direction: str = "all",
    search: str = "",
    group_ids: str = "",
) -> Dict[str, Any]:
    """
    Unified Department, Subscriber Group, Location & Call Pickup (*8) Summary Report.

    Pickup-aware attribution guarantee:
    - When a call targets ext A (e.g. Support 1000) and is picked up by ext B (e.g. Support 1001),
      the call is recorded as ANSWERED (never missed!) on B's department/group with pickup_count += 1,
      and the caller's department/group (e.g. Sales) also sees it as an ANSWERED internal call.
    - Intra-group internal calls (caller & effective callee in the same group) are counted ONCE at
      group level to avoid double-counting, while individual member rows reflect each member's activity.
    - Passive (0-call) configured departments, subscriber groups, and locations are always included.
    """
    reg_map = registered_endpoints if isinstance(registered_endpoints, dict) else {}
    contact_lookup = _build_contact_lookup(contacts or [])

    dept_name_by_id: Dict[str, str] = {}
    for d in departments_cfg or []:
        if isinstance(d, dict) and d.get("id") is not None and str(d.get("name") or "").strip():
            dept_name_by_id[str(d.get("id")).strip()] = str(d.get("name")).strip()

    loc_name_by_id: Dict[str, str] = {}
    for lc in locations_cfg or []:
        if isinstance(lc, dict) and lc.get("id") is not None and str(lc.get("name") or "").strip():
            loc_name_by_id[str(lc.get("id")).strip()] = str(lc.get("name")).strip()

    ext_set: Set[str] = set()
    ext_by_uid: Dict[str, str] = {}
    name_to_ext: Dict[str, str] = {}
    user_meta: Dict[str, Dict[str, Any]] = {}

    for u in users or []:
        if not isinstance(u, dict):
            continue
        ext = str(u.get("extension") or "").strip()
        if not ext:
            continue
        ext_low = ext.lower()
        uname_low = str(u.get("username") or "").strip().lower()
        if ext_low in ("admin", "superadmin", "root", "system") or (uname_low == "admin" and not any(ch.isdigit() for ch in ext)):
            continue
        if not any(ch.isdigit() for ch in ext):
            continue

        uid_s = str(u.get("id") or "").strip()
        name = str(u.get("name") or u.get("full_name") or f"Dahili {ext}").strip()
        dept_id = str(u.get("department_id") or "").strip()
        dept_name = (
            str(u.get("department_name") or "").strip()
            or dept_name_by_id.get(dept_id, "")
            or str(u.get("department") or "").strip()
            or "Atanmamış / Genel"
        )
        loc_id = str(u.get("location_id") or "").strip()
        loc_name = (
            str(u.get("location_name") or "").strip()
            or loc_name_by_id.get(loc_id, "")
            or str(u.get("location") or "").strip()
            or "Merkez / Atanmamış"
        )

        p_grp = "-"
        for pg in pickup_groups_cfg or []:
            if isinstance(pg, dict):
                mems = [str(m).strip() for m in (pg.get("members") or pg.get("extensions") or [])]
                if ext in mems or (uid_s and uid_s in mems):
                    p_grp = str(pg.get("name") or f"Grup #{pg.get('id')}").strip()
                    break

        reg_info = reg_map.get(ext) or reg_map.get(f"PJSIP/{ext}") or reg_map.get(f"SIP/{ext}") or reg_map.get(f"SCCP/{ext}")
        is_online = False
        if isinstance(reg_info, dict):
            st = str(reg_info.get("status") or "").lower()
            is_online = bool(reg_info.get("online") or reg_info.get("registered") or st in ("registered", "reachable", "online", "available", "ok", "created", "updated"))
        elif isinstance(reg_info, str) and reg_info.strip():
            is_online = True
        elif bool(reg_info):
            is_online = True

        ext_set.add(ext)
        if uid_s:
            ext_by_uid[uid_s] = ext
        if name:
            name_to_ext[name.lower()] = ext

        user_meta[ext] = {
            "extension": ext,
            "user_id": uid_s,
            "name": name,
            "department": dept_name,
            "location": loc_name,
            "pickup_group": p_grp,
            "is_online": is_online,
            "subscriber_groups": [],
        }

    def _new_member_bucket(ext_k: str) -> Dict[str, Any]:
        um = user_meta.get(ext_k, {})
        return {
            "extension": ext_k,
            "name": um.get("name") or f"Dahili {ext_k}",
            "is_online": bool(um.get("is_online", False)),
            "inbound_total": 0,
            "inbound_answered": 0,
            "inbound_missed": 0,
            "outbound_total": 0,
            "outbound_answered": 0,
            "outbound_missed": 0,
            "internal_total": 0,
            "internal_answered": 0,
            "internal_missed": 0,
            "pickup_count": 0,
            "total_calls": 0,
            "answered_calls": 0,
            "missed_calls": 0,
            "answer_rate_pct": 0.0,
            "total_talk_sec": 0,
            "avg_talk_sec": 0,
        }

    def _new_group_bucket(gid: str, gname: str, gtype: str, member_exts: Set[str]) -> Dict[str, Any]:
        members_dict = {e: _new_member_bucket(e) for e in sorted(member_exts)}
        return {
            "id": gid,
            "name": gname,
            "group_type": gtype,
            "member_exts": set(member_exts),
            "members_map": members_dict,
            "inbound_total": 0,
            "inbound_answered": 0,
            "inbound_missed": 0,
            "outbound_total": 0,
            "outbound_answered": 0,
            "outbound_missed": 0,
            "internal_total": 0,
            "internal_answered": 0,
            "internal_missed": 0,
            "pickup_count": 0,
            "total_calls": 0,
            "answered_calls": 0,
            "missed_calls": 0,
            "total_talk_sec": 0,
            "ring_sec_sum": 0,
            "ring_sec_count": 0,
            "recent_calls": [],
        }

    # 1. Pre-seed ALL configured Departments, Subscriber Groups, and Locations (so 0-call groups appear!)
    dept_buckets: Dict[str, Dict[str, Any]] = {}
    for d in departments_cfg or []:
        if isinstance(d, dict) and str(d.get("name") or "").strip():
            dn = str(d.get("name")).strip()
            did = f"dept:{d.get('id') if d.get('id') is not None else dn}"
            dept_buckets.setdefault(dn, _new_group_bucket(did, dn, "department", set()))

    for ext_k, um in user_meta.items():
        dn = um["department"]
        if dn not in dept_buckets:
            dept_buckets[dn] = _new_group_bucket(f"dept:{dn}", dn, "department", set())
        dept_buckets[dn]["member_exts"].add(ext_k)
        dept_buckets[dn]["members_map"].setdefault(ext_k, _new_member_bucket(ext_k))

    loc_buckets: Dict[str, Dict[str, Any]] = {}
    for lc in locations_cfg or []:
        if isinstance(lc, dict) and str(lc.get("name") or "").strip():
            ln = str(lc.get("name")).strip()
            lid = f"loc:{lc.get('id') if lc.get('id') is not None else ln}"
            loc_buckets.setdefault(ln, _new_group_bucket(lid, ln, "location", set()))

    for ext_k, um in user_meta.items():
        ln = um["location"]
        if ln not in loc_buckets:
            loc_buckets[ln] = _new_group_bucket(f"loc:{ln}", ln, "location", set())
        loc_buckets[ln]["member_exts"].add(ext_k)
        loc_buckets[ln]["members_map"].setdefault(ext_k, _new_member_bucket(ext_k))

    sg_buckets: Dict[str, Dict[str, Any]] = {}
    ext_to_sgs: Dict[str, List[str]] = {}
    for g in subscriber_groups_cfg or []:
        if not isinstance(g, dict):
            continue
        gname = str(g.get("name") or "").strip()
        if not gname:
            continue
        gid = f"sg:{g.get('id') if g.get('id') is not None else gname}"
        m_exts = _resolve_subscriber_group_member_exts(g, ext_by_uid, ext_set)
        sg_buckets[gid] = _new_group_bucket(gid, gname, "subscriber_group", m_exts)
        for me in m_exts:
            ext_to_sgs.setdefault(me, []).append(gid)
            if me in user_meta and gname not in user_meta[me]["subscriber_groups"]:
                user_meta[me]["subscriber_groups"].append(gname)

    def _bump_member(m_bkt: Dict[str, Any], cat: str, answered: bool, talk_s: int, is_pickup: bool = False):
        m_bkt[f"{cat}_total"] += 1
        m_bkt["total_calls"] += 1
        if answered:
            m_bkt[f"{cat}_answered"] += 1
            m_bkt["answered_calls"] += 1
            m_bkt["total_talk_sec"] += talk_s
        else:
            m_bkt[f"{cat}_missed"] += 1
            m_bkt["missed_calls"] += 1
        if is_pickup:
            m_bkt["pickup_count"] += 1

    def _bump_group(
        g_bkt: Dict[str, Any],
        cat: str,
        answered: bool,
        talk_s: int,
        ring_s: int,
        call_rec: Dict[str, Any],
        is_pickup: bool = False,
    ):
        g_bkt[f"{cat}_total"] += 1
        g_bkt["total_calls"] += 1
        if answered:
            g_bkt[f"{cat}_answered"] += 1
            g_bkt["answered_calls"] += 1
            g_bkt["total_talk_sec"] += talk_s
        else:
            g_bkt[f"{cat}_missed"] += 1
            g_bkt["missed_calls"] += 1
        if is_pickup:
            g_bkt["pickup_count"] += 1
        if ring_s > 0:
            g_bkt["ring_sec_sum"] += ring_s
            g_bkt["ring_sec_count"] += 1
        if len(g_bkt["recent_calls"]) < 500:
            g_bkt["recent_calls"].append(call_rec)

    def _resolve_peer_label(num_raw: str) -> str:
        s = str(num_raw or "").strip()
        if s in user_meta:
            return user_meta[s]["name"]
        pk = _phone_key(s)
        return contact_lookup.get(pk, "") if pk else ""

    picker_stats: Dict[str, Dict[str, Any]] = {}
    pickup_items: List[Dict[str, Any]] = []
    dir_filter = str(direction or "all").strip().lower()

    # Unique call trackers for accurate top KPIs (avoids double-counting multi-group members)
    unique_call_seen: Dict[str, Dict[str, Any]] = {}

    for c in calls or []:
        cid = str(getattr(c, "id", "") or "")
        caller_raw = str(getattr(c, "caller_number", "") or "").strip()
        callee_raw = str(getattr(c, "callee_number", "") or "").strip()
        agent_raw = str(getattr(c, "agent_name", "") or "").strip()

        caller_ext = _resolve_ext_from_text(caller_raw, ext_set, name_to_ext)
        orig_callee_ext = _resolve_ext_from_text(callee_raw, ext_set, name_to_ext)
        pickup_ext = _extract_pickup_ext(c, ext_set, name_to_ext)
        q_ans_ext = _extract_queue_answered_ext(c, ext_set, name_to_ext)

        is_pickup = bool(pickup_ext)
        eff_callee_ext = pickup_ext or q_ans_ext or orig_callee_ext
        _callee_is_ext_phone = bool(caller_ext and len(re.sub(r"\D", "", callee_raw)) >= 7)
        if not eff_callee_ext and agent_raw and not _callee_is_ext_phone:
            _cand_ag_ext = _resolve_ext_from_text(agent_raw, ext_set, name_to_ext)
            if _cand_ag_ext and _cand_ag_ext != caller_ext:
                eff_callee_ext = _cand_ag_ext

        if not caller_ext and not eff_callee_ext:
            continue

        answered = _is_call_answered(c) or is_pickup
        talk_s = _call_talk_sec(c) if answered else 0
        ring_s = _call_ring_sec(c)
        st_dt = getattr(c, "start_time", None)
        st_str = _to_tr_iso(st_dt)
        status_str = str(getattr(c, "status", "") or ("completed" if answered else "no_answer"))

        is_internal = bool(caller_ext and eff_callee_ext)
        if is_internal and dir_filter == "external":
            continue
        if (not is_internal) and dir_filter == "internal":
            continue

        # Record pickup leaderboard / log
        if is_pickup and pickup_ext:
            p_um = user_meta.get(pickup_ext, {"name": f"Dahili {pickup_ext}", "department": "Atanmamış / Genel", "pickup_group": "-"})
            orig_ext_disp = orig_callee_ext or callee_raw
            orig_um = user_meta.get(orig_callee_ext or "", {})
            ps = picker_stats.setdefault(
                pickup_ext,
                {
                    "picker_extension": pickup_ext,
                    "picker_name": p_um["name"],
                    "department": p_um["department"],
                    "pickup_group": p_um.get("pickup_group", "-"),
                    "picked_count": 0,
                    "talk_seconds": 0,
                },
            )
            ps["picked_count"] += 1
            ps["talk_seconds"] += talk_s
            if len(pickup_items) < 500:
                pickup_items.append({
                    "id": cid,
                    "start_time": st_str,
                    "caller_number": caller_raw,
                    "caller_name": _resolve_peer_label(caller_raw),
                    "original_callee": orig_ext_disp,
                    "original_callee_name": orig_um.get("name") or (f"Dahili {orig_ext_disp}" if orig_ext_disp else "-"),
                    "original_department": orig_um.get("department") or "-",
                    "picker_extension": pickup_ext,
                    "picker_name": p_um["name"],
                    "picker_department": p_um["department"],
                    "pickup_group": p_um.get("pickup_group", "-"),
                    "talk_seconds": talk_s,
                    "ring_seconds": ring_s,
                })

        # Track unique call for overall KPIs
        cat_unique = "internal" if is_internal else ("inbound" if eff_callee_ext else "outbound")
        if cid and cid not in unique_call_seen:
            unique_call_seen[cid] = {
                "cat": cat_unique,
                "answered": answered,
                "talk_s": talk_s,
                "is_pickup": is_pickup,
            }

        def _apply_to_group_dimension(
            bucket_store: Dict[str, Dict[str, Any]],
            caller_gkeys: List[str],
            callee_gkeys: List[str],
        ):
            if is_internal:
                # 1. Member-level stats inside their respective groups
                for gk in caller_gkeys:
                    gb = bucket_store.get(gk)
                    if gb and caller_ext in gb["members_map"]:
                        _bump_member(gb["members_map"][caller_ext], "internal", answered, talk_s, is_pickup=False)
                if eff_callee_ext != caller_ext:
                    for gk in callee_gkeys:
                        gb = bucket_store.get(gk)
                        if gb and eff_callee_ext in gb["members_map"]:
                            _bump_member(gb["members_map"][eff_callee_ext], "internal", answered, talk_s, is_pickup=is_pickup)

                # 2. Group-level stats (deduplicate if caller & callee belong to the SAME group!)
                caller_set = set(caller_gkeys)
                callee_set = set(callee_gkeys)
                same_groups = caller_set & callee_set
                caller_only = caller_set - same_groups
                callee_only = callee_set - same_groups

                for gk in same_groups:
                    gb = bucket_store.get(gk)
                    if not gb:
                        continue
                    rec = {
                        "id": cid,
                        "start_time": st_str,
                        "direction": "internal",
                        "member_ext": f"{caller_ext} → {eff_callee_ext}",
                        "member_name": f"{user_meta.get(caller_ext, {}).get('name', caller_ext)} → {user_meta.get(eff_callee_ext, {}).get('name', eff_callee_ext)}",
                        "peer_number": eff_callee_ext,
                        "peer_name": user_meta.get(eff_callee_ext, {}).get("name", ""),
                        "answered": answered,
                        "status": status_str,
                        "talk_duration": talk_s,
                        "ring_duration": ring_s,
                        "is_pickup": is_pickup,
                        "original_callee": orig_callee_ext or "" if is_pickup else "",
                    }
                    _bump_group(gb, "internal", answered, talk_s, ring_s, rec, is_pickup=is_pickup)

                for gk in caller_only:
                    gb = bucket_store.get(gk)
                    if not gb:
                        continue
                    rec = {
                        "id": cid,
                        "start_time": st_str,
                        "direction": "internal_out",
                        "member_ext": caller_ext,
                        "member_name": user_meta.get(caller_ext, {}).get("name", caller_ext),
                        "peer_number": eff_callee_ext,
                        "peer_name": user_meta.get(eff_callee_ext, {}).get("name", ""),
                        "answered": answered,
                        "status": status_str,
                        "talk_duration": talk_s,
                        "ring_duration": ring_s,
                        "is_pickup": is_pickup,
                        "original_callee": orig_callee_ext or "" if is_pickup else "",
                    }
                    _bump_group(gb, "internal", answered, talk_s, ring_s, rec, is_pickup=False)

                for gk in callee_only:
                    gb = bucket_store.get(gk)
                    if not gb:
                        continue
                    rec = {
                        "id": cid,
                        "start_time": st_str,
                        "direction": "internal_in",
                        "member_ext": eff_callee_ext,
                        "member_name": user_meta.get(eff_callee_ext, {}).get("name", eff_callee_ext),
                        "peer_number": caller_ext,
                        "peer_name": user_meta.get(caller_ext, {}).get("name", ""),
                        "answered": answered,
                        "status": status_str,
                        "talk_duration": talk_s,
                        "ring_duration": ring_s,
                        "is_pickup": is_pickup,
                        "original_callee": orig_callee_ext or "" if is_pickup else "",
                    }
                    _bump_group(gb, "internal", answered, talk_s, ring_s, rec, is_pickup=is_pickup)

            elif eff_callee_ext:
                # External inbound call
                for gk in callee_gkeys:
                    gb = bucket_store.get(gk)
                    if not gb:
                        continue
                    if eff_callee_ext in gb["members_map"]:
                        _bump_member(gb["members_map"][eff_callee_ext], "inbound", answered, talk_s, is_pickup=is_pickup)
                    rec = {
                        "id": cid,
                        "start_time": st_str,
                        "direction": "inbound",
                        "member_ext": eff_callee_ext,
                        "member_name": user_meta.get(eff_callee_ext, {}).get("name", eff_callee_ext),
                        "peer_number": caller_raw,
                        "peer_name": _resolve_peer_label(caller_raw),
                        "answered": answered,
                        "status": status_str,
                        "talk_duration": talk_s,
                        "ring_duration": ring_s,
                        "is_pickup": is_pickup,
                        "original_callee": orig_callee_ext or "" if is_pickup else "",
                    }
                    _bump_group(gb, "inbound", answered, talk_s, ring_s, rec, is_pickup=is_pickup)

            elif caller_ext:
                # External outbound call
                for gk in caller_gkeys:
                    gb = bucket_store.get(gk)
                    if not gb:
                        continue
                    if caller_ext in gb["members_map"]:
                        _bump_member(gb["members_map"][caller_ext], "outbound", answered, talk_s, is_pickup=False)
                    rec = {
                        "id": cid,
                        "start_time": st_str,
                        "direction": "outbound",
                        "member_ext": caller_ext,
                        "member_name": user_meta.get(caller_ext, {}).get("name", caller_ext),
                        "peer_number": callee_raw,
                        "peer_name": _resolve_peer_label(callee_raw),
                        "answered": answered,
                        "status": status_str,
                        "talk_duration": talk_s,
                        "ring_duration": ring_s,
                        "is_pickup": False,
                        "original_callee": "",
                    }
                    _bump_group(gb, "outbound", answered, talk_s, ring_s, rec, is_pickup=False)

        caller_depts = [user_meta[caller_ext]["department"]] if caller_ext and caller_ext in user_meta else []
        callee_depts = [user_meta[eff_callee_ext]["department"]] if eff_callee_ext and eff_callee_ext in user_meta else []
        _apply_to_group_dimension(dept_buckets, caller_depts, callee_depts)

        caller_locs = [user_meta[caller_ext]["location"]] if caller_ext and caller_ext in user_meta else []
        callee_locs = [user_meta[eff_callee_ext]["location"]] if eff_callee_ext and eff_callee_ext in user_meta else []
        _apply_to_group_dimension(loc_buckets, caller_locs, callee_locs)

        caller_sgs = ext_to_sgs.get(caller_ext, []) if caller_ext else []
        callee_sgs = ext_to_sgs.get(eff_callee_ext, []) if eff_callee_ext else []
        _apply_to_group_dimension(sg_buckets, caller_sgs, callee_sgs)

    selected_gids = {g.strip() for g in str(group_ids or "").split(",") if g.strip()}
    search_q = str(search or "").strip().lower()

    def _finalize_dimension(bucket_store: Dict[str, Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        catalog = [
            {"id": gb["id"], "name": gb["name"], "member_count": len(gb["member_exts"])}
            for gb in sorted(bucket_store.values(), key=lambda x: x["name"].lower())
        ]
        out_rows: List[Dict[str, Any]] = []
        for gb in bucket_store.values():
            if selected_gids and gb["id"] not in selected_gids and gb["name"] not in selected_gids:
                continue
            if search_q:
                member_hit = any(
                    search_q in m["extension"].lower() or search_q in m["name"].lower()
                    for m in gb["members_map"].values()
                )
                if search_q not in gb["name"].lower() and not member_hit:
                    continue

            members_list = []
            for m in gb["members_map"].values():
                m_denom = m["inbound_total"] if m["inbound_total"] > 0 else m["total_calls"]
                m_numer = m["inbound_answered"] if m["inbound_total"] > 0 else m["answered_calls"]
                m["answer_rate_pct"] = round((m_numer / m_denom) * 100.0, 1) if m_denom > 0 else 0.0
                m["avg_talk_sec"] = int(round(m["total_talk_sec"] / m["answered_calls"])) if m["answered_calls"] > 0 else 0
                members_list.append(m)
            members_list.sort(key=lambda x: (-x["total_calls"], x["extension"]))

            active_m = sum(1 for m in members_list if m["total_calls"] > 0)
            online_m = sum(1 for m in members_list if m["is_online"])
            denom = gb["inbound_total"] if gb["inbound_total"] > 0 else gb["total_calls"]
            numer = gb["inbound_answered"] if gb["inbound_total"] > 0 else gb["answered_calls"]
            ans_pct = round((numer / denom) * 100.0, 1) if denom > 0 else 0.0
            avg_talk = int(round(gb["total_talk_sec"] / gb["answered_calls"])) if gb["answered_calls"] > 0 else 0
            avg_ring = int(round(gb["ring_sec_sum"] / gb["ring_sec_count"])) if gb["ring_sec_count"] > 0 else 0

            out_rows.append({
                "id": gb["id"],
                "name": gb["name"],
                "group_type": gb["group_type"],
                "member_count": len(members_list),
                "active_member_count": active_m,
                "passive_member_count": len(members_list) - active_m,
                "online_member_count": online_m,
                "inbound_total": gb["inbound_total"],
                "inbound_answered": gb["inbound_answered"],
                "inbound_missed": gb["inbound_missed"],
                "outbound_total": gb["outbound_total"],
                "outbound_answered": gb["outbound_answered"],
                "outbound_missed": gb["outbound_missed"],
                "internal_total": gb["internal_total"],
                "internal_answered": gb["internal_answered"],
                "internal_missed": gb["internal_missed"],
                "pickup_count": gb["pickup_count"],
                "total_calls": gb["total_calls"],
                "answered_calls": gb["answered_calls"],
                "missed_calls": gb["missed_calls"],
                "answer_rate_pct": ans_pct,
                "total_talk_sec": gb["total_talk_sec"],
                "avg_talk_sec": avg_talk,
                "avg_ring_sec": avg_ring,
                "is_passive": gb["total_calls"] == 0,
                "members": members_list,
                "recent_calls": gb["recent_calls"],
            })

        out_rows.sort(key=lambda r: (-r["total_calls"], r["name"].lower()))
        return out_rows, catalog

    dept_rows, dept_catalog = _finalize_dimension(dept_buckets)
    sg_rows, sg_catalog = _finalize_dimension(sg_buckets)
    loc_rows, loc_catalog = _finalize_dimension(loc_buckets)

    u_vals = list(unique_call_seen.values())
    u_in = [x for x in u_vals if x["cat"] == "inbound"]
    u_out = [x for x in u_vals if x["cat"] == "outbound"]
    u_int = [x for x in u_vals if x["cat"] == "internal"]
    u_ans_total = sum(1 for x in u_vals if x["answered"])
    u_talk_total = sum(x["talk_s"] for x in u_vals if x["answered"])
    u_in_ans = sum(1 for x in u_in if x["answered"])

    return {
        "summary": {
            "departments_total": len(dept_rows),
            "departments_active": sum(1 for r in dept_rows if not r["is_passive"]),
            "subscriber_groups_total": len(sg_rows),
            "subscriber_groups_active": sum(1 for r in sg_rows if not r["is_passive"]),
            "locations_total": len(loc_rows),
            "locations_active": sum(1 for r in loc_rows if not r["is_passive"]),
            "pickup_groups_count": len(pickup_groups_cfg or []),
            "total_picked_calls": len(pickup_items),
            "active_pickers_count": len(picker_stats),
            "unique_total_calls": len(u_vals),
            "unique_answered_calls": u_ans_total,
            "unique_missed_calls": len(u_vals) - u_ans_total,
            "unique_inbound_total": len(u_in),
            "unique_inbound_answered": u_in_ans,
            "unique_inbound_missed": len(u_in) - u_in_ans,
            "unique_outbound_total": len(u_out),
            "unique_outbound_answered": sum(1 for x in u_out if x["answered"]),
            "unique_outbound_missed": sum(1 for x in u_out if not x["answered"]),
            "unique_internal_total": len(u_int),
            "unique_internal_answered": sum(1 for x in u_int if x["answered"]),
            "unique_internal_missed": sum(1 for x in u_int if not x["answered"]),
            "unique_talk_sec": u_talk_total,
            "avg_talk_sec": int(round(u_talk_total / u_ans_total)) if u_ans_total > 0 else 0,
            "overall_answer_rate_pct": round((u_in_ans / len(u_in)) * 100.0, 1) if u_in else (round((u_ans_total / len(u_vals)) * 100.0, 1) if u_vals else 0.0),
        },
        "catalogs": {
            "departments": dept_catalog,
            "subscriber_groups": sg_catalog,
            "locations": loc_catalog,
        },
        "departments": dept_rows,
        "subscriber_groups": sg_rows,
        "locations": loc_rows,
        "by_picker": sorted(picker_stats.values(), key=lambda x: (-x["picked_count"], x["picker_extension"])),
        "pickup_items": pickup_items,
    }
