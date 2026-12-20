"""
Ring Group (Çalma Grubu) Core Engine & Reporting Service.

Supports lightweight enterprise PBX Ring Groups without requiring Call Center (ACD Queue)
features or agent login/break sessions:
  - Strategies:
      * ringall    : Hepsi Birlikte (Ring All)
      * roundrobin : Dairesel (Round Robin — each incoming call starts from the next ordered member;
                     if busy or rejected/no-answer, immediately advances to the next member in order)
      * hunt       : Sıralı (Hunt — always starts from member #1, moves sequentially on busy/reject/no-answer)
      * memoryhunt : Hafızalı Sıralı (Memory Hunt — starts from last position and cascades sequentially)
      * random     : Rastgele (Random order)
  - Full parity with Queue UI tabs requested by enterprise PBX customers:
      * Genel (name, extension, strategy, ring_time, skip_busy, show_group_name)
      * Anons & Bekleme (join_announcement, hold_music_class ['ring' or MOH], periodic_announcement)
      * Maksimum Bekleme Süresi (max_wait_time + failover destination & post-announcement action)
      * Üyeler & Yöneticiler (ordered members + supervisors)
"""

from __future__ import annotations

import datetime
import random
import re
from typing import Any, Dict, List, Optional, Tuple


VALID_RING_GROUP_STRATEGIES = {"ringall", "roundrobin", "hunt", "memoryhunt", "random"}

STRATEGY_LABELS_TR = {
    "ringall": "Hepsi Birlikte (Ring All)",
    "roundrobin": "Dairesel (Round Robin)",
    "hunt": "Sıralı (Hunt)",
    "memoryhunt": "Kaldığı Yerden Sıralı (Memory Hunt)",
    "random": "Rastgele (Random)",
}

# In-memory rotation pointers keyed by "<tenant_id>:<rg_ext>"
_ROUND_ROBIN_POINTERS: Dict[str, int] = {}


def _resolve_subscriber_group_extensions(
    grp_obj: Optional[dict],
    users_list: Optional[List[dict]] = None,
) -> List[str]:
    """Resolves ordered numeric extensions belonging to a subscriber group."""
    if not isinstance(grp_obj, dict):
        return []
    users = [u for u in (users_list or []) if isinstance(u, dict)]
    by_id = {str(u.get("id") or "").strip(): u for u in users if u.get("id") is not None}
    by_ext = {str(u.get("extension") or "").strip(): u for u in users if u.get("extension")}
    raw_items = grp_obj.get("extensions") or grp_obj.get("members") or []
    if not isinstance(raw_items, list):
        return []
    resolved: List[str] = []
    for tok in raw_items:
        s = str(tok or "").strip()
        if not s:
            continue
        u_obj = by_ext.get(s) or by_id.get(s)
        ext_val = str(u_obj.get("extension") or "").strip() if u_obj else s
        ext_clean = re.sub(r"[^0-9]", "", ext_val)
        if ext_clean and ext_clean not in resolved:
            resolved.append(ext_clean)
    return resolved


