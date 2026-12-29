"""
Real-time Subscriber Registration & Mass-Disconnect Telemetry Service.

Maintains lightweight, zero-DB-overhead in-memory per-tenant ring buffers (up to 24h)
tracking:
  - Live online / offline subscriber counts sampled every 10 seconds
  - Exact connect (+N) and disconnect (-N) transition events from AMI (PJSIP/chan_sip/SCCP)
    and WebRTC register/unregister notifications
  - Automatic regional / branch / IP-subnet mass-disconnect (network outage) detection
"""

from __future__ import annotations

import asyncio
import datetime
import ipaddress
import threading
import time
from collections import deque
from typing import Any, Dict, List, Optional, Tuple

SLOT_SEC = 10
MAX_SLOTS = 8640  # 24 hours @ 10-second resolution
MAX_EVENTS = 600
OUTAGE_WINDOW_SEC = 120

_LOCK = threading.RLock()
_TENANT_STORES: Dict[str, Dict[str, Any]] = {}
_SAMPLER_TASK: Optional[asyncio.Task] = None


def _norm_tenant(tid: Optional[str]) -> str:
    s = str(tid or "tenant-default").strip()
    if not s or s == "default":
        return "tenant-default"
    return s


def _get_store(tenant_id: str) -> Dict[str, Any]:
    tid = _norm_tenant(tenant_id)
    st = _TENANT_STORES.get(tid)
    if st is None:
        st = {
            "slots": deque(maxlen=MAX_SLOTS),       # list of 10s bucket dicts
            "slot_index": {},                        # slot_ts -> bucket dict (pruned alongside deque)
            "events": deque(maxlen=MAX_EVENTS),      # chronological transition events
            "last_ext_state": {},                    # ext -> {online, ip, subnet, location, name, device_type, ts}
            "last_sample_ts": 0.0,
        }
        _TENANT_STORES[tid] = st
    return st


def _compute_subnet(ip_str: str) -> str:
    raw = str(ip_str or "").strip()
    if not raw or raw in ("-", "unknown", "127.0.0.1", "::1", "localhost"):
        return ""
    try:
        ip_obj = ipaddress.ip_address(raw)
        if isinstance(ip_obj, ipaddress.IPv4Address):
            if ip_obj.is_private:
                parts = raw.split(".")
                return f"{parts[0]}.{parts[1]}.{parts[2]}.0/24"
            return raw  # Public WAN IP shared by a branch office behind NAT
        return raw
    except Exception:
        return raw


def _detect_device_label(user_agent: str = "", raw_device_type: str = "", user_obj: Optional[dict] = None) -> str:
    ua = f"{user_agent or ''} {raw_device_type or ''}".lower()
    if "mobile" in ua or "flutter" in ua or "ios" in ua or "android" in ua or "runa mobile" in ua:
        return "Mobil"
    if "desktop" in ua or "electron" in ua or "runa desktop" in ua or "pc_app" in ua:
        return "Masaüstü"
    if any(k in ua for k in ("yealink", "grandstream", "fanvil", "cisco", "poly", "snom", "sccp", "chan_sip", "ip_phone", "desk")):
        return "IP Telefon"
    if any(k in ua for k in ("web_phone", "sip.js", "chrome", "safari", "firefox", "edge", "webrtc")):
        return "WebPhone"
    if isinstance(user_obj, dict):
        devs = user_obj.get("sip_devices") or []
        if isinstance(devs, list):
            for d in devs:
                if isinstance(d, dict) and d.get("is_online"):
                    dt = str(d.get("device_type") or "").lower()
                    if "ip" in dt or "sip" in dt or "sccp" in dt:
                        return "IP Telefon"
                    if "mobile" in dt:
                        return "Mobil"
    return "SIP / WebPhone"


def _fmt_tr_time(ts: float, with_seconds: bool = True) -> str:
    dt_tr = datetime.datetime.utcfromtimestamp(ts) + datetime.timedelta(hours=3)
    return dt_tr.strftime("%H:%M:%S" if with_seconds else "%H:%M")


def _fmt_tr_datetime(ts: float) -> str:
    dt_tr = datetime.datetime.utcfromtimestamp(ts) + datetime.timedelta(hours=3)
    return dt_tr.strftime("%d.%m %H:%M:%S")


