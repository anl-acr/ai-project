"""
Shared Inbound Rule Evaluation, DID-to-Extension Matching, Time Condition,
and Outbound CallerID (DID) Synchronization Engine.

Used by:
  - backend/main.py (is_defined_inbound_did, save/simulate endpoints, outbound CID sync)
  - backend/audiosocket_server.py (live inbound call routing & time-condition announcements)
"""
from __future__ import annotations

import datetime
import re
from typing import Any, Dict, List, Optional, Set


DEFAULT_AFTER_HOURS_TTS = (
    "Şu an mesai saatleri dışındayız. Lütfen mesai saatlerimiz içinde tekrar arayınız."
)
DEFAULT_LUNCH_TTS = (
    "Şu an öğle arasındayız. Öğle arası sonrasında tekrar arayabilirsiniz."
)
DEFAULT_HOLIDAY_TTS = (
    "Resmi tatil nedeniyle şu an hizmet veremiyoruz. İlk iş gününde tekrar arayabilirsiniz."
)


def did_pattern_matches(did_val: str, pat_val: str) -> bool:
    d_raw = str(did_val or "").strip()
    p_raw = str(pat_val or "").strip()
    if not d_raw or not p_raw:
        return False
    if p_raw.lower() in ("*", "all"):
        return True
    d = re.sub(r"[^\d+]", "", d_raw).lstrip("+")
    p = re.sub(r"[^\d+*xX]", "", p_raw).lstrip("+")
    if not d or not p:
        return False
    if d == p or (d.lstrip("0") and d.lstrip("0") == p.lstrip("0")):
        return True
    d_dig = re.sub(r"\D", "", d)
    p_dig = re.sub(r"\D", "", p)
    if len(d_dig) >= 10 and len(p_dig) >= 10 and d_dig[-10:] == p_dig[-10:]:
        return True
    return False


def _clean_digits(val: str) -> str:
    return re.sub(r"\D", "", str(val or "").strip())


def _prefix_matches_digits(d_dig: str, p_dig: str) -> bool:
    """Checks whether incoming DID digits start with the configured prefix (handling 0 / 90 TR variations)."""
    if not p_dig:
        return True
    if not d_dig:
        return False
    if d_dig.startswith(p_dig):
        return True
    d_no0 = d_dig.lstrip("0")
    p_no0 = p_dig.lstrip("0")
    if d_no0 and p_no0 and d_no0.startswith(p_no0):
        return True
    # Handle 90xxxxxxxx vs 0xxxxxxxx / xxxxxxxx
    if p_dig.startswith("90") and len(p_dig) > 2:
        p_nat = p_dig[2:]
        if d_no0.startswith(p_nat):
            return True
    if d_dig.startswith("90") and len(d_dig) > 2:
        d_nat = d_dig[2:]
        if p_no0 and d_nat.startswith(p_no0):
            return True
    return False


def _parse_hhmm_minutes(hhmm: str, default_min: int) -> int:
    try:
        parts = str(hhmm or "").strip().split(":")
        h = max(0, min(23, int(parts[0])))
        m = max(0, min(59, int(parts[1]) if len(parts) > 1 else 0))
        return h * 60 + m
    except Exception:
        return default_min


def _is_valid_extension_user(u: dict) -> bool:
    if not isinstance(u, dict):
        return False
    if u.get("is_active") is False or str(u.get("status") or "").strip().lower() in ("disabled", "passive", "inactive"):
        return False
    ext = str(u.get("extension") or "").strip()
    uid = str(u.get("id") or "").strip().lower()
    uname = str(u.get("username") or "").strip().lower()
    if not ext or not ext.isdigit():
        return False
    if ext == "9999" or uid in ("admin", "9999") or uname == "admin":
        return False
    return True