def normalize_ring_group_members(
    raw_members: Any,
    users_list: Optional[List[dict]] = None,
    subscriber_groups_list: Optional[List[dict]] = None,
) -> List[Dict[str, Any]]:
    """
    Normalizes members list into ordered objects:
      [{"user_id": ..., "extension": "1001", "full_name": "...", "order": 1}, ...]
    Also preserves linked Subscriber Group items (`user_id: "group_<id>"`, `is_subscriber_group: True`).
    Accepts either list of dicts (`queueMembers`/`members`) or list of extension/user_id strings.
    """
    if not isinstance(raw_members, list):
        return []
    users = [u for u in (users_list or []) if isinstance(u, dict)]
    by_id = {str(u.get("id") or "").strip(): u for u in users if u.get("id") is not None}
    by_ext = {str(u.get("extension") or "").strip(): u for u in users if u.get("extension")}
    sub_groups = [g for g in (subscriber_groups_list or []) if isinstance(g, dict)]
    grp_by_id = {str(g.get("id") or "").strip(): g for g in sub_groups if g.get("id") is not None}

    out: List[Dict[str, Any]] = []
    seen_exts = set()
    seen_groups = set()
    for idx, item in enumerate(raw_members):
        uid = ""
        ext = ""
        fname = ""
        is_sub_grp = False
        grp_id_raw = ""
        priority = idx + 1
        if isinstance(item, dict):
            uid = str(item.get("user_id") or item.get("id") or "").strip()
            ext = str(item.get("extension") or "").strip()
            fname = str(item.get("full_name") or item.get("name") or "").strip()
            is_sub_grp = bool(item.get("is_subscriber_group")) or uid.startswith("group_") or ext.startswith("group_")
            if is_sub_grp:
                grp_id_raw = str(
                    item.get("group_id")
                    or (uid[len("group_"):] if uid.startswith("group_") else "")
                    or (ext[len("group_"):] if ext.startswith("group_") else "")
                ).strip()
            try:
                priority = int(item.get("order") or item.get("priority") or (idx + 1))
            except Exception:
                priority = idx + 1
        else:
            tok = str(item or "").strip()
            if not tok:
                continue
            if tok.startswith("group_"):
                is_sub_grp = True
                grp_id_raw = tok[len("group_"):].strip()
                uid = tok
                ext = tok
            elif tok in by_ext:
                ext = tok
            elif tok in by_id:
                uid = tok
            elif tok.isdigit():
                ext = tok
            else:
                uid = tok

        if is_sub_grp and grp_id_raw:
            grp_key = f"group_{grp_id_raw}"
            if grp_key in seen_groups:
                continue
            seen_groups.add(grp_key)
            grp_obj = grp_by_id.get(grp_id_raw)
            grp_name = (
                str(grp_obj.get("name") or "").strip()
                if grp_obj
                else (fname or f"Abone Grubu #{grp_id_raw}")
            )
            out.append({
                "user_id": grp_key,
                "group_id": grp_obj.get("id") if grp_obj else (int(grp_id_raw) if grp_id_raw.isdigit() else grp_id_raw),
                "extension": grp_key,
                "full_name": grp_name,
                "is_subscriber_group": True,
                "order": priority,
                "priority": priority,
            })
            continue

        u_obj = by_ext.get(ext) or by_id.get(uid)
        if u_obj:
            if not ext:
                ext = str(u_obj.get("extension") or "").strip()
            if not uid:
                uid = str(u_obj.get("id") or "").strip()
            if not fname:
                fname = str(u_obj.get("full_name") or u_obj.get("username") or ext).strip()

        ext_clean = re.sub(r"[^0-9]", "", ext)
        if not ext_clean or ext_clean in seen_exts:
            continue
        seen_exts.add(ext_clean)
        out.append({
            "user_id": uid or ext_clean,
            "extension": ext_clean,
            "full_name": fname or f"Dahili {ext_clean}",
            "order": priority,
            "priority": priority,
        })
    return out