def _get_location_map(settings_obj: dict) -> Dict[str, str]:
    loc_map: Dict[str, str] = {}
    for loc in (settings_obj.get("locations") or []):
        if isinstance(loc, dict):
            lid = str(loc.get("id") or "").strip()
            lname = str(loc.get("name") or loc.get("title") or "").strip()
            if lid and lname:
                loc_map[lid] = lname
    return loc_map


def _is_subscriber_user(u: dict) -> bool:
    if not isinstance(u, dict):
        return False
    if u.get("is_active") is False:
        return False
    uname = str(u.get("username") or "").strip().lower()
    uext = str(u.get("extension") or "").strip().lower()
    uid = str(u.get("id") or "").strip().lower()
    if uname == "admin" or uext == "admin" or uid == "admin":
        return False
    return bool(uext)


def _lookup_user_meta_for_aor(aor_or_ext: str, settings_obj: dict) -> Optional[Dict[str, Any]]:
    """Resolves a SIP AOR / extension to its subscriber metadata (tenant_id, ext, name, location)."""
    target = str(aor_or_ext or "").strip()
    if not target:
        return None
    loc_map = _get_location_map(settings_obj)

    resolve_sip = None
    resolve_web = None
    try:
        from backend.services.autoprovision_service import (
            resolve_user_sip_username,
            resolve_user_webphone_sip_username,
        )
        resolve_sip = resolve_user_sip_username
        resolve_web = resolve_user_webphone_sip_username
    except Exception:
        pass

    for u in (settings_obj.get("users") or []):
        if not _is_subscriber_user(u):
            continue
        ext = str(u.get("extension") or "").strip()
        uid = str(u.get("id") or "").strip()
        matched = (target == ext or target == uid)
        if not matched and resolve_sip and resolve_web:
            if target == resolve_sip(ext, u.get("sip_username") or "") or target == resolve_web(ext, ""):
                matched = True
        if not matched:
            for sd in (u.get("sip_devices") or []):
                if isinstance(sd, dict):
                    su = str(sd.get("sip_username") or "").strip()
                    if su and su == target:
                        matched = True
                        break
        if matched:
            lid = str(u.get("location_id") or "").strip()
            loc_name = loc_map.get(lid) or str(u.get("department") or "").strip()
            return {
                "tenant_id": _norm_tenant(u.get("tenant_id")),
                "extension": ext,
                "full_name": str(u.get("full_name") or u.get("name") or u.get("username") or f"Dahili {ext}").strip(),
                "location_name": loc_name,
                "user": u,
            }
    return None


def _is_user_currently_online(u: dict, reg_ep: Any) -> Tuple[bool, str, str]:
    """Returns (is_online, best_ip, best_ua) for a subscriber user using live registered_endpoints."""
    ext = str(u.get("extension") or "").strip()
    candidates = [ext]
    try:
        from backend.services.autoprovision_service import (
            resolve_user_sip_username,
            resolve_user_webphone_sip_username,
        )
        w_su = resolve_user_webphone_sip_username(ext, "")
        h_su = resolve_user_sip_username(ext, u.get("sip_username") or "")
        if w_su:
            candidates.append(w_su)
        if h_su:
            candidates.append(h_su)
    except Exception:
        pass

    devs = u.get("sip_devices") or []
    if isinstance(devs, list):
        for sd in devs:
            if isinstance(sd, dict) and sd.get("is_active") is not False:
                su = str(sd.get("sip_username") or "").strip()
                if su:
                    candidates.append(su)
                if sd.get("device_type") == "virtual_subscriber" and sd.get("trunk"):
                    return True, "", "Sanal Abone"

    for ck in candidates:
        if ck and ck in reg_ep:
            ip = ""
            ua = ""
            try:
                ip = str(reg_ep.get_ip(ck) or "").strip()
                meta = reg_ep.get_meta(ck, ip) or {}
                ua = str(meta.get("user_agent") or meta.get("browser") or "").strip()
            except Exception:
                pass
            return True, ip, ua
    return False, "", ""