def load_active_users_merged(settings: dict, tenant_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Loads active PBX extension users from PostgreSQL (SystemUser) merged with settings["users"].
    Ensures extension matching always sees newly created DB users as well as settings.json users.
    """
    merged: Dict[str, Dict[str, Any]] = {}
    t_norm = str(tenant_id or "").strip().lower()

    def _tenant_ok(item_tid: Optional[str]) -> bool:
        if not t_norm or t_norm in ("all", "global"):
            return True
        it = str(item_tid or "").strip().lower()
        if t_norm in ("tenant-default", "default"):
            return it in ("", "tenant-default", "default")
        return it == t_norm

    try:
        from backend.database.config import SyncSessionLocal
        from backend.database.models import SystemUser

        with SyncSessionLocal() as session:
            db_users = session.query(SystemUser).all()
            for row in db_users:
                if not _tenant_ok(getattr(row, "tenant_id", None)):
                    continue
                u_dict = {
                    "id": str(getattr(row, "id", "") or ""),
                    "extension": str(getattr(row, "extension", "") or "").strip(),
                    "full_name": str(getattr(row, "full_name", "") or "").strip(),
                    "username": str(getattr(row, "email", "") or "").strip(),
                    "outbound_caller_id": str(getattr(row, "outbound_caller_id", "") or "").strip(),
                    "tenant_id": str(getattr(row, "tenant_id", "") or "tenant-default"),
                    "is_active": getattr(row, "is_active", True) is not False,
                }
                if _is_valid_extension_user(u_dict):
                    merged[u_dict["extension"]] = u_dict
    except Exception:
        pass

    for u in (settings.get("users") or []):
        if not isinstance(u, dict):
            continue
        if not _tenant_ok(u.get("tenant_id")):
            continue
        if _is_valid_extension_user(u):
            ext_k = str(u.get("extension")).strip()
            if ext_k not in merged:
                merged[ext_k] = dict(u)
            else:
                if not merged[ext_k].get("full_name") and u.get("full_name"):
                    merged[ext_k]["full_name"] = u.get("full_name")

    return list(merged.values())


def _normalize_time_route(raw_route: Any, default_tts: str) -> Dict[str, Any]:
    r = raw_route if isinstance(raw_route, dict) else {}
    action = str(r.get("action") or "announcement_hangup").strip().lower()
    if action not in ("announcement_hangup", "announcement_then_route", "route", "hangup"):
        action = "announcement_hangup"
    ann_type = str(r.get("announcement_type") or "recorded").strip().lower()
    if ann_type not in ("recorded", "tts"):
        ann_type = "recorded"
    return {
        "action": action,
        "announcement_type": ann_type,
        "announcement_id": str(r.get("announcement_id") or "").strip(),
        "tts_text": str(r.get("tts_text") if r.get("tts_text") is not None else default_tts).strip(),
        "destination_type": str(r.get("destination_type") or "").strip().lower(),
        "destination_id": str(r.get("destination_id") or "").strip(),
    }


def normalize_inbound_rule_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Normalizes inbound rule fields (did_match_mode, extension_match, sync_outbound_caller_id, time_condition)."""
    out = dict(payload or {})
    mode = str(out.get("did_match_mode") or "all").strip().lower()
    if mode not in ("all", "specific", "extension"):
        mode = "all"
    out["did_match_mode"] = mode

    raw_patterns = out.get("did_patterns")
    if isinstance(raw_patterns, list):
        out["did_patterns"] = [str(p or "").strip() for p in raw_patterns if str(p or "").strip()]
    else:
        out["did_patterns"] = []

    raw_ext = out.get("extension_match") if isinstance(out.get("extension_match"), dict) else {}
    strategy = str(raw_ext.get("strategy") or "suffix").strip().lower()
    if strategy not in ("suffix", "mapping"):
        strategy = "suffix"
    try:
        digit_count = max(2, min(8, int(raw_ext.get("digit_count") or 4)))
    except Exception:
        digit_count = 4
    try:
        offset = int(raw_ext.get("offset") or 0)
    except Exception:
        offset = 0
    scope = str(raw_ext.get("scope") or "all").strip().lower()
    if scope not in ("all", "selected"):
        scope = "all"

    clean_mappings = []
    for m in (raw_ext.get("explicit_mappings") or []):
        if not isinstance(m, dict):
            continue
        m_did = str(m.get("did") or "").strip()
        m_ext = str(m.get("extension") or "").strip()
        if m_did and m_ext:
            clean_mappings.append({"did": m_did, "extension": m_ext})

    out["extension_match"] = {
        "strategy": strategy,
        "did_prefix": str(raw_ext.get("did_prefix") or "").strip(),
        "digit_count": digit_count,
        "offset": offset,
        "scope": scope,
        "allowed_extensions": [
            str(x).strip() for x in (raw_ext.get("allowed_extensions") or []) if str(x or "").strip()
        ],
        "allowed_group_ids": [
            str(x).strip() for x in (raw_ext.get("allowed_group_ids") or []) if str(x or "").strip()
        ],
        "explicit_mappings": clean_mappings,
        "fallback_destination_type": str(raw_ext.get("fallback_destination_type") or "").strip().lower(),
        "fallback_destination_id": str(raw_ext.get("fallback_destination_id") or "").strip(),
    }

    out["sync_outbound_caller_id"] = bool(out.get("sync_outbound_caller_id", False))

    raw_tc = out.get("time_condition") if isinstance(out.get("time_condition"), dict) else {}
    tc_source = str(raw_tc.get("source") or "system_work_hours").strip().lower()
    if tc_source not in ("system_work_hours", "custom"):
        tc_source = "system_work_hours"

    raw_cs = raw_tc.get("custom_schedule") if isinstance(raw_tc.get("custom_schedule"), dict) else {}
    ordered_days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    valid_days = set(ordered_days)
    default_start = str(raw_cs.get("start_time") or "09:00").strip() or "09:00"
    default_end = str(raw_cs.get("end_time") or "18:00").strip() or "18:00"
    legacy_days = [d for d in (raw_cs.get("days") or ["Mon", "Tue", "Wed", "Thu", "Fri"]) if d in valid_days]
    if not legacy_days and not isinstance(raw_cs.get("day_schedules"), dict):
        legacy_days = ["Mon", "Tue", "Wed", "Thu", "Fri"]

    raw_day_sched = raw_cs.get("day_schedules") if isinstance(raw_cs.get("day_schedules"), dict) else None
    day_schedules: Dict[str, Dict[str, Any]] = {}
    for d_code in ordered_days:
        if raw_day_sched is not None and isinstance(raw_day_sched.get(d_code), dict):
            d_raw = raw_day_sched[d_code]
            d_enabled = bool(d_raw.get("enabled", False))
            d_start = str(d_raw.get("start") or default_start).strip() or default_start
            d_end = str(d_raw.get("end") or ("13:00" if d_code == "Sat" and not d_enabled else default_end)).strip() or default_end
        else:
            d_enabled = d_code in legacy_days
            d_start = default_start
            d_end = "13:00" if (d_code == "Sat" and not d_enabled) else default_end
        day_schedules[d_code] = {
            "enabled": d_enabled,
            "start": d_start,
            "end": d_end,
        }

    cs_days = [d for d in ordered_days if day_schedules[d]["enabled"]]
    first_enabled_day = next((day_schedules[d] for d in ordered_days if day_schedules[d]["enabled"]), None)
    synced_start = first_enabled_day["start"] if first_enabled_day else default_start
    synced_end = first_enabled_day["end"] if first_enabled_day else default_end

    lunch_beh = str(raw_tc.get("lunch_behavior") or "same_as_after_hours").strip().lower()
    if lunch_beh not in ("same_as_after_hours", "separate"):
        lunch_beh = "same_as_after_hours"

    hol_beh = str(raw_tc.get("holiday_behavior") or "same_as_after_hours").strip().lower()
    if hol_beh not in ("same_as_after_hours", "separate"):
        hol_beh = "same_as_after_hours"

    out["time_condition"] = {
        "enabled": bool(raw_tc.get("enabled", False)),
        "source": tc_source,
        "check_system_holidays": raw_tc.get("check_system_holidays", True) is not False,
        "custom_schedule": {
            "days": cs_days,
            "start_time": synced_start,
            "end_time": synced_end,
            "day_schedules": day_schedules,
            "lunch_enabled": bool(raw_cs.get("lunch_enabled", False)),
            "lunch_start": str(raw_cs.get("lunch_start") or "12:30").strip(),
            "lunch_end": str(raw_cs.get("lunch_end") or "13:30").strip(),
        },
        "lunch_behavior": lunch_beh,
        "lunch_route": _normalize_time_route(raw_tc.get("lunch_route"), DEFAULT_LUNCH_TTS),
        "after_hours_route": _normalize_time_route(raw_tc.get("after_hours_route"), DEFAULT_AFTER_HOURS_TTS),
        "holiday_behavior": hol_beh,
        "holiday_route": _normalize_time_route(raw_tc.get("holiday_route"), DEFAULT_HOLIDAY_TTS),
    }

    raw_mcp = out.get("missed_call_policy") if isinstance(out.get("missed_call_policy"), dict) else {}
    ah_mode = str(raw_mcp.get("after_hours_mode") or "all").strip().lower()
    if ah_mode not in ("all", "dtmf_confirm"):
        ah_mode = "all"
    ah_dtmf_digit = str(raw_mcp.get("after_hours_dtmf_digit") or "1").strip()[:1]
    if ah_dtmf_digit not in "0123456789*#":
        ah_dtmf_digit = "1"
    try:
        ah_dtmf_timeout = max(2, min(15, int(raw_mcp.get("after_hours_dtmf_timeout_sec") or 5)))
    except Exception:
        ah_dtmf_timeout = 5
    try:
        ivr_min_sec = max(
            0,
            min(
                120,
                int(
                    raw_mcp.get("ivr_abandon_min_seconds")
                    if raw_mcp.get("ivr_abandon_min_seconds") is not None
                    else 5
                ),
            ),
        )
    except Exception:
        ivr_min_sec = 5

    out["missed_call_policy"] = {
        "after_hours_enabled": bool(raw_mcp.get("after_hours_enabled", False)),
        "after_hours_queue_id": str(raw_mcp.get("after_hours_queue_id") or "").strip(),
        "after_hours_mode": ah_mode,
        "after_hours_dtmf_digit": ah_dtmf_digit,
        "after_hours_dtmf_timeout_sec": ah_dtmf_timeout,
        "after_hours_dtmf_prompt_tts": str(
            raw_mcp.get("after_hours_dtmf_prompt_tts")
            if raw_mcp.get("after_hours_dtmf_prompt_tts") is not None
            else "Mesai saatimizde sizi geri aramamızı isterseniz lütfen 1'e basın."
        ).strip(),
        "after_hours_dtmf_confirm_tts": str(
            raw_mcp.get("after_hours_dtmf_confirm_tts")
            if raw_mcp.get("after_hours_dtmf_confirm_tts") is not None
            else "Geri arama talebiniz alındı. Mesai saatimizde sizi arayacağız. İyi günler dileriz."
        ).strip(),
        "ivr_abandon_enabled": bool(raw_mcp.get("ivr_abandon_enabled", False)),
        "ivr_abandon_queue_id": str(raw_mcp.get("ivr_abandon_queue_id") or "").strip(),
        "ivr_abandon_min_seconds": ivr_min_sec,
    }

    return out


def compute_extension_scope_set(
    ext_cfg: Dict[str, Any],
    users: List[Dict[str, Any]],
    groups: List[Dict[str, Any]],
) -> Optional[Set[str]]:
    """
    Returns None when scope == 'all', or a Set of allowed extension strings when scope == 'selected'.
    """
    if str(ext_cfg.get("scope") or "all").strip().lower() != "selected":
        return None
    allowed: Set[str] = set()
    by_id = {str(u.get("id") or ""): str(u.get("extension") or "") for u in users if u.get("extension")}
    by_ext = {str(u.get("extension") or ""): str(u.get("extension") or "") for u in users if u.get("extension")}

    for val in (ext_cfg.get("allowed_extensions") or []):
        sv = str(val or "").strip()
        if not sv:
            continue
        if sv in by_ext:
            allowed.add(sv)
        elif sv in by_id:
            allowed.add(by_id[sv])
        elif sv.isdigit():
            allowed.add(sv)

    group_ids = {str(g or "").strip().replace("group_", "", 1) for g in (ext_cfg.get("allowed_group_ids") or []) if str(g or "").strip()}
    if group_ids:
        for grp in (groups or []):
            gid = str(grp.get("id") or "").strip()
            if gid in group_ids:
                for member in (grp.get("extensions") or grp.get("members") or []):
                    sm = str(member or "").strip()
                    if sm in by_ext:
                        allowed.add(sm)
                    elif sm in by_id:
                        allowed.add(by_id[sm])
                    elif sm.isdigit():
                        allowed.add(sm)
    return allowed


def match_inbound_rule_extension(
    rule: Dict[str, Any],
    did_val: str,
    settings: Dict[str, Any],
    users: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Evaluates a rule with did_match_mode == 'extension' against an incoming DID.
    Supports both explicit 1:1 DID->Extension mapping and suffix/block DID->Extension matching.
    """
    empty_res = {
        "matched": False,
        "extension": None,
        "matched_user": None,
        "match_kind": "none",
        "use_fallback": False,
        "fallback_destination_type": "",
        "fallback_destination_id": "",
    }
    if not isinstance(rule, dict):
        return empty_res
    if str(rule.get("did_match_mode") or "").strip().lower() != "extension":
        return empty_res

    did_s = str(did_val or "").strip()
    if not did_s or did_s == "s":
        return empty_res

    ext_cfg = rule.get("extension_match") if isinstance(rule.get("extension_match"), dict) else {}
    strategy = str(ext_cfg.get("strategy") or "suffix").strip().lower()
    tenant_id = rule.get("tenant_id")
    active_users = users if users is not None else load_active_users_merged(settings, tenant_id=tenant_id)
    user_by_ext = {str(u.get("extension")).strip(): u for u in active_users if u.get("extension")}
    user_by_id = {str(u.get("id")).strip(): u for u in active_users if u.get("id")}
    groups = settings.get("subscriber_groups") or []

    # 1. Explicit 1:1 DID <-> Extension mappings
    if strategy == "mapping":
        for mp in (ext_cfg.get("explicit_mappings") or []):
            if not isinstance(mp, dict):
                continue
            m_did = str(mp.get("did") or "").strip()
            m_ext_raw = str(mp.get("extension") or "").strip()
            if not m_did or not m_ext_raw:
                continue
            if did_pattern_matches(did_s, m_did):
                u_obj = user_by_ext.get(m_ext_raw) or user_by_id.get(m_ext_raw)
                resolved_ext = str(u_obj.get("extension")) if u_obj else m_ext_raw
                return {
                    "matched": True,
                    "extension": resolved_ext,
                    "matched_user": u_obj,
                    "match_kind": "mapping",
                    "use_fallback": False,
                    "fallback_destination_type": "",
                    "fallback_destination_id": "",
                }
        return empty_res

    # 2. Automatic Suffix / DID Block -> Extension
    d_dig = _clean_digits(did_s)
    p_dig = _clean_digits(ext_cfg.get("did_prefix") or "")
    try:
        digit_count = max(2, min(8, int(ext_cfg.get("digit_count") or 4)))
    except Exception:
        digit_count = 4
    try:
        offset = int(ext_cfg.get("offset") or 0)
    except Exception:
        offset = 0

    if not d_dig or len(d_dig) < digit_count:
        return empty_res
    if not _prefix_matches_digits(d_dig, p_dig):
        return empty_res

    suffix_raw = d_dig[-digit_count:]
    if offset != 0:
        try:
            cand_ext = str(int(suffix_raw) + offset)
        except Exception:
            cand_ext = suffix_raw
    else:
        cand_ext = suffix_raw

    scope_set = compute_extension_scope_set(ext_cfg, active_users, groups)
    u_match = user_by_ext.get(cand_ext)
    if not u_match and cand_ext.lstrip("0"):
        u_match = user_by_ext.get(cand_ext.lstrip("0"))

    if u_match:
        real_ext = str(u_match.get("extension")).strip()
        if scope_set is None or real_ext in scope_set:
            return {
                "matched": True,
                "extension": real_ext,
                "matched_user": u_match,
                "match_kind": "suffix",
                "use_fallback": False,
                "fallback_destination_type": "",
                "fallback_destination_id": "",
            }

    # Prefix matched, but no matching active/in-scope extension -> Fallback if configured
    fb_type = str(ext_cfg.get("fallback_destination_type") or "").strip().lower()
    fb_id = str(ext_cfg.get("fallback_destination_id") or "").strip()
    if p_dig and fb_type and (fb_type == "hangup" or fb_id):
        return {
            "matched": True,
            "extension": None,
            "matched_user": None,
            "match_kind": "fallback",
            "use_fallback": True,
            "fallback_destination_type": fb_type,
            "fallback_destination_id": fb_id,
        }

    return empty_res


def compute_outbound_caller_id_map(
    rule: Dict[str, Any],
    users: List[Dict[str, Any]],
    groups: List[Dict[str, Any]],
) -> List[Dict[str, str]]:
    """
    Computes the list of user -> outbound_caller_id (DID) updates to apply when
    `sync_outbound_caller_id` is enabled on an inbound rule.
    """
    if not isinstance(rule, dict) or not rule.get("sync_outbound_caller_id"):
        return []

    mode = str(rule.get("did_match_mode") or "all").strip().lower()
    user_by_ext = {str(u.get("extension")).strip(): u for u in users if u.get("extension")}
    user_by_id = {str(u.get("id")).strip(): u for u in users if u.get("id")}
    updates_by_ext: Dict[str, Dict[str, str]] = {}

    def _is_concrete_did(val: str) -> bool:
        s = str(val or "").strip()
        if not s or any(ch in s for ch in ("*", "x", "X")):
            return False
        return len(_clean_digits(s)) >= 4

    # Case 1: Specific DID -> Single User destination
    if mode == "specific":
        dest_type = str(rule.get("destination_type") or "").strip().lower()
        dest_id = str(rule.get("destination_id") or "").strip()
        if dest_type in ("user", "extension", "agent", "human") and dest_id and not dest_id.startswith("group_"):
            concrete_did = next((str(p).strip() for p in (rule.get("did_patterns") or []) if _is_concrete_did(p)), "")
            u_obj = user_by_id.get(dest_id) or user_by_ext.get(dest_id)
            if concrete_did and u_obj and u_obj.get("extension"):
                ext_k = str(u_obj["extension"]).strip()
                updates_by_ext[ext_k] = {
                    "user_id": str(u_obj.get("id") or ""),
                    "extension": ext_k,
                    "full_name": str(u_obj.get("full_name") or f"Dahili {ext_k}"),
                    "did": concrete_did,
                }
        return list(updates_by_ext.values())

    # Case 2: Extension Match mode
    if mode == "extension":
        ext_cfg = rule.get("extension_match") if isinstance(rule.get("extension_match"), dict) else {}
        strategy = str(ext_cfg.get("strategy") or "suffix").strip().lower()

        if strategy == "mapping":
            for mp in (ext_cfg.get("explicit_mappings") or []):
                if not isinstance(mp, dict):
                    continue
                m_did = str(mp.get("did") or "").strip()
                m_ext = str(mp.get("extension") or "").strip()
                if not _is_concrete_did(m_did) or not m_ext:
                    continue
                u_obj = user_by_ext.get(m_ext) or user_by_id.get(m_ext)
                if u_obj and u_obj.get("extension"):
                    ext_k = str(u_obj["extension"]).strip()
                    updates_by_ext[ext_k] = {
                        "user_id": str(u_obj.get("id") or ""),
                        "extension": ext_k,
                        "full_name": str(u_obj.get("full_name") or f"Dahili {ext_k}"),
                        "did": m_did,
                    }
            return list(updates_by_ext.values())

        if strategy == "suffix":
            did_prefix = str(ext_cfg.get("did_prefix") or "").strip()
            if not did_prefix or not _clean_digits(did_prefix):
                return []
            try:
                digit_count = max(2, min(8, int(ext_cfg.get("digit_count") or 4)))
            except Exception:
                digit_count = 4
            try:
                offset = int(ext_cfg.get("offset") or 0)
            except Exception:
                offset = 0

            scope_set = compute_extension_scope_set(ext_cfg, users, groups)
            for u_obj in users:
                ext_k = str(u_obj.get("extension") or "").strip()
                if not ext_k or not ext_k.isdigit():
                    continue
                if scope_set is not None and ext_k not in scope_set:
                    continue
                if offset != 0:
                    raw_num = int(ext_k) - offset
                    if raw_num < 0:
                        continue
                    suffix_str = str(raw_num).zfill(digit_count)
                else:
                    if len(ext_k) > digit_count:
                        continue
                    suffix_str = ext_k.zfill(digit_count) if len(ext_k) < digit_count else ext_k
                full_did = f"{did_prefix}{suffix_str}"
                updates_by_ext[ext_k] = {
                    "user_id": str(u_obj.get("id") or ""),
                    "extension": ext_k,
                    "full_name": str(u_obj.get("full_name") or f"Dahili {ext_k}"),
                    "did": full_did,
                }
            return list(updates_by_ext.values())

    return []


def evaluate_inbound_time_condition(
    tc_cfg: Optional[Dict[str, Any]],
    settings: Dict[str, Any],
    tenant_id: str = "tenant-default",
    now_dt: Optional[datetime.datetime] = None,
) -> Dict[str, Any]:
    """
    Evaluates an inbound rule's time condition.
    Returns:
      {
        "enabled": bool,
        "state": "open" | "lunch" | "after_hours" | "holiday",
        "is_open": bool,
        "reason": str,
        "selected_route": Optional[dict],
      }
    """
    if not isinstance(tc_cfg, dict) or not tc_cfg.get("enabled"):
        return {
            "enabled": False,
            "state": "open",
            "is_open": True,
            "reason": "Zaman koşulu kapalı (7/24)",
            "selected_route": None,
        }

    source = str(tc_cfg.get("source") or "system_work_hours").strip().lower()
    check_holidays = tc_cfg.get("check_system_holidays", True) is not False

    sys_eval = None
    if source == "system_work_hours" or check_holidays:
        try:
            from backend.main import evaluate_system_work_hours

            sys_eval = evaluate_system_work_hours(settings, tenant_id=tenant_id, now_dt=now_dt)
        except Exception:
            sys_eval = None

    state = "open"
    reason = "Mesai İçi"

    if source == "system_work_hours":
        if isinstance(sys_eval, dict):
            if sys_eval.get("is_open"):
                state = "open"
                reason = str(sys_eval.get("reason") or "Merkezi Mesai İçi")
            elif sys_eval.get("state") == "lunch":
                state = "lunch"
                reason = str(sys_eval.get("reason") or "Öğle Arası")
            elif sys_eval.get("is_holiday") or sys_eval.get("state") == "holiday":
                state = "holiday"
                reason = str(sys_eval.get("reason") or "Resmi Tatil")
            else:
                state = "after_hours"
                reason = str(sys_eval.get("reason") or "Mesai Dışı")
        else:
            # Safe fallback if evaluate_system_work_hours couldn't be imported
            state = "open"
            reason = "Merkezi Mesai (Varsayılan Açık)"
    else:
        # Custom schedule evaluation
        if check_holidays and isinstance(sys_eval, dict) and sys_eval.get("is_holiday") and not sys_eval.get("is_open"):
            state = "holiday"
            reason = str(sys_eval.get("reason") or "Resmi Tatil")
        else:
            wh_cfg = settings.get("work_hours") if isinstance(settings.get("work_hours"), dict) else {}
            tz_name = str(wh_cfg.get("timezone") or "Europe/Istanbul").strip()
            try:
                from zoneinfo import ZoneInfo

                tz_obj = ZoneInfo(tz_name)
            except Exception:
                tz_obj = datetime.timezone(datetime.timedelta(hours=3))

            local_now = now_dt.astimezone(tz_obj) if now_dt is not None else datetime.datetime.now(tz_obj)
            day_codes = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
            day_labels = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
            cur_day = day_codes[local_now.weekday()]
            cur_day_tr = day_labels[local_now.weekday()]
            cur_min = local_now.hour * 60 + local_now.minute

            cs = tc_cfg.get("custom_schedule") if isinstance(tc_cfg.get("custom_schedule"), dict) else {}
            default_s = str(cs.get("start_time") or "09:00").strip() or "09:00"
            default_e = str(cs.get("end_time") or "18:00").strip() or "18:00"
            day_schedules = cs.get("day_schedules") if isinstance(cs.get("day_schedules"), dict) else None

            if day_schedules and isinstance(day_schedules.get(cur_day), dict):
                cur_cfg = day_schedules[cur_day]
                is_day_open = bool(cur_cfg.get("enabled", False))
                s_str = str(cur_cfg.get("start") or default_s).strip() or default_s
                e_str = str(cur_cfg.get("end") or default_e).strip() or default_e
            else:
                allowed_days = cs.get("days") if isinstance(cs.get("days"), list) and cs.get("days") else ["Mon", "Tue", "Wed", "Thu", "Fri"]
                is_day_open = cur_day in allowed_days
                s_str = default_s
                e_str = default_e

            s_min = _parse_hhmm_minutes(s_str, 540)
            e_min = _parse_hhmm_minutes(e_str, 1080)

            if not is_day_open:
                state = "after_hours"
                reason = f"Özel Plan Mesai Dışı ({cur_day_tr} Kapalı)"
            else:
                in_window = (s_min <= cur_min < e_min) if s_min <= e_min else (cur_min >= s_min or cur_min < e_min)
                if not in_window:
                    state = "after_hours"
                    reason = f"Özel Plan Mesai Dışı ({cur_day_tr} {s_str} - {e_str})"
                else:
                    if cs.get("lunch_enabled"):
                        ls_str = str(cs.get("lunch_start") or "12:30").strip()
                        le_str = str(cs.get("lunch_end") or "13:30").strip()
                        ls_min = _parse_hhmm_minutes(ls_str, 750)
                        le_min = _parse_hhmm_minutes(le_str, 810)
                        if ls_min <= cur_min < le_min:
                            state = "lunch"
                            reason = f"Özel Plan Öğle Arası ({ls_str} - {le_str})"
                    if state != "lunch":
                        state = "open"
                        reason = f"Özel Plan Mesai İçi ({cur_day_tr} {s_str} - {e_str})"

    if state == "open":
        return {
            "enabled": True,
            "state": "open",
            "is_open": True,
            "reason": reason,
            "selected_route": None,
        }

    # Pick route based on state
    if state == "lunch" and str(tc_cfg.get("lunch_behavior") or "").strip().lower() == "separate":
        selected_route = _normalize_time_route(tc_cfg.get("lunch_route"), DEFAULT_LUNCH_TTS)
    elif state == "holiday" and str(tc_cfg.get("holiday_behavior") or "").strip().lower() == "separate":
        selected_route = _normalize_time_route(tc_cfg.get("holiday_route"), DEFAULT_HOLIDAY_TTS)
    else:
        selected_route = _normalize_time_route(tc_cfg.get("after_hours_route"), DEFAULT_AFTER_HOURS_TTS)

    return {
        "enabled": True,
        "state": state,
        "is_open": False,
        "reason": reason,
        "selected_route": selected_route,
    }