def normalize_ring_group_dict(
    raw: dict,
    users_list: Optional[List[dict]] = None,
    subscriber_groups_list: Optional[List[dict]] = None,
) -> Dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    strat = str(raw.get("strategy") or "ringall").strip().lower()
    if strat not in VALID_RING_GROUP_STRATEGIES:
        strat = "ringall"
    try:
        r_time = max(5, min(120, int(raw.get("ring_time") or raw.get("ring_timeout") or 15)))
    except Exception:
        r_time = 15
    try:
        max_wait = max(10, min(600, int(raw.get("max_wait_time") or 60)))
    except Exception:
        max_wait = 60
    try:
        per_int = max(5, min(600, int(raw.get("periodic_announcement_interval") or 30)))
    except Exception:
        per_int = 30

    raw_m = raw.get("members")
    if raw_m is None:
        raw_m = raw.get("ringGroupMembers") or raw.get("queueMembers") or []
    members_norm = normalize_ring_group_members(
        raw_m,
        users_list=users_list,
        subscriber_groups_list=subscriber_groups_list,
    )

    sups_raw = raw.get("supervisors") if isinstance(raw.get("supervisors"), list) else []
    supervisors = [str(s).strip() for s in sups_raw if str(s or "").strip()]

    hold_cls = str(raw.get("hold_music_class") or "ring").strip() or "ring"

    return {
        "id": raw.get("id"),
        "tenant_id": str(raw.get("tenant_id") or "tenant-default").strip(),
        "extension": str(raw.get("extension") or raw.get("number") or "").strip(),
        "name": str(raw.get("name") or "").strip(),
        "description": str(raw.get("description") or "").strip(),
        "strategy": strat,
        "ring_time": r_time,
        "skip_busy": True if raw.get("skip_busy") is None else bool(raw.get("skip_busy")),
        "show_group_name": bool(raw.get("show_group_name", False)),
        "notify_missed_calls": bool(raw.get("notify_missed_calls", False)),
        "join_announcement_enabled": bool(raw.get("join_announcement_enabled", False)),
        "join_announcement": str(raw.get("join_announcement") or "").strip(),
        "periodic_announcement_enabled": bool(raw.get("periodic_announcement_enabled", False)),
        "periodic_announcement": str(raw.get("periodic_announcement") or "").strip(),
        "periodic_announcement_interval": per_int,
        "hold_music_class": hold_cls,
        "max_wait_time_enabled": True if raw.get("max_wait_time_enabled") is None else bool(raw.get("max_wait_time_enabled")),
        "max_wait_time": max_wait,
        "max_wait_destination_type": str(raw.get("max_wait_destination_type") or "").strip(),
        "max_wait_destination_target": str(raw.get("max_wait_destination_target") or "").strip(),
        "max_wait_post_announcement_action": str(raw.get("max_wait_post_announcement_action") or "hangup").strip() or "hangup",
        "max_wait_post_announcement_target": str(raw.get("max_wait_post_announcement_target") or "").strip(),
        "members": members_norm,
        "supervisors": supervisors,
        "is_active": True if raw.get("is_active") is None else bool(raw.get("is_active")),
    }


def compute_ordered_member_sequence(
    rg: Dict[str, Any],
    advance_pointer: bool = True,
    subscriber_groups_list: Optional[List[dict]] = None,
    users_list: Optional[List[dict]] = None,
) -> List[str]:
    """
    Computes the ordered extension sequence for an incoming call to a Ring Group:
      - ringall    : returns all extensions in configured order (dialed simultaneously)
      - hunt       : returns configured order starting at index 0
      - roundrobin : rotates starting index by +1 on EVERY incoming call so calls distribute evenly
                     in configured order; if #1 is busy or rejects, Asterisk steps to #2, #3, ...
      - memoryhunt : starts from saved pointer and advances by +1 on each call
      - random     : shuffled copy of configured extensions
    """
    members = rg.get("members") or []
    sub_groups = [g for g in (subscriber_groups_list or []) if isinstance(g, dict)]
    grp_by_id = {str(g.get("id") or "").strip(): g for g in sub_groups if g.get("id") is not None}

    exts: List[str] = []
    # First add explicit numeric members in configured order, and expand any linked subscriber groups
    deferred_group_ids: List[str] = []
    for m in members:
        if isinstance(m, dict):
            uid = str(m.get("user_id") or m.get("id") or "").strip()
            e = str(m.get("extension") or "").strip()
            is_grp = bool(m.get("is_subscriber_group")) or uid.startswith("group_") or e.startswith("group_")
            if is_grp:
                gid = str(
                    m.get("group_id")
                    or (uid[len("group_"):] if uid.startswith("group_") else "")
                    or (e[len("group_"):] if e.startswith("group_") else "")
                ).strip()
                if gid and gid not in deferred_group_ids:
                    deferred_group_ids.append(gid)
                continue
        else:
            e = str(m or "").strip()
            if e.startswith("group_"):
                gid = e[len("group_"):].strip()
                if gid and gid not in deferred_group_ids:
                    deferred_group_ids.append(gid)
                continue
        if e and e.isdigit() and e not in exts:
            exts.append(e)

    # Dynamically expand any new members that belong to linked subscriber groups
    for gid in deferred_group_ids:
        grp_obj = grp_by_id.get(gid)
        if grp_obj:
            for g_ext in _resolve_subscriber_group_extensions(grp_obj, users_list=users_list):
                if g_ext not in exts:
                    exts.append(g_ext)

    if not exts:
        return []

    strat = str(rg.get("strategy") or "ringall").strip().lower()
    if strat == "random":
        shuffled = list(exts)
        random.shuffle(shuffled)
        return shuffled

    if strat in ("roundrobin", "memoryhunt"):
        ptr_key = f"{rg.get('tenant_id') or 'tenant-default'}:{rg.get('extension') or rg.get('id')}"
        n = len(exts)
        start_idx = _ROUND_ROBIN_POINTERS.get(ptr_key, 0) % n
        ordered = exts[start_idx:] + exts[:start_idx]
        if advance_pointer:
            _ROUND_ROBIN_POINTERS[ptr_key] = (start_idx + 1) % n
        return ordered

    # ringall or hunt
    return list(exts)