def _ensure_slot(store: Dict[str, Any], slot_ts: int, online: int, offline: int, total: int) -> Dict[str, Any]:
    existing = store["slot_index"].get(slot_ts)
    if existing is not None:
        existing["online"] = online
        existing["offline"] = offline
        existing["total"] = total
        return existing

    # Prune evicted entries if deque is at capacity
    slots: deque = store["slots"]
    if len(slots) >= MAX_SLOTS:
        oldest = slots[0]
        store["slot_index"].pop(oldest["slot_ts"], None)

    bucket = {
        "slot_ts": slot_ts,
        "online": online,
        "offline": offline,
        "total": total,
        "connected_delta": 0,
        "dropped_delta": 0,
        "dropped_items": [],
        "connected_items": [],
    }
    slots.append(bucket)
    store["slot_index"][slot_ts] = bucket
    return bucket


def _append_transition_locked(
    store: Dict[str, Any],
    tenant_id: str,
    extension: str,
    full_name: str,
    is_online: bool,
    ip_address: str,
    location_name: str,
    device_type: str,
    reason: str,
    now_ts: float,
    counts: Optional[Tuple[int, int, int]] = None,
) -> bool:
    """
    Records a real online<->offline transition for `extension` into the tenant ring buffer.
    Returns True if a state change was actually recorded (anti-flap / deduplicated).
    """
    prev = store["last_ext_state"].get(extension)
    if prev is not None and bool(prev.get("online")) == bool(is_online):
        # Update IP/location metadata without creating a duplicate transition spike
        if ip_address:
            prev["ip"] = ip_address
            prev["subnet"] = _compute_subnet(ip_address)
        if location_name:
            prev["location"] = location_name
        return False

    eff_ip = ip_address or (prev.get("ip") if prev else "") or ""
    eff_subnet = _compute_subnet(eff_ip) or (prev.get("subnet") if prev else "") or ""
    eff_loc = location_name or (prev.get("location") if prev else "") or ""
    eff_dev = device_type or (prev.get("device_type") if prev else "") or "SIP / WebPhone"

    store["last_ext_state"][extension] = {
        "online": bool(is_online),
        "ip": eff_ip,
        "subnet": eff_subnet,
        "location": eff_loc,
        "name": full_name,
        "device_type": eff_dev,
        "ts": now_ts,
    }

    # Skip emitting fake startup "connected" burst when discovering initial state on first boot
    if prev is None and is_online and len(store["slots"]) == 0:
        return False

    ev_type = "connected" if is_online else "dropped"
    ev_obj = {
        "ts": now_ts,
        "time_tr": _fmt_tr_time(now_ts, with_seconds=True),
        "date_tr": _fmt_tr_datetime(now_ts),
        "event": ev_type,
        "extension": extension,
        "full_name": full_name,
        "device_type": eff_dev,
        "ip_address": eff_ip,
        "subnet": eff_subnet,
        "location_name": eff_loc,
        "reason": str(reason or ("Registered" if is_online else "Unreachable")).strip(),
    }
    store["events"].append(ev_obj)

    slot_ts = int(now_ts // SLOT_SEC) * SLOT_SEC
    if counts is not None:
        on_c, off_c, tot_c = counts
    else:
        on_c = sum(1 for v in store["last_ext_state"].values() if v.get("online"))
        tot_c = max(len(store["last_ext_state"]), on_c)
        off_c = max(0, tot_c - on_c)

    bucket = _ensure_slot(store, slot_ts, on_c, off_c, tot_c)
    compact_item = {
        "ext": extension,
        "name": full_name,
        "location": eff_loc or eff_subnet or "Genel",
        "subnet": eff_subnet,
        "ip": eff_ip,
        "reason": ev_obj["reason"],
    }
    if is_online:
        bucket["connected_delta"] += 1
        if len(bucket["connected_items"]) < 10:
            bucket["connected_items"].append(compact_item)
    else:
        bucket["dropped_delta"] += 1
        if len(bucket["dropped_items"]) < 15:
            bucket["dropped_items"].append(compact_item)

    return True


def record_registration_transition(
    aor_or_ext: str,
    is_online: bool,
    ip_address: str = "",
    user_agent: str = "",
    reason: str = "",
    still_online_other_device: bool = False,
    tenant_id_hint: Optional[str] = None,
    device_type_hint: str = "",
) -> bool:
    """
    Public non-blocking hook called by AMI ContactStatus/PeerStatus and WebRTC register/unregister.
    Ignores trunk endpoints (non-subscriber AORs) and suppresses false drops when another
    device for the same subscriber remains online.
    """
    if not is_online and still_online_other_device:
        return False

    try:
        from backend.main import settings_db
        meta = _lookup_user_meta_for_aor(aor_or_ext, settings_db)
        if not meta:
            return False  # Trunk or unknown non-subscriber endpoint

        tid = _norm_tenant(tenant_id_hint or meta["tenant_id"])
        ext = meta["extension"]
        full_name = meta["full_name"]
        loc_name = meta["location_name"]
        dev_label = _detect_device_label(user_agent, device_type_hint, meta.get("user"))
        now_ts = time.time()

        with _LOCK:
            store = _get_store(tid)
            return _append_transition_locked(
                store=store,
                tenant_id=tid,
                extension=ext,
                full_name=full_name,
                is_online=is_online,
                ip_address=ip_address,
                location_name=loc_name,
                device_type=dev_label,
                reason=reason,
                now_ts=now_ts,
            )
    except Exception:
        return False


def record_synthetic_transition_for_test(
    tenant_id: str,
    extension: str,
    full_name: str,
    is_online: bool,
    ip_address: str = "",
    location_name: str = "",
    device_type: str = "IP Telefon",
    reason: str = "Unreachable",
    now_ts: Optional[float] = None,
) -> bool:
    """Helper for unit/smoke verification tests without touching live AMI state."""
    ts = float(now_ts if now_ts is not None else time.time())
    with _LOCK:
        store = _get_store(tenant_id)
        return _append_transition_locked(
            store=store,
            tenant_id=_norm_tenant(tenant_id),
            extension=str(extension),
            full_name=str(full_name),
            is_online=bool(is_online),
            ip_address=str(ip_address),
            location_name=str(location_name),
            device_type=str(device_type),
            reason=str(reason),
            now_ts=ts,
        )


def sample_all_tenants_once(now_ts: Optional[float] = None) -> None:
    """
    Lightweight RAM-only snapshot across all tenants (called every 10s by background task
    and on-demand if stale). Detects silent drops/reconnects and fills the time-series slots.
    """
    ts = float(now_ts if now_ts is not None else time.time())
    slot_ts = int(ts // SLOT_SEC) * SLOT_SEC

    try:
        from backend.main import settings_db
        from backend.services.ami_manager import registered_endpoints
    except Exception:
        return

    users = settings_db.get("users") or []
    loc_map = _get_location_map(settings_db)

    by_tenant: Dict[str, List[dict]] = {}
    for u in users:
        if not _is_subscriber_user(u):
            continue
        tid = _norm_tenant(u.get("tenant_id"))
        by_tenant.setdefault(tid, []).append(u)

    if not by_tenant:
        by_tenant["tenant-default"] = []

    with _LOCK:
        for tid, t_users in by_tenant.items():
            store = _get_store(tid)
            online_cnt = 0
            total_cnt = len(t_users)

            # Evaluate each subscriber's live status
            eval_list = []
            for u in t_users:
                is_on, ip_val, ua_val = _is_user_currently_online(u, registered_endpoints)
                if is_on:
                    online_cnt += 1
                ext = str(u.get("extension") or "").strip()
                fname = str(u.get("full_name") or u.get("name") or u.get("username") or f"Dahili {ext}").strip()
                lid = str(u.get("location_id") or "").strip()
                loc_name = loc_map.get(lid) or str(u.get("department") or "").strip()
                dev_lbl = _detect_device_label(ua_val, "", u)
                eval_list.append((ext, fname, is_on, ip_val, loc_name, dev_lbl))

            offline_cnt = max(0, total_cnt - online_cnt)
            is_first_boot = len(store["slots"]) == 0
            _ensure_slot(store, slot_ts, online_cnt, offline_cnt, total_cnt)

            for ext, fname, is_on, ip_val, loc_name, dev_lbl in eval_list:
                prev = store["last_ext_state"].get(ext)
                if prev is None:
                    # Seed initial baseline silently on first boot
                    store["last_ext_state"][ext] = {
                        "online": is_on,
                        "ip": ip_val,
                        "subnet": _compute_subnet(ip_val),
                        "location": loc_name,
                        "name": fname,
                        "device_type": dev_lbl,
                        "ts": ts,
                    }
                elif bool(prev.get("online")) != bool(is_on) and not is_first_boot:
                    _append_transition_locked(
                        store=store,
                        tenant_id=tid,
                        extension=ext,
                        full_name=fname,
                        is_online=is_on,
                        ip_address=ip_val,
                        location_name=loc_name,
                        device_type=dev_lbl,
                        reason="Sync Online" if is_on else "Timeout / Offline",
                        now_ts=ts,
                        counts=(online_cnt, offline_cnt, total_cnt),
                    )
                else:
                    # Keep metadata fresh
                    if ip_val:
                        prev["ip"] = ip_val
                        prev["subnet"] = _compute_subnet(ip_val)
                    if loc_name:
                        prev["location"] = loc_name
                    prev["name"] = fname

            store["last_sample_ts"] = ts


async def _sampler_loop():
    await asyncio.sleep(2.0)
    while True:
        try:
            sample_all_tenants_once()
        except Exception as exc:
            print(f"[RegistrationTelemetry Sampler Warning]: {exc}")
        await asyncio.sleep(SLOT_SEC)


def start_registration_telemetry_sampler():
    global _SAMPLER_TASK
    try:
        if _SAMPLER_TASK is None or _SAMPLER_TASK.done():
            _SAMPLER_TASK = asyncio.create_task(_sampler_loop())
    except Exception as exc:
        print(f"[RegistrationTelemetry Startup Warning]: {exc}")


def get_registration_telemetry_snapshot(tenant_id: str, window: str = "15m", now_ts: Optional[float] = None) -> Dict[str, Any]:
    """
    Returns aggregated time-series buckets, regional mass-disconnect alerts,
    affected location/subnet breakdown, and recent live registration events for `tenant_id`.
    """
    tid = _norm_tenant(tenant_id)
    win_map = {
        "15m": (15 * 60, 20),     # 45 buckets @ 20s
        "1h":  (60 * 60, 60),     # 60 buckets @ 1m
        "6h":  (6 * 3600, 300),   # 72 buckets @ 5m
        "24h": (24 * 3600, 900),  # 96 buckets @ 15m
    }
    win_key = str(window or "15m").strip().lower()
    if win_key not in win_map:
        win_key = "15m"
    win_sec, bucket_sec = win_map[win_key]

    ts = float(now_ts if now_ts is not None else time.time())
    with _LOCK:
        st_pre = _get_store(tid)
        needs_sample = (ts - float(st_pre.get("last_sample_ts") or 0.0)) >= 8.0 and now_ts is None
    if needs_sample:
        sample_all_tenants_once(now_ts=ts)

    with _LOCK:
        store = _get_store(tid)
        slots_list = list(store["slots"])
        events_list = list(store["events"])
        ext_states = dict(store["last_ext_state"])

    # Build aligned buckets across [start_ts .. end_ts]
    end_bucket = int(ts // bucket_sec) * bucket_sec
    num_buckets = max(1, win_sec // bucket_sec)
    start_bucket = end_bucket - (num_buckets - 1) * bucket_sec

    # Current baseline counts
    cur_online = sum(1 for v in ext_states.values() if v.get("online"))
    cur_total = len(ext_states)
    cur_offline = max(0, cur_total - cur_online)
    if slots_list:
        last_sl = slots_list[-1]
        if cur_total == 0 and last_sl.get("total", 0) > 0:
            cur_online = int(last_sl.get("online") or 0)
            cur_total = int(last_sl.get("total") or 0)
            cur_offline = int(last_sl.get("offline") or 0)

    # Index raw 10s slots into aggregated buckets
    agg: Dict[int, Dict[str, Any]] = {}
    for sl in slots_list:
        st_ts = int(sl["slot_ts"])
        if st_ts < start_bucket or st_ts > end_bucket + bucket_sec:
            continue
        b_ts = (st_ts // bucket_sec) * bucket_sec
        rec = agg.get(b_ts)
        if rec is None:
            rec = {
                "online_last": int(sl.get("online") or 0),
                "online_min": int(sl.get("online") or 0),
                "offline_last": int(sl.get("offline") or 0),
                "total_last": int(sl.get("total") or 0),
                "connected": 0,
                "dropped": 0,
                "dropped_items": [],
                "connected_items": [],
            }
            agg[b_ts] = rec
        else:
            rec["online_last"] = int(sl.get("online") or 0)
            rec["online_min"] = min(rec["online_min"], int(sl.get("online") or 0))
            rec["offline_last"] = int(sl.get("offline") or 0)
            rec["total_last"] = int(sl.get("total") or 0)
        rec["connected"] += int(sl.get("connected_delta") or 0)
        rec["dropped"] += int(sl.get("dropped_delta") or 0)
        if len(rec["dropped_items"]) < 12:
            rec["dropped_items"].extend(sl.get("dropped_items") or [])
            rec["dropped_items"] = rec["dropped_items"][:12]
        if len(rec["connected_items"]) < 8:
            rec["connected_items"].extend(sl.get("connected_items") or [])
            rec["connected_items"] = rec["connected_items"][:8]

    buckets_out: List[Dict[str, Any]] = []
    # Find last known online count before start_bucket for flat carry-forward (only for slots after first recorded slot)
    first_recorded_ts = int(slots_list[0]["slot_ts"]) if slots_list else end_bucket
    carry_online = cur_online
    carry_offline = cur_offline
    carry_total = cur_total
    for sl in reversed(slots_list):
        if int(sl["slot_ts"]) <= start_bucket:
            carry_online = int(sl.get("online") or 0)
            carry_offline = int(sl.get("offline") or 0)
            carry_total = int(sl.get("total") or 0)
            break

    show_sec = win_key == "15m"
    window_connected = 0
    window_dropped = 0
    for idx in range(num_buckets):
        b_ts = start_bucket + idx * bucket_sec
        rec = agg.get(b_ts)
        has_data = rec is not None or b_ts >= (first_recorded_ts // bucket_sec) * bucket_sec
        if rec is not None:
            carry_online = rec["online_last"]
            carry_offline = rec["offline_last"]
            carry_total = rec["total_last"]
            c_del = rec["connected"]
            d_del = rec["dropped"]
            d_items = rec["dropped_items"]
            c_items = rec["connected_items"]
        else:
            c_del = 0
            d_del = 0
            d_items = []
            c_items = []

        window_connected += c_del
        window_dropped += d_del
        buckets_out.append({
            "ts": b_ts,
            "label": _fmt_tr_time(b_ts, with_seconds=show_sec),
            "full_label": _fmt_tr_datetime(b_ts),
            "has_data": has_data,
            "online": carry_online if has_data else cur_online,
            "offline": carry_offline if has_data else cur_offline,
            "total": carry_total if has_data else cur_total,
            "connected": c_del,
            "dropped": d_del,
            "dropped_items": d_items,
            "connected_items": c_items,
        })

    # Recent 5m / 15m / 2m event stats & Regional Outage Detection
    cutoff_5m = ts - 300.0
    cutoff_15m = ts - 900.0
    cutoff_outage = ts - float(OUTAGE_WINDOW_SEC)

    last_5m_conn = 0
    last_5m_drop = 0
    drops_15m_by_group: Dict[str, int] = {}
    outage_drops_by_group: Dict[str, Dict[str, Any]] = {}

    for ev in events_list:
        ev_ts = float(ev.get("ts") or 0.0)
        is_drop = ev.get("event") == "dropped"
        if ev_ts >= cutoff_5m:
            if is_drop:
                last_5m_drop += 1
            else:
                last_5m_conn += 1
        if is_drop and ev_ts >= cutoff_15m:
            gkey = ev.get("location_name") or ev.get("subnet") or "Genel Ağ"
            drops_15m_by_group[gkey] = drops_15m_by_group.get(gkey, 0) + 1
        if is_drop and ev_ts >= cutoff_outage:
            gkey = ev.get("location_name") or ev.get("subnet") or "Genel Ağ"
            grp = outage_drops_by_group.setdefault(
                gkey,
                {
                    "group_name": gkey,
                    "subnet": ev.get("subnet") or "",
                    "extensions": [],
                    "last_ts": ev_ts,
                },
            )
            ext_v = str(ev.get("extension") or "")
            if ext_v and ext_v not in grp["extensions"]:
                grp["extensions"].append(ext_v)
            if ev.get("subnet") and not grp["subnet"]:
                grp["subnet"] = ev["subnet"]
            grp["last_ts"] = max(grp["last_ts"], ev_ts)

    # Affected groups breakdown (Location or /24 / WAN IP)
    group_totals: Dict[str, Dict[str, Any]] = {}
    for ext, info in ext_states.items():
        gkey = info.get("location") or info.get("subnet") or "Tanımsız Bölge"
        g = group_totals.setdefault(
            gkey,
            {
                "group_name": gkey,
                "subnet": info.get("subnet") or "",
                "online": 0,
                "offline": 0,
                "total": 0,
                "recent_drops_15m": 0,
            },
        )
        g["total"] += 1
        if info.get("online"):
            g["online"] += 1
        else:
            g["offline"] += 1
        if info.get("subnet") and not g["subnet"]:
            g["subnet"] = info["subnet"]

    for gkey, d_cnt in drops_15m_by_group.items():
        g = group_totals.setdefault(
            gkey,
            {
                "group_name": gkey,
                "subnet": "",
                "online": 0,
                "offline": 0,
                "total": 0,
                "recent_drops_15m": 0,
            },
        )
        g["recent_drops_15m"] = d_cnt

    # Build active mass-disconnect alerts (>= 3 unique drops in 2m OR >= 40% & >= 2 drops in a branch)
    outage_alerts: List[Dict[str, Any]] = []
    for gkey, oinfo in outage_drops_by_group.items():
        drop_cnt = len(oinfo["extensions"])
        gt = group_totals.get(gkey) or {}
        grp_total = max(int(gt.get("total") or 0), drop_cnt)
        drop_ratio = (drop_cnt / grp_total) if grp_total > 0 else 0.0
        still_off = sum(1 for e in oinfo["extensions"] if not (ext_states.get(e) or {}).get("online"))
        if drop_cnt >= 3 or (grp_total >= 4 and drop_ratio >= 0.4 and drop_cnt >= 2):
            sev = "critical" if (drop_cnt >= 5 or drop_ratio >= 0.5) else "warning"
            outage_alerts.append({
                "group_name": gkey,
                "subnet": oinfo.get("subnet") or gt.get("subnet") or "",
                "dropped_count": drop_cnt,
                "still_offline_count": still_off,
                "group_total": grp_total,
                "severity": sev,
                "extensions": oinfo["extensions"][:12],
                "last_event_tr": _fmt_tr_time(oinfo["last_ts"], with_seconds=True),
                "message": (
                    f"{gkey}"
                    + (f" ({oinfo['subnet']})" if oinfo.get("subnet") and oinfo["subnet"] != gkey else "")
                    + f" — Son 2 dk'da {drop_cnt} abonenin bağlantısı koptu"
                    + (f" ({still_off} hâlâ çevrimdışı)" if still_off > 0 else " (tümü geri bağlandı)")
                ),
            })

    outage_alerts.sort(key=lambda a: (0 if a["severity"] == "critical" else 1, -a["dropped_count"]))
    alert_group_names = {a["group_name"] for a in outage_alerts}

    affected_groups: List[Dict[str, Any]] = []
    for g in group_totals.values():
        g_off = g["offline"]
        g_tot = g["total"]
        if g["group_name"] in alert_group_names:
            g_status = "outage"
        elif g["recent_drops_15m"] >= 2 or (g_tot > 0 and (g_off / g_tot) >= 0.4 and g_off >= 2):
            g_status = "degraded"
        else:
            g_status = "ok"
        affected_groups.append({**g, "status": g_status})

    affected_groups.sort(
        key=lambda x: (
            0 if x["status"] == "outage" else (1 if x["status"] == "degraded" else 2),
            -x["recent_drops_15m"],
            -x["offline"],
            -x["total"],
        )
    )

    recent_events = list(reversed(events_list[-25:]))

    return {
        "window": win_key,
        "bucket_sec": bucket_sec,
        "generated_at_tr": _fmt_tr_time(ts, with_seconds=True),
        "summary": {
            "online": cur_online,
            "offline": cur_offline,
            "total": cur_total,
            "online_pct": round((cur_online / cur_total) * 100, 1) if cur_total > 0 else 0.0,
            "window_connected": window_connected,
            "window_dropped": window_dropped,
            "last_5m_connected": last_5m_conn,
            "last_5m_dropped": last_5m_drop,
        },
        "buckets": buckets_out,
        "outage_alerts": outage_alerts,
        "affected_groups": affected_groups[:12],
        "recent_events": recent_events,
    }
