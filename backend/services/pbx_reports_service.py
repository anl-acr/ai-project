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


def build_subscriber_summary_report(
    calls: List[Any],
    users: List[Dict[str, Any]],
    registered_endpoints: Optional[Dict[str, Any]] = None,
    all_time_last_call_by_ext: Optional[Dict[str, datetime.datetime]] = None,
    department: str = "",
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

    dir_filter = str(direction or "all").strip().lower()

    for c in calls or []:
        caller_raw = str(getattr(c, "caller_number", "") or "").strip()
        callee_raw = str(getattr(c, "callee_number", "") or "").strip()
        agent_raw = str(getattr(c, "agent_name", "") or "").strip()

        caller_ext = _resolve_ext_from_text(caller_raw, ext_set, name_to_ext)
        callee_ext = _resolve_ext_from_text(callee_raw, ext_set, name_to_ext)
        if not callee_ext and agent_raw:
            callee_ext = _resolve_ext_from_text(agent_raw, ext_set, name_to_ext)

        if not caller_ext and not callee_ext:
            continue

        answered = _is_call_answered(c)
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
    search_q = str(search or "").strip().lower()
    selected_exts = {e.strip() for e in str(extensions or "").split(",") if e.strip()}

    all_subscribers_catalog = [
        {"extension": ext, "name": b["name"], "department": b["department"]}
        for ext, b in sorted(buckets.items(), key=lambda kv: kv[0])
    ]

    rows: List[Dict[str, Any]] = []
    for ext, b in buckets.items():
        if selected_exts and ext not in selected_exts:
            continue
        if dept_q and b["department"].lower() != dept_q:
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