def filter_eligible_ring_group_members(
    ordered_exts: List[str],
    skip_busy: bool,
    users_by_ext: Dict[str, dict],
    live_ext_states: Dict[str, dict],
) -> List[str]:
    """
    Filters member extensions according to user active flag, DND/profile status, and `skip_busy`.
    If an extension is currently busy (`busy` / `ringing` / `inuse`) and `skip_busy=True`,
    it is skipped so the call immediately rings the next ordered member!
    """
    eligible: List[str] = []
    for ext in ordered_exts:
        u = users_by_ext.get(ext)
        if u and u.get("is_active") is False:
            continue
        if u:
            active_prof = str(u.get("active_profile") or "available").strip().lower()
            profs = u.get("profiles") or []
            p_obj = next((p for p in profs if isinstance(p, dict) and str(p.get("id") or "").strip().lower() == active_prof), None)
            if active_prof in ("dnd", "do_not_disturb"):
                continue
            if isinstance(p_obj, dict) and isinstance(p_obj.get("devices"), list) and len(p_obj["devices"]) == 0:
                continue
        if skip_busy:
            st = str((live_ext_states.get(ext) or {}).get("state") or "").strip().lower()
            if st in ("busy", "inuse", "onhold"):
                continue
        eligible.append(ext)
    return eligible


def parse_ring_group_hangup_source(hsrc: str) -> Tuple[str, str, str]:
    """
    Parses Call.hangup_source tagged as:
      - 'ring_group:<rg_ext>'
      - 'ring_group:<rg_ext>:answered:<agent_ext>'
      - 'ring_group:<rg_ext>:abandoned'
      - 'ring_group:<rg_ext>:failover:<dest>'
    Returns (rg_ext, outcome, answered_ext).
    """
    s = str(hsrc or "").strip()
    if not s.startswith("ring_group:"):
        return "", "", ""
    parts = s.split(":")
    rg_ext = parts[1].strip() if len(parts) >= 2 else ""
    outcome = parts[2].strip().lower() if len(parts) >= 3 else ""
    agent_ext = parts[3].strip() if len(parts) >= 4 else ""
    return rg_ext, outcome, agent_ext


def build_ring_group_report_payload(
    calls: List[Any],
    ring_groups: List[dict],
    users_list: List[dict],
    filter_group: str = "",
) -> Dict[str, Any]:
    """
    Aggregates comprehensive Ring Group (Çalma Grubu) analytics from Call records:
      - KPI summary (total, answered, missed, answer_rate_pct, avg_wait_sec, avg_talk_sec, total_talk_sec)
      - Per-group summary table
      - Per-member answering breakdown
      - Hourly call distribution (00..23 TR local time)
      - Detailed call list (most recent first)
    """
    rg_by_ext: Dict[str, dict] = {}
    rg_by_id: Dict[str, dict] = {}
    for rg in (ring_groups or []):
        if not isinstance(rg, dict):
            continue
        r_ext = str(rg.get("extension") or "").strip()
        r_id = str(rg.get("id") or "").strip()
        if r_ext:
            rg_by_ext[r_ext] = rg
        if r_id:
            rg_by_id[r_id] = rg

    user_name_by_ext: Dict[str, str] = {}
    for u in (users_list or []):
        if isinstance(u, dict) and u.get("extension"):
            user_name_by_ext[str(u["extension"]).strip()] = str(u.get("full_name") or u.get("username") or u["extension"]).strip()

    filter_groups = {g.strip() for g in str(filter_group or "").split(",") if g.strip()}

    group_stats: Dict[str, Dict[str, Any]] = {}
    for r_ext, rg in rg_by_ext.items():
        if filter_groups and r_ext not in filter_groups and str(rg.get("id") or "") not in filter_groups:
            continue
        group_stats[r_ext] = {
            "extension": r_ext,
            "name": str(rg.get("name") or f"Çalma Grubu {r_ext}"),
            "strategy": str(rg.get("strategy") or "ringall"),
            "strategy_label": STRATEGY_LABELS_TR.get(str(rg.get("strategy") or "ringall"), str(rg.get("strategy") or "ringall")),
            "member_count": len([
                m for m in (rg.get("members") or [])
                if not (isinstance(m, dict) and (m.get("is_subscriber_group") or str(m.get("user_id") or m.get("extension") or "").startswith("group_")))
            ]),
            "total_calls": 0,
            "answered_calls": 0,
            "missed_calls": 0,
            "answer_rate_pct": 0.0,
            "total_wait_sec": 0,
            "avg_wait_sec": 0.0,
            "total_talk_sec": 0,
            "avg_talk_sec": 0.0,
        }

    member_stats: Dict[str, Dict[str, Any]] = {}
    hourly_buckets = [{"hour": f"{h:02d}:00", "total": 0, "answered": 0, "missed": 0} for h in range(24)]
    detailed_calls: List[Dict[str, Any]] = []

    tot_calls = 0
    tot_answered = 0
    tot_missed = 0
    tot_wait = 0
    tot_talk = 0

    for c in calls:
        hsrc = str(getattr(c, "hangup_source", "") or "").strip()
        callee = str(getattr(c, "callee_number", "") or "").strip()
        rg_ext, outcome, ans_ext = parse_ring_group_hangup_source(hsrc)
        if not rg_ext and callee in rg_by_ext:
            rg_ext = callee
        if not rg_ext:
            continue
        if filter_groups and rg_ext not in filter_groups and str((rg_by_ext.get(rg_ext) or {}).get("id") or "") not in filter_groups:
            continue

        status_s = str(getattr(c, "status", "") or "").strip().lower()
        talk_sec = int(getattr(c, "talk_duration", 0) or 0)
        tot_dur = int(getattr(c, "duration_seconds", 0) or 0)
        start_dt = getattr(c, "start_time", None)
        ans_dt = getattr(c, "answered_at", None)

        if ans_dt and start_dt:
            wait_sec = max(0, int((ans_dt - start_dt).total_seconds()))
        else:
            wait_sec = max(0, tot_dur - talk_sec) if tot_dur >= talk_sec else 0

        is_answered = bool(
            outcome == "answered"
            or (status_s in ("completed", "answered", "transferred") and (talk_sec > 0 or ans_dt is not None))
        )
        if not ans_ext and is_answered:
            # Fallback to agent_extension if stored on Call
            ans_ext = str(getattr(c, "agent_extension", "") or "").strip()

        rg_meta = rg_by_ext.get(rg_ext) or {}
        if rg_ext not in group_stats:
            group_stats[rg_ext] = {
                "extension": rg_ext,
                "name": str(rg_meta.get("name") or f"Çalma Grubu {rg_ext}"),
                "strategy": str(rg_meta.get("strategy") or "ringall"),
                "strategy_label": STRATEGY_LABELS_TR.get(str(rg_meta.get("strategy") or "ringall"), "Çalma Grubu"),
                "member_count": len([
                    m for m in (rg_meta.get("members") or [])
                    if not (isinstance(m, dict) and (m.get("is_subscriber_group") or str(m.get("user_id") or m.get("extension") or "").startswith("group_")))
                ]),
                "total_calls": 0,
                "answered_calls": 0,
                "missed_calls": 0,
                "answer_rate_pct": 0.0,
                "total_wait_sec": 0,
                "avg_wait_sec": 0.0,
                "total_talk_sec": 0,
                "avg_talk_sec": 0.0,
            }

        gs = group_stats[rg_ext]
        gs["total_calls"] += 1
        gs["total_wait_sec"] += wait_sec
        tot_calls += 1
        tot_wait += wait_sec

        if is_answered:
            gs["answered_calls"] += 1
            gs["total_talk_sec"] += talk_sec
            tot_answered += 1
            tot_talk += talk_sec
            if ans_ext:
                ms = member_stats.setdefault(
                    ans_ext,
                    {
                        "extension": ans_ext,
                        "full_name": user_name_by_ext.get(ans_ext, f"Dahili {ans_ext}"),
                        "answered_calls": 0,
                        "total_talk_sec": 0,
                        "avg_talk_sec": 0.0,
                        "groups": set(),
                    },
                )
                ms["answered_calls"] += 1
                ms["total_talk_sec"] += talk_sec
                ms["groups"].add(gs["name"])
        else:
            gs["missed_calls"] += 1
            tot_missed += 1

        if isinstance(start_dt, datetime.datetime):
            tr_dt = start_dt + datetime.timedelta(hours=3)
            h_idx = tr_dt.hour % 24
            hourly_buckets[h_idx]["total"] += 1
            if is_answered:
                hourly_buckets[h_idx]["answered"] += 1
            else:
                hourly_buckets[h_idx]["missed"] += 1
            ts_str = tr_dt.strftime("%d.%m.%Y %H:%M:%S")
        else:
            ts_str = "-"

        detailed_calls.append({
            "call_id": str(getattr(c, "id", "") or ""),
            "start_time": ts_str,
            "caller_number": str(getattr(c, "caller_number", "") or ""),
            "caller_name": str(getattr(c, "caller_name", "") or ""),
            "ring_group_extension": rg_ext,
            "ring_group_name": gs["name"],
            "answered_extension": ans_ext if is_answered else "",
            "answered_name": user_name_by_ext.get(ans_ext, ans_ext) if (is_answered and ans_ext) else "-",
            "wait_seconds": wait_sec,
            "talk_seconds": talk_sec if is_answered else 0,
            "status": "answered" if is_answered else "missed",
            "recording_path": str(getattr(c, "recording_path", "") or ""),
        })

    # Finalize averages
    groups_out = []
    for gs in group_stats.values():
        t_c = gs["total_calls"]
        a_c = gs["answered_calls"]
        gs["answer_rate_pct"] = round((a_c / t_c) * 100, 1) if t_c > 0 else 0.0
        gs["avg_wait_sec"] = round(gs["total_wait_sec"] / t_c, 1) if t_c > 0 else 0.0
        gs["avg_talk_sec"] = round(gs["total_talk_sec"] / a_c, 1) if a_c > 0 else 0.0
        groups_out.append(gs)
    groups_out.sort(key=lambda x: (-x["total_calls"], x["extension"]))

    members_out = []
    for ms in member_stats.values():
        a_c = ms["answered_calls"]
        members_out.append({
            "extension": ms["extension"],
            "full_name": ms["full_name"],
            "answered_calls": a_c,
            "total_talk_sec": ms["total_talk_sec"],
            "avg_talk_sec": round(ms["total_talk_sec"] / a_c, 1) if a_c > 0 else 0.0,
            "groups": sorted(list(ms["groups"])),
        })
    members_out.sort(key=lambda x: (-x["answered_calls"], x["extension"]))

    return {
        "summary": {
            "total_calls": tot_calls,
            "answered_calls": tot_answered,
            "missed_calls": tot_missed,
            "answer_rate_pct": round((tot_answered / tot_calls) * 100, 1) if tot_calls > 0 else 0.0,
            "avg_wait_sec": round(tot_wait / tot_calls, 1) if tot_calls > 0 else 0.0,
            "avg_talk_sec": round(tot_talk / tot_answered, 1) if tot_answered > 0 else 0.0,
            "total_talk_sec": tot_talk,
            "active_group_count": len(groups_out),
        },
        "groups": groups_out,
        "members": members_out,
        "hourly": hourly_buckets,
        "calls": detailed_calls[:500],
    }
