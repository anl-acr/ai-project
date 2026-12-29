import os
import re
import time
import asyncio
from typing import Optional, Tuple
from panoramisk import Manager

AMI_HOST = os.getenv("AMI_HOST", "localhost")
AMI_PORT = int(os.getenv("AMI_PORT", 5038))
AMI_USER = os.getenv("AMI_USER", "ai_backend_user")
AMI_SECRET = os.getenv("AMI_SECRET", "backend_secure_key_99")

# Registry to map uniqueid -> active Asterisk channel name
active_channels = {}
# Registry to map uniqueid -> {"channel": str, "caller": str, "exten": str, "state": "ringing"|"busy"}
channel_states = {}
# Registry to map Call UUID (call_id) -> Asterisk's internal Uniqueid (asterisk_id)
call_id_to_asterisk_id = {}
# Registry to map child Uniqueid -> master Linkedid for multi-leg bridged calls
uniqueid_to_linkedid = {}
# Registry to record the FIRST leg that initiated hangup per Linkedid / Uniqueid
first_hangup_by_id = {}
# Registry to record exact UTC timestamp when a call was bridged / answered per Linkedid / Uniqueid
answered_at_by_id = {}
# Registry of active asyncio.Queue waiters for live CallFlow Menu DTMF digits keyed by call_id
dtmf_waiters = {}
# Live Asterisk Bridge tracking for Call Flip (bridge_uniqueid -> set(channel_name))
bridge_channels = {}
channel_to_bridge = {}
# Active Yeastar-style Call Flip sessions keyed by flip_token
call_flip_sessions = {}
# CDR protection lock so hanging up OLD_CHAN during Call Flip does NOT prematurely finalize Call in DB
# Maps call_id -> {"old_channels": set[str], "new_channel": str, "peer_channel": str, "ts": float}
call_flip_protected_calls = {}
# Dual-Leg RTCP Quality Tracking (captures BOTH Dış Hat / Trunk and Agent channels)
channel_rtcp_cache = {}
rtcp_persisted_channels = set()
# Tracks the real Asterisk agent device channel (e.g. PJSIP/Wp6Vy9D3-...) per call_id for reliable Kullanılan Cihaz detection
call_agent_channel_by_id = {}


def _remember_call_agent_channel(ch_s: str, uniqueid: str = "", linkedid: str = ""):
    if not ch_s or ch_s.lower().startswith("local/"):
        return
    ch_ext = _extract_ext_from_channel(ch_s)
    if not ch_ext:
        return
    cid = _resolve_call_id_for_channel_ids(uniqueid, linkedid)
    if not cid:
        return
    if len(call_agent_channel_by_id) > 1000:
        for _ok in list(call_agent_channel_by_id.keys())[:250]:
            call_agent_channel_by_id.pop(_ok, None)
    call_agent_channel_by_id[cid] = ch_s


def _resolve_call_id_for_channel_ids(uniqueid: str = "", linkedid: str = "") -> str:
    uid_s = str(uniqueid or "").strip()
    lid_s = str(linkedid or "").strip() or uniqueid_to_linkedid.get(uid_s, "")
    for cid, ast_id in list(call_id_to_asterisk_id.items()):
        ast_s = str(ast_id or "").strip()
        if not ast_s:
            continue
        if (lid_s and ast_s == lid_s) or (uid_s and ast_s == uid_s):
            return str(cid)
    return ""


async def _capture_channel_rtpqos_and_persist(
    channel_name: str,
    uniqueid: str = "",
    linkedid: str = "",
    fallback_cache: dict = None,
):
    """Queries Asterisk CHANNEL(rtpqos,audio,all) + remote_addr for a bridged SIP/PJSIP channel and persists its leg quality."""
    ch_s = str(channel_name or "").strip()
    if not ch_s or ch_s.lower().startswith("local/"):
        return
    if ch_s in rtcp_persisted_channels:
        return
    rtcp_persisted_channels.add(ch_s)
    if len(rtcp_persisted_channels) > 1000:
        for _old in list(rtcp_persisted_channels)[:300]:
            rtcp_persisted_channels.discard(_old)

    rtpqos_str = ""
    remote_ip = ""
    call_uuid = _resolve_call_id_for_channel_ids(uniqueid, linkedid)

    try:
        mgr = await get_ami_manager()
        if mgr and fallback_cache is None:
            r_qos = await mgr.send_action({"Action": "Getvar", "Channel": ch_s, "Variable": "CHANNEL(rtpqos,audio,all)"})
            if hasattr(r_qos, "get") and str(r_qos.get("Response") or "").lower() == "success":
                rtpqos_str = str(r_qos.get("Value") or "").strip()
            r_ip = await mgr.send_action({"Action": "Getvar", "Channel": ch_s, "Variable": "CHANNEL(pjsip,remote_addr)"})
            if hasattr(r_ip, "get") and str(r_ip.get("Response") or "").lower() == "success":
                remote_ip = str(r_ip.get("Value") or "").strip()
            if not call_uuid:
                r_cid = await mgr.send_action({"Action": "Getvar", "Channel": ch_s, "Variable": "CALL_UUID"})
                if hasattr(r_cid, "get") and str(r_cid.get("Response") or "").lower() == "success":
                    call_uuid = str(r_cid.get("Value") or "").strip()
    except Exception:
        pass

    cached = fallback_cache if isinstance(fallback_cache, dict) else channel_rtcp_cache.get(ch_s)
    if (not rtpqos_str or "=" not in rtpqos_str) and isinstance(cached, dict):
        # Synthesize Asterisk-compatible rtpqos string from AMI RTCPReceived/RTCPSent cache
        rx_c = int(cached.get("rxcount") or 0)
        tx_c = int(cached.get("txcount") or 0)
        if (rx_c + tx_c) >= 10:
            rtpqos_str = (
                f"rxcount={rx_c};txcount={tx_c};"
                f"rxjitter={float(cached.get('rxjitter') or 0.0):.6f};"
                f"txjitter={float(cached.get('txjitter') or 0.0):.6f};"
                f"rtt={float(cached.get('rtt') or 0.0):.6f};"
                f"lp={int(cached.get('lp') or 0)};rlp={int(cached.get('rlp') or 0)}"
            )
    if not remote_ip and isinstance(cached, dict):
        remote_ip = str(cached.get("remote_ip") or "").strip()

    if not rtpqos_str or "=" not in rtpqos_str:
        return

    # Strip port if remote_ip is IP:PORT
    if remote_ip and ":" in remote_ip and not remote_ip.startswith("["):
        remote_ip = remote_ip.split(":", 1)[0].strip()

    # Fallback: resolve call_uuid from DB if AMI map missed it (e.g. recent active call for this extension)
    ch_ext = _extract_ext_from_channel(ch_s)
    db_call_info = {}
    try:
        from backend.database.db import AsyncSessionLocal
        from backend.database.models import Call
        from sqlalchemy import select, or_
        import datetime
        async with AsyncSessionLocal() as db:
            db_call = None
            if call_uuid:
                db_call = await db.get(Call, call_uuid)
            if not db_call and ch_ext:
                cutoff = datetime.datetime.utcnow() - datetime.timedelta(seconds=90)
                stmt = (
                    select(Call)
                    .where(
                        Call.start_time >= cutoff,
                        or_(Call.caller_number == ch_ext, Call.callee_number == ch_ext),
                    )
                    .order_by(Call.start_time.desc())
                    .limit(1)
                )
                db_call = (await db.execute(stmt)).scalars().first()
            if db_call:
                call_uuid = str(db_call.id)
                # Persist Kullanılan Cihaz (device_info) from real bridged agent channel if missing on Call record
                if ch_ext:
                    try:
                        from backend.main import _resolve_call_device_info_from_channel
                        from sqlalchemy.orm.attributes import flag_modified
                        cur_td = db_call.transfer_details if isinstance(db_call.transfer_details, dict) else {}
                        if not cur_td.get("device_info"):
                            dev_inf = _resolve_call_device_info_from_channel(ch_s, ext_hint=ch_ext)
                            if dev_inf:
                                cur_td = dict(cur_td)
                                cur_td["device_info"] = dev_inf
                                db_call.transfer_details = cur_td
                                flag_modified(db_call, "transfer_details")
                                await db.commit()
                    except Exception:
                        pass
                db_call_info = {
                    "trunk_name": str(db_call.trunk_name or "").strip(),
                    "agent_name": str(db_call.agent_name or "").strip(),
                    "caller": str(db_call.caller_number or "").strip(),
                    "callee": str(db_call.callee_number or "").strip(),
                    "tenant_id": str(getattr(db_call, "tenant_id", None) or "tenant-default"),
                    "talk_sec": int(db_call.talk_duration or 0),
                }
    except Exception:
        pass

    if not call_uuid:
        return

    try:
        from backend.services.advanced_reports_service import record_asterisk_rtcp_quality
        c_caller = db_call_info.get("caller", "")
        c_callee = db_call_info.get("callee", "")
        eff_ext = ch_ext or (c_caller if (c_caller.isdigit() and len(c_caller) <= 6) else (c_callee if (c_callee.isdigit() and len(c_callee) <= 6) else "-"))
        eff_rem = c_callee if eff_ext == c_caller else c_caller
        eff_dir = "outbound" if eff_ext == c_caller else "inbound"
        await record_asterisk_rtcp_quality(
            call_id=call_uuid,
            rtpqos_str=rtpqos_str,
            remote_ip=remote_ip,
            trunk_name=db_call_info.get("trunk_name", ""),
            extension=eff_ext,
            agent_name=db_call_info.get("agent_name", ""),
            remote_number=eff_rem,
            direction=eff_dir,
            tenant_id=db_call_info.get("tenant_id", "tenant-default"),
            talk_sec=db_call_info.get("talk_sec", 0),
            channel_name=ch_s,
        )
    except Exception as e_rt:
        print(f"[AMI Dual-Leg RTCP Persist Warning]: {e_rt}")


def register_dtmf_waiter(call_id: str) -> asyncio.Queue:
    cid_s = str(call_id or "").strip()
    q = asyncio.Queue()
    if cid_s:
        dtmf_waiters[cid_s] = q
    return q


def unregister_dtmf_waiter(call_id: str):
    cid_s = str(call_id or "").strip()
    if cid_s:
        dtmf_waiters.pop(cid_s, None)


def _record_call_answered(uniqueid: str, linkedid: str, overwrite: bool = False):
    import datetime
    uid_s = str(uniqueid or "").strip()
    lid_s = str(linkedid or "").strip() or uniqueid_to_linkedid.get(uid_s, "") or uid_s
    now_utc = datetime.datetime.utcnow()
    if len(answered_at_by_id) > 800:
        for old_k in list(answered_at_by_id.keys())[:200]:
            answered_at_by_id.pop(old_k, None)
    if lid_s and (overwrite or lid_s not in answered_at_by_id):
        answered_at_by_id[lid_s] = now_utc
    if uid_s and (overwrite or uid_s not in answered_at_by_id):
        answered_at_by_id[uid_s] = now_utc


def resolve_call_answered_at(call_id: str):
    """Returns exact UTC datetime when the call was answered/bridged according to AMI events, or None."""
    cid_s = str(call_id or "").strip()
    ast_id = str(call_id_to_asterisk_id.get(cid_s) or "").strip()
    for lookup_key in (ast_id, cid_s):
        if lookup_key and lookup_key in answered_at_by_id:
            return answered_at_by_id[lookup_key]
    return None


def _record_first_hangup(uniqueid: str, linkedid: str, channel: str, caller: str = "", cause: str = ""):
    ch = str(channel or "").strip()
    if not ch:
        return
    # Skip internal Local/ helper legs if not informative
    if ch.lower().startswith("local/"):
        return
    uid_s = str(uniqueid or "").strip()
    lid_s = str(linkedid or "").strip() or uniqueid_to_linkedid.get(uid_s, "") or uid_s
    info = {
        "channel": ch,
        "caller": str(caller or "").strip(),
        "cause": str(cause or "").strip(),
    }
    if len(first_hangup_by_id) > 800:
        # Evict oldest ~200 entries to bound memory
        for old_k in list(first_hangup_by_id.keys())[:200]:
            first_hangup_by_id.pop(old_k, None)
    if lid_s and lid_s not in first_hangup_by_id:
        first_hangup_by_id[lid_s] = info
    if uid_s and uid_s not in first_hangup_by_id:
        first_hangup_by_id[uid_s] = info


def _resolve_sip_peer_to_ext(peer_name: str, channel_tech: str = "") -> str:
    """
    Maps a PJSIP / chan_sip / chan_sccp endpoint / AOR name (either numeric extension '1001' or user's SIP hardware username 'Ab8kP2x9')
    to the subscriber's canonical extension ('1001'), honoring active Hot-Desk sessions FIRST.
    Returns '' if peer is a trunk or unknown.
    """
    p = str(peer_name or "").strip()
    if not p:
        return ""
    tech_up = str(channel_tech or "").strip().upper()
    # 0. Active Hot-Desk session override FIRST (even when peer is numeric like SCCP/1000 or SIP/1000!)
    try:
        from backend.main import settings_db
        hd_sessions = settings_db.get("hotdesk_sessions") or {}
        if isinstance(hd_sessions, dict) and hd_sessions:
            p_low = p.lower()
            cand_keys = []
            if tech_up in ("SCCP", "SIP"):
                cand_keys.append(f"{tech_up.lower()}/{p_low}")
            cand_keys.append(p_low)
            for ck in cand_keys:
                for hd_dev, hd_info in hd_sessions.items():
                    if str(hd_dev or "").strip().lower() == ck and isinstance(hd_info, dict):
                        if "/" not in ck and tech_up in ("SCCP", "SIP"):
                            sess_drv = str(hd_info.get("device_driver") or "").strip().lower()
                            exp_drv = "sccp" if tech_up == "SCCP" else "chan_sip"
                            if sess_drv and sess_drv != exp_drv:
                                continue
                        hd_ext = str(hd_info.get("extension") or "").strip()
                        if hd_ext:
                            return hd_ext
    except Exception:
        pass
    if p.isdigit() and len(p) <= 6:
        return p
    if p.lower().endswith("_web") and p[:-4].isdigit() and len(p[:-4]) <= 6:
        return p[:-4]
    if p.lower().endswith("_desk") and p[:-5].isdigit() and len(p[:-5]) <= 6:
        return p[:-5]
    try:
        from backend.main import settings_db
        from backend.services.autoprovision_service import resolve_user_sip_username, resolve_user_webphone_sip_username
        p_low = p.lower()
        if resolve_user_webphone_sip_username("1000", "").lower() == p_low or resolve_user_sip_username("1000", "").lower() == p_low:
            return "1000"
        for u in settings_db.get("users", []) or []:
            if not isinstance(u, dict):
                continue
            u_ext = str(u.get("extension") or "").strip()
            if not u_ext:
                continue
            u_sip = resolve_user_sip_username(u_ext, u.get("sip_username") or "")
            u_web_sip = resolve_user_webphone_sip_username(u_ext, "")
            if (
                u_sip.lower() == p_low
                or u_web_sip.lower() == p_low
                or str(u.get("sip_username") or "").strip().lower() == p_low
            ):
                return u_ext
            for sdev in (u.get("sip_devices") or []):
                if isinstance(sdev, dict) and str(sdev.get("sip_username") or "").strip().lower() == p_low:
                    return u_ext
        for d in settings_db.get("autoprovision", []) or []:
            if isinstance(d, dict) and str(d.get("sip_username") or "").strip().lower() == p_low:
                d_ext = str(d.get("extension") or "").strip()
                if d_ext:
                    return d_ext
        # Fallback to PostgreSQL SystemUser (catches SIP usernames / sip_devices not synced to settings.json)
        try:
            from backend.database.config import SyncSessionLocal
            from backend.database.models import SystemUser
            import json as _json_ami
            with SyncSessionLocal() as _s_ami:
                for row_u in _s_ami.query(SystemUser).all():
                    r_ext = str(getattr(row_u, "extension", "") or "").strip()
                    if not r_ext:
                        continue
                    r_su = str(getattr(row_u, "sip_username", "") or "").strip()
                    r_tid = str(getattr(row_u, "tenant_id", "tenant-default") or "tenant-default").strip()
                    if (
                        r_su.lower() == p_low
                        or resolve_user_sip_username(r_ext, r_su, tenant_id=r_tid).lower() == p_low
                        or resolve_user_webphone_sip_username(r_ext, "", tenant_id=r_tid).lower() == p_low
                    ):
                        return r_ext
                    r_devs = getattr(row_u, "sip_devices", None) or []
                    if isinstance(r_devs, str):
                        try:
                            r_devs = _json_ami.loads(r_devs)
                        except Exception:
                            r_devs = []
                    if isinstance(r_devs, list):
                        for sd in r_devs:
                            if isinstance(sd, dict) and str(sd.get("sip_username") or "").strip().lower() == p_low:
                                return r_ext
        except Exception:
            pass
    except Exception:
        pass
    return ""


def _resolve_chan_sip_peer_keys(peer_name: str) -> list:
    """
    Resolves collision-free `registered_endpoints` keys for a `chan_sip` peer (e.g. Cisco 3905).
    Because the 1st `chan_sip` peer for an extension is named `[<ext>]` (e.g. `[1000]`) so the
    Cisco LCD displays `1000`, storing bare `"1000"` would collide with Web Phone presence.
    Instead, returns:
      - `f"SIP/{peer_name}"` (always, dedicated chan_sip namespace)
      - the matching device's `sip_username` (e.g. `"XT6AoiKP"`), resolved from
        `/etc/asterisk/sip_custom.conf` comment `contact=<sip_username>` or `settings_db`,
      - `peer_name` itself ONLY when `peer_name` is NOT a short numeric extension (e.g. 2nd Cisco peer `[Abc12345]`).
    """
    import re
    p = str(peer_name or "").strip()
    if not p:
        return []
    keys = [f"SIP/{p}"]
    if not (p.isdigit() and len(p) <= 6):
        if p not in keys:
            keys.append(p)

    # 1. Exact lookup from /etc/asterisk/sip_custom.conf comment header:
    #    ; --- CISCO / chan_sip DEVICE: Cisco 3905 (1000 | contact=XT6AoiKP) ---
    #    [1000]
    try:
        for cfg_path in ("/etc/asterisk/sip_custom.conf", os.path.join(os.path.dirname(os.path.dirname(__file__)), "asterisk_config", "sip_custom.conf")):
            if not os.path.isfile(cfg_path):
                continue
            with open(cfg_path, "r", encoding="utf-8", errors="ignore") as _f_cs:
                lines_cs = _f_cs.readlines()
            last_contact = ""
            for ln in lines_cs:
                s_ln = ln.strip()
                if s_ln.startswith(";"):
                    m_c = re.search(r"contact=([A-Za-z0-9_.-]+)", s_ln)
                    if m_c:
                        last_contact = m_c.group(1).strip()
                elif s_ln.startswith("[") and s_ln.endswith("]"):
                    sec_nm = s_ln[1:-1].strip()
                    if sec_nm.lower() == p.lower():
                        if last_contact and last_contact not in keys and not (last_contact.isdigit() and len(last_contact) <= 6):
                            keys.append(last_contact)
                        break
                    last_contact = ""
            if len(keys) > 1:
                return keys
    except Exception:
        pass

    # 2. Fallback lookup from settings_db users -> sip_devices with chan_sip driver
    try:
        from backend.main import settings_db
        from backend.services.autoprovision_service import normalize_user_sip_devices
        p_low = p.lower()
        for u in (settings_db.get("users", []) or []):
            if not isinstance(u, dict):
                continue
            u_ext = str(u.get("extension") or "").strip()
            devs = normalize_user_sip_devices(
                u,
                settings_db.get("autoprovision", []),
                settings_db.get("user_deskphone_configs", {}),
            )
            seen_first_csip = False
            for sd in devs:
                if not isinstance(sd, dict) or sd.get("is_active") is False:
                    continue
                drv = str(sd.get("sip_driver") or "pjsip").strip().lower()
                if drv not in ("chan_sip", "sip", "cisco_sip"):
                    continue
                d_su = str(sd.get("sip_username") or "").strip()
                csip_id = u_ext if (u_ext and not seen_first_csip) else d_su
                seen_first_csip = True
                if csip_id.lower() == p_low or (d_su and d_su.lower() == p_low):
                    if d_su and d_su not in keys and not (d_su.isdigit() and len(d_su) <= 6):
                        keys.append(d_su)
                    return keys
    except Exception:
        pass

    return keys


def _extract_chan_sip_peer_live_info(ast_bin: str, peer_name: str, fallback_ip: str = "") -> tuple:
    """
    Runs `asterisk -rx 'sip show peer <peer_name>'` and extracts:
      (best_ip, user_agent)
    Prioritizes Kamailio `Path` (`received=sip:<REAL_IP>`) and `Reg. Contact` over WireGuard relay IP `10.200.0.1`.
    """
    import re
    import subprocess
    best_ip = str(fallback_ip or "").strip()
    ua_val = ""
    try:
        r_p = subprocess.run([ast_bin, "-rx", f"sip show peer {peer_name}"], capture_output=True, text=True, timeout=1.5)
        out = r_p.stdout or ""
        if r_p.returncode == 0 and out:
            m_ua = re.search(r"(?mi)^\s*Useragent\s*:\s*(.+)$", out)
            if m_ua and m_ua.group(1).strip():
                ua_val = m_ua.group(1).strip()
            m_path = re.search(r"(?mi)^\s*(?:SIP\s+)?Path\s*:\s*(.+)$", out)
            m_rc = re.search(r"(?mi)^\s*Reg\.\s*Contact\s*:\s*(.+)$", out)
            m_addr = re.search(r"(?mi)^\s*Addr->IP\s*:\s*(.+)$", out)
            cand_ip = _extract_real_sip_ip(
                uri=m_rc.group(1).strip() if m_rc else "",
                path=m_path.group(1).strip() if m_path else "",
                via_addr=m_addr.group(1).strip() if m_addr else best_ip,
            )
            if cand_ip and cand_ip not in ("127.0.0.1", "0.0.0.0"):
                # Prefer non-relay IP over 10.200.0.1
                if cand_ip != "10.200.0.1" or not best_ip:
                    best_ip = cand_ip
    except Exception:
        pass
    return best_ip, ua_val


def _extract_ext_from_channel(chan_name: str) -> str:
    import re
    ch = str(chan_name or "").strip()
    m = re.match(r"^(PJSIP|SIP|SCCP|IAX2)/([^-\;@/]+)", ch, re.IGNORECASE)
    if not m:
        return ""
    return _resolve_sip_peer_to_ext(m.group(2).strip(), channel_tech=m.group(1).strip())


def _get_ext_channel_prefixes(ext_s: str) -> list:
    ext_low = ext_s.lower()
    prefixes = [f"pjsip/{ext_low}-"]
    try:
        from backend.main import settings_db
        from backend.services.autoprovision_service import resolve_user_sip_username, resolve_user_webphone_sip_username
        hd_sessions = settings_db.get("hotdesk_sessions") or {}
        hijacked_elsewhere = set()
        if isinstance(hd_sessions, dict):
            for hd_dev, hd_info in hd_sessions.items():
                hd_dev_low = str(hd_dev or "").strip().lower()
                if not hd_dev_low or not isinstance(hd_info, dict):
                    continue
                hd_ext = str(hd_info.get("extension") or "").strip()
                if hd_ext == ext_s:
                    if hd_dev_low.startswith(("sccp/", "sip/", "pjsip/")):
                        pfx_cands = (f"{hd_dev_low}-",)
                    else:
                        pfx_cands = (f"pjsip/{hd_dev_low}-", f"sip/{hd_dev_low}-")
                    for pfx_cand in pfx_cands:
                        if pfx_cand not in prefixes:
                            prefixes.append(pfx_cand)
                elif hd_ext:
                    hijacked_elsewhere.add(hd_dev_low)
        if f"sip/{ext_low}" not in hijacked_elsewhere and f"sip/{ext_low}-" not in prefixes:
            prefixes.append(f"sip/{ext_low}-")
        if f"sccp/{ext_low}" not in hijacked_elsewhere and f"sccp/{ext_low}-" not in prefixes:
            prefixes.append(f"sccp/{ext_low}-")
        def_web_sip = resolve_user_webphone_sip_username(ext_s, "")
        if def_web_sip and f"pjsip/{def_web_sip.lower()}-" not in prefixes:
            prefixes.append(f"pjsip/{def_web_sip.lower()}-")
            prefixes.append(f"sip/{def_web_sip.lower()}-")
        for u in settings_db.get("users", []) or []:
            if isinstance(u, dict) and str(u.get("extension") or "").strip() == ext_s:
                u_sip = resolve_user_sip_username(ext_s, u.get("sip_username") or "")
                if u_sip and u_sip.lower() not in hijacked_elsewhere and f"pjsip/{u_sip.lower()}-" not in prefixes:
                    prefixes.append(f"pjsip/{u_sip.lower()}-")
                    prefixes.append(f"sip/{u_sip.lower()}-")
                raw_sip = str(u.get("sip_username") or "").strip()
                if raw_sip and raw_sip.lower() not in hijacked_elsewhere and f"pjsip/{raw_sip.lower()}-" not in prefixes:
                    prefixes.append(f"pjsip/{raw_sip.lower()}-")
                for sdev in (u.get("sip_devices") or []):
                    if isinstance(sdev, dict):
                        d_su = str(sdev.get("sip_username") or "").strip().lower()
                        if d_su and (d_su in hijacked_elsewhere or f"sip/{d_su}" in hijacked_elsewhere or f"sccp/{d_su}" in hijacked_elsewhere):
                            continue
                        if d_su and f"pjsip/{d_su}-" not in prefixes:
                            prefixes.append(f"pjsip/{d_su}-")
                            prefixes.append(f"sip/{d_su}-")
                break
    except Exception:
        if f"sip/{ext_low}-" not in prefixes:
            prefixes.append(f"sip/{ext_low}-")
        if f"sccp/{ext_low}-" not in prefixes:
            prefixes.append(f"sccp/{ext_low}-")
    return prefixes


def classify_hangup_channel(chan_name: str, caller_num: str = "", callee_num: str = "") -> str:
    """
    Classifies an Asterisk channel string (e.g. 'PJSIP/1000-0000001a', 'PJSIP/Ab8kP2x9-0000001a', or 'PJSIP/Operator_Trunk-0000001b')
    into an ended_by identifier:
      - 'ext:<ext>' for internal SIP/PJSIP subscriber extensions (e.g. 'ext:1000')
      - 'ai' for AudioSocket / AI channels
      - 'customer' for external SIP trunk legs
      - '' if unknown
    """
    import re
    ch = str(chan_name or "").strip()
    if not ch:
        return ""
    if ch.lower().startswith("audiosocket/"):
        return "ai"
    m = re.match(r"^(?:PJSIP|SIP|SCCP|IAX2)/([^-\;@/]+)", ch, re.IGNORECASE)
    if not m:
        return ""
    peer = m.group(1).strip()
    if not peer:
        return ""
    if peer.lower() == "ai":
        return "ai"
    mapped_ext = _resolve_sip_peer_to_ext(peer)
    if mapped_ext:
        return f"ext:{mapped_ext}"
    # Otherwise peer is a SIP Trunk name or DID (e.g. Operator_Trunk, 908503607390, Ikon_Trunk) -> remote/customer side hung up
    return "customer"


def resolve_hangup_initiator(call_id: str, caller_num: str = "", callee_num: str = "", hangupsource_chan: str = "") -> str:
    """Resolves who terminated the call using dialplan CHANNEL(hangupsource) or AMI first-hangup tracking."""
    if hangupsource_chan:
        classified = classify_hangup_channel(hangupsource_chan, caller_num, callee_num)
        if classified:
            return classified
    ast_id = str(call_id_to_asterisk_id.get(str(call_id or "").strip()) or "").strip()
    for lookup_key in (ast_id, str(call_id or "").strip()):
        if lookup_key and lookup_key in first_hangup_by_id:
            ch = first_hangup_by_id[lookup_key].get("channel") or ""
            classified = classify_hangup_channel(ch, caller_num, callee_num)
            if classified:
                return classified
    return ""


def parse_browser_and_os_from_ua(user_agent: str, client_browser: str = "", client_os: str = "") -> tuple[str, str]:
    """
    Extracts clean, versionless Browser and OS names (e.g., ('Chrome', 'macOS'), ('Edge', 'Windows')).
    """
    b_in = str(client_browser or "").strip()
    o_in = str(client_os or "").strip()
    if b_in and o_in:
        return (b_in, o_in)

    ua = str(user_agent or "").strip()
    ua_l = ua.lower()

    # 1. Detect OS (no version numbers)
    os_name = o_in
    if not os_name and ua_l:
        if "iphone" in ua_l or "ipad" in ua_l or "ipod" in ua_l:
            os_name = "iOS"
        elif "android" in ua_l:
            os_name = "Android"
        elif "windows" in ua_l:
            os_name = "Windows"
        elif "mac os x" in ua_l or "macintosh" in ua_l:
            os_name = "macOS"
        elif "cros" in ua_l:
            os_name = "ChromeOS"
        elif "linux" in ua_l or "ubuntu" in ua_l:
            os_name = "Linux"

    # 2. Detect Browser (no version numbers)
    browser_name = b_in
    if not browser_name and ua_l:
        if "edg/" in ua_l or "edga/" in ua_l or "edgios/" in ua_l:
            browser_name = "Edge"
        elif "opr/" in ua_l or "opera" in ua_l:
            browser_name = "Opera"
        elif "yabrowser" in ua_l:
            browser_name = "Yandex"
        elif "samsungbrowser" in ua_l:
            browser_name = "Samsung Internet"
        elif "firefox/" in ua_l or "fxios/" in ua_l:
            browser_name = "Firefox"
        elif "chrome/" in ua_l or "crios/" in ua_l or "chromium" in ua_l:
            browser_name = "Chrome"
        elif "safari/" in ua_l:
            browser_name = "Safari"

    return (browser_name, os_name)


def _extract_real_sip_ip(uri: str = "", path: str = "", via_addr: str = "") -> str:
    """
    Extracts the real deskphone/client IP address from Asterisk PJSIP/SIP contact info.
    Prioritizes Kamailio SIP Edge `Path: <...;received=sip:<REAL_IP>:...>` over WireGuard relay IP (10.200.0.1).
    """
    import re
    p_s = str(path or "").strip()
    if p_s:
        m_rcv = re.search(r"received=sips?:(?:\[)?((?:\d{1,3}\.){3}\d{1,3})", p_s, re.IGNORECASE)
        if m_rcv and m_rcv.group(1) not in ("127.0.0.1", "0.0.0.0", "10.200.0.1"):
            return m_rcv.group(1)
    v_s = str(via_addr or "").strip()
    if v_s:
        m_via = re.search(r"\b((?:\d{1,3}\.){3}\d{1,3})\b", v_s)
        if m_via and m_via.group(1) not in ("127.0.0.1", "0.0.0.0", "10.200.0.1"):
            return m_via.group(1)
    u_s = str(uri or "").strip()
    if u_s:
        m_uri = re.search(r"\b((?:\d{1,3}\.){3}\d{1,3})\b", u_s)
        if m_uri and m_uri.group(1) not in ("127.0.0.1", "0.0.0.0"):
            return m_uri.group(1)
    return ""


def format_sip_device_brand_model(user_agent: str = "", brand: str = "", model: str = "") -> str:
    """
    Formats a SIP User-Agent string (e.g. 'Yealink SIP-T42S 66.86.0.160' or 'Cisco/SPA504G-7.5.5')
    into a clean Brand + Model display string, falling back to configured brand/model.
    """
    import re
    ua = str(user_agent or "").strip()
    if ua and ua.lower() not in ("unknown", "none", "cisco/chan_sip"):
        # Strip trailing long dotted firmware versions like ' 66.86.0.160' or '-7.5.5' or '/2.4.12.3'
        cleaned = re.sub(r"[\s/\-]+[vV]?\d+\.\d+(?:\.\d+){1,4}.*$", "", ua).strip()
        cleaned = re.sub(r"[/]+", " ", cleaned).strip()
        cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
        if cleaned and len(cleaned) >= 3:
            return cleaned[:42]
        return ua[:42]
    b_s = str(brand or "").strip()
    m_s = str(model or "").strip()
    if b_s and m_s and b_s.lower() in m_s.lower():
        return m_s[:42]
    joined = " ".join([x for x in (b_s, m_s) if x]).strip()
    return joined[:42]


class RegisteredEndpointsDict(dict):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._meta = {}
        self._ip_meta = {}

    def add(self, key, ip="", browser="", os_name="", device_key="", user_agent=""):
        k = str(key)
        ip_s = str(ip or "").strip()
        existing = self.get(k, "")
        weak_ips = ("", "127.0.0.1", "::1", "localhost", "10.200.0.1")
        if not (ip_s in weak_ips and existing and existing not in weak_ips):
            self[k] = ip_s
        eff_ip = self.get(k, "") or ip_s
        if browser or os_name or device_key or user_agent:
            cur_m = self._meta.get(k) or {}
            new_ua = str(user_agent or "").strip()
            old_ua = str(cur_m.get("user_agent") or "").strip()
            # Prefer specific SIP User-Agent over generic fallback tag
            best_ua = new_ua if (new_ua and (new_ua.lower() != "cisco/chan_sip" or not old_ua)) else old_ua
            meta_entry = {
                "browser": str(browser or cur_m.get("browser") or "").strip(),
                "os": str(os_name or cur_m.get("os") or "").strip(),
                "device_key": str(device_key or cur_m.get("device_key") or "").strip().upper(),
                "user_agent": best_ua,
            }
            self._meta[k] = meta_entry
            if eff_ip and eff_ip not in weak_ips and (browser or os_name or device_key):
                self._ip_meta[eff_ip] = dict(meta_entry)

    def record_meta(self, keys=None, ip="", browser="", os_name="", device_key=""):
        b_s = str(browser or "").strip()
        o_s = str(os_name or "").strip()
        dk_s = str(device_key or "").strip().upper()
        if not b_s and not o_s and not dk_s:
            return
        ip_s = str(ip or "").strip()
        if ip_s and ip_s not in ("", "127.0.0.1", "::1", "localhost"):
            cur_ip_m = self._ip_meta.get(ip_s) or {}
            self._ip_meta[ip_s] = {
                "browser": b_s or str(cur_ip_m.get("browser") or "").strip(),
                "os": o_s or str(cur_ip_m.get("os") or "").strip(),
                "device_key": dk_s or str(cur_ip_m.get("device_key") or "").strip().upper(),
            }
        for raw_k in (keys or []):
            k = str(raw_k or "").strip()
            if not k or k in ("undefined", "null", "None"):
                continue
            cur_m = self._meta.get(k) or {}
            self._meta[k] = {
                "browser": b_s or str(cur_m.get("browser") or "").strip(),
                "os": o_s or str(cur_m.get("os") or "").strip(),
                "device_key": dk_s or str(cur_m.get("device_key") or "").strip().upper(),
            }
            bound_ip = self.get(k, "")
            if bound_ip and bound_ip not in ("", "127.0.0.1", "::1", "localhost"):
                self._ip_meta[bound_ip] = dict(self._meta[k])

    def discard(self, key):
        k = str(key)
        self.pop(k, None)
        self._meta.pop(k, None)

    def get_ip(self, key):
        return self.get(str(key), "")

    def get_meta(self, key="", ip="") -> dict:
        k = str(key or "").strip()
        if k:
            direct = self._meta.get(k)
            if direct and (direct.get("browser") or direct.get("os") or direct.get("user_agent")):
                return direct
            k_ip = self.get(k, "")
            if k_ip and k_ip in self._ip_meta:
                return self._ip_meta[k_ip]
        ip_s = str(ip or "").strip()
        if ip_s and ip_s in self._ip_meta:
            return self._ip_meta[ip_s]
        return {}

registered_endpoints = RegisteredEndpointsDict()
manager_instance = None

def get_extension_call_state(ext: str):
    """Returns 'busy' if the extension is in an active/Up channel, 'ringing' if ringing, or None."""
    ext_s = str(ext or "").strip()
    if not ext_s:
        return None
    found_ringing = False
    prefixes = tuple(_get_ext_channel_prefixes(ext_s))
    for uid, info in list(channel_states.items()):
        ch_lower = str(info.get("channel") or "").lower()
        caller_s = str(info.get("caller") or "").strip()
        exten_s = str(info.get("exten") or "").strip()
        st = info.get("state") or "ringing"
        if ch_lower.startswith(prefixes) or caller_s == ext_s or exten_s == ext_s:
            if st == "busy":
                return "busy"
            # If this extension is the caller initiating an outbound/internal call, its state is busy
            if caller_s == ext_s and exten_s and exten_s != ext_s:
                return "busy"
            found_ringing = True
    if found_ringing:
        return "ringing"
    for uid, ch in list(active_channels.items()):
        ch_lower = str(ch or "").lower()
        if ch_lower.startswith(prefixes):
            return "busy"
    return None


def get_extension_ringing_info(ext: str):
    """Returns {'ringing_ext': ext, 'caller_number': caller, 'connected_number': conn, 'linkedid': lid, 'channel': ch} if ext is currently ringing in AMI channel_states."""
    ext_s = str(ext or "").strip()
    if not ext_s:
        return None
    prefixes = tuple(_get_ext_channel_prefixes(ext_s))
    ringing_match = None
    for uid, info in list(channel_states.items()):
        ch = str(info.get("channel") or "")
        ch_lower = ch.lower()
        caller_s = str(info.get("caller") or "").strip()
        conn_s = str(info.get("connected_num") or "").strip()
        exten_s = str(info.get("exten") or "").strip()
        lid_s = str(info.get("linkedid") or uniqueid_to_linkedid.get(str(uid)) or "").strip()
        st = info.get("state") or "ringing"
        if ch_lower.startswith(prefixes) or exten_s == ext_s:
            if st == "busy":
                return None
            caller_mapped = _resolve_sip_peer_to_ext(caller_s) or caller_s
            conn_mapped = _resolve_sip_peer_to_ext(conn_s) or conn_s
            effective_caller = caller_s
            if not effective_caller or caller_mapped == ext_s:
                effective_caller = conn_mapped if (conn_mapped and conn_mapped != ext_s) else ""
            elif caller_mapped and caller_mapped != ext_s and caller_mapped.isdigit():
                effective_caller = caller_mapped
            if caller_mapped != ext_s or (conn_mapped and conn_mapped != ext_s):
                ringing_match = {
                    "ringing_ext": ext_s,
                    "caller_number": effective_caller,
                    "connected_number": conn_mapped,
                    "linkedid": lid_s,
                    "channel": ch
                }
    return ringing_match


async def find_ringing_channel_for_extension(target_ext: str, exclude_channel: str = "") -> str:
    """Finds the exact ringing PJSIP/SIP channel name for target_ext to use with Asterisk PickupChan()."""
    ext_s = str(target_ext or "").strip()
    excl_s = str(exclude_channel or "").strip().lower()
    if not ext_s:
        return ""
    prefixes = tuple(_get_ext_channel_prefixes(ext_s))

    for uid, info in list(channel_states.items()):
        ch = str(info.get("channel") or "").strip()
        if ch and ch.lower() != excl_s and ch.lower().startswith(prefixes):
            if info.get("state") != "busy":
                return ch

    manager = await get_ami_manager()
    if manager:
        try:
            res = await manager.send_action({"Action": "CoreShowChannels"})
            for r in _iter_ami_responses(res):
                if not hasattr(r, "get"):
                    continue
                ch = str(r.get("Channel") or "").strip()
                st_desc = str(r.get("ChannelStateDesc") or "").strip().lower()
                if ch and ch.lower() != excl_s and ch.lower().startswith(prefixes):
                    if st_desc in ("ringing", "ring", "down", "rsrvd"):
                        return ch
        except Exception as e:
            print(f"[AMI] find_ringing_channel_for_extension error: {e}")

    return ""

async def _check_and_hangup_blacklisted_channel(manager: Manager, channel: str, uniqueid: str, caller_num: str, exten: str):
    try:
        from backend.main import is_phone_or_value_blacklisted, add_system_log
        is_bl, bl_reason = await is_phone_or_value_blacklisted(caller_num)
        if not is_bl and exten and exten not in ("s", "h"):
            is_bl, bl_reason = await is_phone_or_value_blacklisted(exten)
        if is_bl:
            print(f"[AMI Abuse Shield] Newchannel Blacklist Match! Anında sonlandırılıyor -> Channel={channel}, Caller={caller_num}, Exten={exten} ({bl_reason})")
            try:
                await manager.send_action({
                    "Action": "Hangup",
                    "Channel": channel,
                    "Cause": "21"
                })
            except Exception as e_h:
                print(f"[AMI Newchannel Hangup Error]: {e_h}")
            try:
                import subprocess
                subprocess.run(["asterisk", "-rx", f"channel request hangup {channel}"], check=False, timeout=1.5)
            except Exception:
                pass
            try:
                add_system_log("ABUSE_SHIELD", "WARNING", f"Kara Liste Çağrı Anında Reddedildi (Newchannel): {caller_num} -> {exten} ({bl_reason})")
            except Exception:
                pass
    except Exception as e:
        print(f"[AMI Blacklist Check Error]: {e}")


def _iter_ami_responses(res):
    if not res:
        return []
    if isinstance(res, list):
        return res
    if hasattr(res, "responses") and res.responses:
        return list(res.responses)
    return [res]


def register_event_handlers(manager: Manager):
    @manager.register_event('Newchannel')
    def handle_new_channel(m, event):
        uniqueid = event.get('Uniqueid')
        linkedid = event.get('Linkedid')
        channel = event.get('Channel')
        caller_num = str(event.get('CallerIDNum') or "").strip()
        exten = str(event.get('Exten') or "").strip()
        state_desc = str(event.get('ChannelStateDesc') or "").strip().lower()
        init_state = "busy" if state_desc == "up" else "ringing"
        if uniqueid and linkedid:
            if len(uniqueid_to_linkedid) > 1000:
                for old_k in list(uniqueid_to_linkedid.keys())[:250]:
                    uniqueid_to_linkedid.pop(old_k, None)
            uniqueid_to_linkedid[str(uniqueid)] = str(linkedid)
        if uniqueid and channel:
            active_channels[uniqueid] = channel
            channel_states[uniqueid] = {
                "channel": channel,
                "caller": caller_num,
                "exten": exten,
                "state": init_state,
                "linkedid": str(linkedid or uniqueid or ""),
            }
            try:
                from backend.main import set_live_extension_call_state
                ch_ext = _extract_ext_from_channel(str(channel))
                if ch_ext:
                    set_live_extension_call_state(ch_ext, init_state, caller_number=caller_num)
            except Exception:
                pass
            print(f"[AMI] Yeni Kanal Kaydedildi: {uniqueid} -> {channel} (Caller: {caller_num}, Exten: {exten}, State: {init_state})")
            if caller_num or exten:
                asyncio.create_task(_check_and_hangup_blacklisted_channel(m, channel, uniqueid, caller_num, exten))

    @manager.register_event('DialBegin')
    def handle_dial_begin(m, event):
        uid = str(event.get('Uniqueid') or "").strip()
        dest_uid = str(event.get('DestUniqueid') or "").strip()
        lid = str(event.get('Linkedid') or uniqueid_to_linkedid.get(uid) or uid or "").strip()
        dest_chan = str(event.get('DestChannel') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        dest_exten = str(event.get('DestExten') or event.get('DialString') or "").strip()
        if dest_uid and lid:
            uniqueid_to_linkedid[dest_uid] = lid
        ch_ext = _extract_ext_from_channel(dest_chan) or _resolve_sip_peer_to_ext(dest_exten)
        if dest_uid and dest_chan:
            active_channels[dest_uid] = dest_chan
            existing = channel_states.get(dest_uid) or {}
            if existing.get("state") != "busy":
                channel_states[dest_uid] = {
                    "channel": dest_chan,
                    "caller": caller_num or existing.get("caller") or "",
                    "exten": ch_ext or dest_exten or existing.get("exten") or "",
                    "state": "ringing",
                    "linkedid": lid,
                }
        if ch_ext:
            try:
                from backend.main import set_live_extension_call_state
                caller_nm = str(event.get('CallerIDName') or "").strip()
                set_live_extension_call_state(ch_ext, "ringing", caller_number=caller_num, call_id=lid, caller_name=caller_nm)
            except Exception:
                pass

    @manager.register_event('AgentCalled')
    def handle_agent_called(m, event):
        import re
        iface = str(event.get('Interface') or event.get('DestChannel') or event.get('MemberName') or "").strip()
        dest_chan = str(event.get('DestChannel') or iface).strip()
        dest_uid = str(event.get('DestUniqueid') or "").strip()
        uid = str(event.get('Uniqueid') or "").strip()
        lid = str(event.get('Linkedid') or uniqueid_to_linkedid.get(uid) or uid or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        m_peer = re.search(r"(?:PJSIP|SIP|IAX2)/([^-\;@/\s]+)", iface, re.IGNORECASE)
        peer_raw = m_peer.group(1) if m_peer else iface
        ext_val = _extract_ext_from_channel(dest_chan) or _resolve_sip_peer_to_ext(peer_raw) or peer_raw
        if dest_uid and lid:
            uniqueid_to_linkedid[dest_uid] = lid
        if dest_uid and dest_chan:
            active_channels[dest_uid] = dest_chan
            channel_states[dest_uid] = {
                "channel": dest_chan,
                "caller": caller_num,
                "exten": ext_val,
                "state": "ringing",
                "linkedid": lid,
            }
        if ext_val:
            try:
                from backend.main import set_live_extension_call_state
                caller_nm = str(event.get('CallerIDName') or "").strip()
                set_live_extension_call_state(ext_val, "ringing", caller_number=caller_num, call_id=lid, caller_name=caller_nm)
            except Exception:
                pass

    @manager.register_event('HangupRequest')
    def handle_hangup_request(m, event):
        _record_first_hangup(
            uniqueid=event.get('Uniqueid'),
            linkedid=event.get('Linkedid'),
            channel=event.get('Channel'),
            caller=event.get('CallerIDNum'),
            cause=event.get('Cause')
        )

    @manager.register_event('SoftHangupRequest')
    def handle_soft_hangup_request(m, event):
        _record_first_hangup(
            uniqueid=event.get('Uniqueid'),
            linkedid=event.get('Linkedid'),
            channel=event.get('Channel'),
            caller=event.get('CallerIDNum'),
            cause=event.get('Cause')
        )

    @manager.register_event('BridgeEnter')
    def handle_bridge_enter(m, event):
        ch_s = str(event.get('Channel') or "").strip()
        b_id = str(event.get('BridgeUniqueid') or "").strip()
        b_type = str(event.get('BridgeType') or "").strip().lower()
        if ch_s and b_id:
            prev_bid = channel_to_bridge.get(ch_s)
            if prev_bid and prev_bid != b_id and prev_bid in bridge_channels:
                bridge_channels[prev_bid].discard(ch_s)
                if not bridge_channels[prev_bid]:
                    bridge_channels.pop(prev_bid, None)
            bridge_channels.setdefault(b_id, set()).add(ch_s)
            channel_to_bridge[ch_s] = b_id
        try:
            num_ch = int(event.get('BridgeNumChannels') or 0)
        except Exception:
            num_ch = 0
        if ch_s and not ch_s.lower().startswith("local/") and b_type != "holding" and num_ch >= 2:
            _record_call_answered(
                uniqueid=event.get('Uniqueid'),
                linkedid=event.get('Linkedid')
            )
        if ch_s and not ch_s.lower().startswith("local/"):
            _remember_call_agent_channel(ch_s, str(event.get('Uniqueid') or ""), str(event.get('Linkedid') or ""))

    @manager.register_event('BridgeLeave')
    def handle_bridge_leave(m, event):
        ch_s = str(event.get('Channel') or "").strip()
        b_id = str(event.get('BridgeUniqueid') or "").strip()
        uid_s = str(event.get('Uniqueid') or "").strip()
        lid_s = str(event.get('Linkedid') or "").strip()
        if ch_s:
            mapped_bid = b_id or channel_to_bridge.get(ch_s) or ""
            if mapped_bid and mapped_bid in bridge_channels:
                bridge_channels[mapped_bid].discard(ch_s)
                if not bridge_channels[mapped_bid]:
                    bridge_channels.pop(mapped_bid, None)
            if channel_to_bridge.get(ch_s) == mapped_bid:
                channel_to_bridge.pop(ch_s, None)
            # Remember real bridged agent channel for Kullanılan Cihaz + capture live RTCP QoS for BOTH legs
            if not ch_s.lower().startswith("local/"):
                _remember_call_agent_channel(ch_s, uid_s, lid_s)
                if ch_s not in rtcp_persisted_channels:
                    asyncio.create_task(_capture_channel_rtpqos_and_persist(ch_s, uniqueid=uid_s, linkedid=lid_s))

    @manager.register_event('RTCPReceived')
    def handle_rtcp_received(m, event):
        ch_s = str(event.get('Channel') or "").strip()
        if not ch_s or ch_s.lower().startswith("local/"):
            return
        if len(channel_rtcp_cache) > 600:
            for _ok in list(channel_rtcp_cache.keys())[:150]:
                channel_rtcp_cache.pop(_ok, None)
        entry = channel_rtcp_cache.setdefault(ch_s, {})
        try:
            raw_j = str(event.get('Report0IAJitter') or event.get('IAJitter') or "").strip()
            ia_jit = float(raw_j or 0.0)
            # Asterisk AMI RTCP IAJitter is in 8kHz RTP timestamp samples (integer >= 1, e.g. 1=0.125ms, 8=1ms); floats <1 are seconds
            if ia_jit >= 1.0 or (raw_j.isdigit() and ia_jit > 0):
                ia_jit = ia_jit / 8000.0
            entry["txjitter"] = max(float(entry.get("txjitter") or 0.0), ia_jit)
        except Exception:
            pass
        try:
            rtt_v = float(event.get('RTT') or 0.0)
            if rtt_v > 0:
                entry["rtt"] = rtt_v
        except Exception:
            pass
        try:
            rlp_v = int(float(event.get('Report0CumulativeLost') or event.get('PacketsLost') or 0))
            if rlp_v >= 0:
                entry["rlp"] = max(int(entry.get("rlp") or 0), rlp_v)
        except Exception:
            pass
        try:
            sc_v = int(float(event.get('SentPackets') or 0))
            if sc_v > 0:
                entry["txcount"] = max(int(entry.get("txcount") or 0), sc_v)
        except Exception:
            pass
        from_addr = str(event.get('From') or "").strip()
        if from_addr:
            entry["remote_ip"] = from_addr.split(":", 1)[0].strip()
        entry["uniqueid"] = str(event.get('Uniqueid') or entry.get("uniqueid") or "")
        entry["linkedid"] = str(event.get('Linkedid') or entry.get("linkedid") or "")

    @manager.register_event('RTCPSent')
    def handle_rtcp_sent(m, event):
        ch_s = str(event.get('Channel') or "").strip()
        if not ch_s or ch_s.lower().startswith("local/"):
            return
        if len(channel_rtcp_cache) > 600:
            for _ok in list(channel_rtcp_cache.keys())[:150]:
                channel_rtcp_cache.pop(_ok, None)
        entry = channel_rtcp_cache.setdefault(ch_s, {})
        try:
            raw_j = str(event.get('Report0IAJitter') or event.get('IAJitter') or "").strip()
            ia_jit = float(raw_j or 0.0)
            if ia_jit >= 1.0 or (raw_j.isdigit() and ia_jit > 0):
                ia_jit = ia_jit / 8000.0
            entry["rxjitter"] = max(float(entry.get("rxjitter") or 0.0), ia_jit)
        except Exception:
            pass
        try:
            lp_v = int(float(event.get('Report0CumulativeLost') or event.get('PacketsLost') or 0))
            if lp_v >= 0:
                entry["lp"] = max(int(entry.get("lp") or 0), lp_v)
        except Exception:
            pass
        try:
            rc_v = int(float(event.get('SentPackets') or event.get('ReceivedPackets') or 0))
            if rc_v > 0:
                entry["rxcount"] = max(int(entry.get("rxcount") or 0), rc_v)
        except Exception:
            pass
        to_addr = str(event.get('To') or "").strip()
        if to_addr:
            entry["remote_ip"] = to_addr.split(":", 1)[0].strip()
        entry["uniqueid"] = str(event.get('Uniqueid') or entry.get("uniqueid") or "")
        entry["linkedid"] = str(event.get('Linkedid') or entry.get("linkedid") or "")

    @manager.register_event('Newstate')
    def handle_new_state(m, event):
        uniqueid = event.get('Uniqueid')
        linkedid = event.get('Linkedid')
        channel = event.get('Channel')
        caller_num = str(event.get('CallerIDNum') or "").strip()
        exten = str(event.get('Exten') or "").strip()
        connected_num = str(event.get('ConnectedLineNum') or "").strip()
        state_desc = str(event.get('ChannelStateDesc') or "").strip().lower()
        state_code = str(event.get('ChannelState') or "").strip()
        if uniqueid:
            mapped = "busy" if (state_desc == "up" or state_code == "6") else "ringing"
            if mapped == "busy":
                uid_s = str(uniqueid).strip()
                lid_s = str(linkedid or uniqueid_to_linkedid.get(uid_s) or "").strip()
                ch_raw = str(channel or active_channels.get(uniqueid, "") or "").strip()
                # If a dialed child B-leg transitions to Up, the call has genuinely been answered
                if lid_s and uid_s != lid_s and not ch_raw.lower().startswith("local/"):
                    _record_call_answered(uid_s, lid_s)
            existing = channel_states.get(uniqueid, {})
            channel_states[uniqueid] = {
                "channel": channel or existing.get("channel") or active_channels.get(uniqueid, ""),
                "caller": caller_num or existing.get("caller") or "",
                "connected_num": connected_num or existing.get("connected_num") or "",
                "exten": exten or connected_num or existing.get("exten") or "",
                "state": mapped,
                "linkedid": str(linkedid or existing.get("linkedid") or uniqueid_to_linkedid.get(str(uniqueid)) or ""),
            }
            try:
                from backend.main import set_live_extension_call_state
                ch_s = str(channel_states[uniqueid].get("channel") or "")
                ch_ext = _extract_ext_from_channel(ch_s)
                if mapped == "busy":
                    if ch_ext:
                        set_live_extension_call_state(ch_ext, "busy")
                        from backend.services.agent_presence import reset_agent_missed_calls
                        reset_agent_missed_calls(ch_ext)
                    c_num = _resolve_sip_peer_to_ext(channel_states[uniqueid].get("caller") or "")
                    e_num = _resolve_sip_peer_to_ext(channel_states[uniqueid].get("exten") or "")
                    if c_num and c_num.isdigit() and len(c_num) <= 6:
                        set_live_extension_call_state(c_num, "busy")
                    if e_num and e_num.isdigit() and len(e_num) <= 6:
                        set_live_extension_call_state(e_num, "busy")
                elif state_desc == "ringing" or state_code == "5":
                    if ch_ext:
                        set_live_extension_call_state(ch_ext, "ringing", caller_number=caller_num)
            except Exception:
                pass

    @manager.register_event('Hangup')
    def handle_hangup(m, event):
        uniqueid = event.get('Uniqueid')
        linkedid = event.get('Linkedid')
        old_info = channel_states.pop(uniqueid, None) or {}
        old_ch = active_channels.pop(uniqueid, None) or old_info.get("channel") or event.get('Channel') or ""
        if old_ch:
            old_bid = channel_to_bridge.pop(old_ch, None)
            if old_bid and old_bid in bridge_channels:
                bridge_channels[old_bid].discard(old_ch)
                if not bridge_channels[old_bid]:
                    bridge_channels.pop(old_bid, None)
            post_tr_cid = post_transfer_recording_channels.pop(old_ch, None)
            if post_tr_cid:
                asyncio.create_task(_finalize_post_transfer_recording_after_hangup(post_tr_cid, old_ch))
            cached_rtcp = channel_rtcp_cache.pop(old_ch, None)
            if cached_rtcp and old_ch not in rtcp_persisted_channels and not old_ch.lower().startswith("local/"):
                asyncio.create_task(
                    _capture_channel_rtpqos_and_persist(
                        old_ch,
                        uniqueid=str(uniqueid or ""),
                        linkedid=str(linkedid or ""),
                        fallback_cache=cached_rtcp,
                    )
                )
        _record_first_hangup(
            uniqueid=uniqueid,
            linkedid=linkedid,
            channel=old_ch,
            caller=event.get('CallerIDNum') or old_info.get("caller") or "",
            cause=event.get('Cause') or ""
        )
        if old_ch:
            print(f"[AMI] Kanal Silindi (Hangup): {uniqueid} ({old_ch})")
        try:
            from backend.main import set_live_extension_call_state
            candidates = set()
            ch_ext = _extract_ext_from_channel(str(old_ch))
            if ch_ext:
                candidates.add(ch_ext)
            for k in ("caller", "exten"):
                v = _resolve_sip_peer_to_ext(str(old_info.get(k) or "").strip())
                if v and v.isdigit() and len(v) <= 6:
                    candidates.add(v)
            for ext_cand in candidates:
                if get_extension_call_state(ext_cand) is None:
                    set_live_extension_call_state(ext_cand, None)
        except Exception:
            pass

    @manager.register_event('ContactStatus')
    def handle_contact_status(m, event):
        aor = event.get('AOR') or event.get('EndpointName') or event.get('Endpoint')
        status = str(event.get('ContactStatus') or event.get('Status') or "").strip()
        uri = event.get('URI') or event.get('Contact') or ""
        path_val = event.get('Path') or ""
        via_val = event.get('ViaAddress') or event.get('ViaAddr') or ""
        ua_val = str(event.get('UserAgent') or event.get('User-Agent') or "").strip()
        extracted_ip = _extract_real_sip_ip(uri=uri, path=path_val, via_addr=via_val)
        if aor:
            aor_str = str(aor).split(";@")[0].split("/")[0].strip()
            mapped_ext = _resolve_sip_peer_to_ext(aor_str)
            if status in ["Reachable", "Created", "Registered", "NonQualified", "NonQual", "Avail", "Available"]:
                registered_endpoints.add(aor_str, extracted_ip, user_agent=ua_val)
                print(f"[AMI] Endpoint Kaydedildi: {aor_str} (Dahili: {mapped_ext or aor_str}, IP: {extracted_ip}, UA: {ua_val})")
                if extracted_ip:
                    try:
                        from backend.main import settings_db
                        from backend.services.geoip_service import check_sip_geo_and_guard
                        asyncio.create_task(check_sip_geo_and_guard(extracted_ip, aor_str, settings_db))
                    except Exception:
                        pass
                if not mapped_ext:
                    asyncio.create_task(_handle_trunk_health_transition(aor_str, True, f"ContactStatus={status}", extracted_ip))
                try:
                    from backend.services.registration_telemetry import record_registration_transition
                    record_registration_transition(
                        mapped_ext or aor_str,
                        is_online=True,
                        ip_address=extracted_ip,
                        user_agent=ua_val,
                        reason=f"SIP {status}",
                        endpoint_key=aor_str,
                    )
                except Exception:
                    pass
                try:
                    from backend.services.agent_presence import handle_agent_reconnect_auto_pause
                    asyncio.create_task(handle_agent_reconnect_auto_pause(mapped_ext or aor_str))
                except Exception as e_rec:
                    print(f"[AMI AutoPause Reconnect Hook Error]: {e_rec}")
            elif status in ["Removed", "Unreachable", "Unknown"]:
                registered_endpoints.discard(aor_str)
                print(f"[AMI] Endpoint Koptu: {aor_str} (Dahili: {mapped_ext or aor_str})")
                if not mapped_ext:
                    asyncio.create_task(_handle_trunk_health_transition(aor_str, False, f"ContactStatus={status}", extracted_ip))
                # Check if ANY OTHER real SIP/WebRTC endpoint for this subscriber remains registered
                # (do NOT let the synthetic `mapped_ext` alias added by /api/webrtc/register_notify mask a real WebPhone drop!)
                other_real_sip_online = False
                if mapped_ext:
                    try:
                        from backend.main import settings_db
                        from backend.services.autoprovision_service import resolve_user_sip_username, resolve_user_webphone_sip_username
                        def_web_sip = resolve_user_webphone_sip_username(mapped_ext, "")
                        if def_web_sip and def_web_sip != aor_str and def_web_sip in registered_endpoints:
                            other_real_sip_online = True
                        for u in settings_db.get("users", []) or []:
                            if isinstance(u, dict) and str(u.get("extension") or "").strip() == mapped_ext:
                                u_sip = resolve_user_sip_username(mapped_ext, u.get("sip_username") or "")
                                if u_sip and u_sip != aor_str and u_sip in registered_endpoints:
                                    other_real_sip_online = True
                                raw_sdevs = u.get("sip_devices") or []
                                if isinstance(raw_sdevs, str) and raw_sdevs.strip().startswith("["):
                                    try:
                                        import json
                                        raw_sdevs = json.loads(raw_sdevs)
                                    except Exception:
                                        raw_sdevs = []
                                for sd in (raw_sdevs if isinstance(raw_sdevs, list) else []):
                                    if isinstance(sd, dict) and sd.get("is_active") is not False:
                                        sd_su = str(sd.get("sip_username") or "").strip()
                                        if sd_su and sd_su != aor_str and sd_su in registered_endpoints:
                                            other_real_sip_online = True
                                break
                    except Exception:
                        pass
                # If no other real SIP device is registered for this extension, clear the synthetic mapped_ext alias too
                if mapped_ext and not other_real_sip_online and aor_str != mapped_ext:
                    registered_endpoints.discard(mapped_ext)
                still_online = other_real_sip_online
                try:
                    from backend.services.registration_telemetry import record_registration_transition
                    record_registration_transition(
                        mapped_ext or aor_str,
                        is_online=False,
                        ip_address=extracted_ip,
                        user_agent=ua_val,
                        reason=f"SIP {status}",
                        still_online_other_device=still_online,
                        endpoint_key=aor_str,
                    )
                except Exception:
                    pass
                if not still_online:
                    try:
                        from backend.services.agent_presence import schedule_agent_disconnect_auto_pause
                        asyncio.create_task(schedule_agent_disconnect_auto_pause(mapped_ext or aor_str))
                    except Exception as e_dc:
                        print(f"[AMI AutoPause Disconnect Hook Error]: {e_dc}")

    @manager.register_event('PeerStatus')
    def handle_peer_status(m, event):
        import re
        raw_peer = str(event.get('Peer') or "").strip()
        if not raw_peer.upper().startswith("SIP/"):
            return
        peer_name = raw_peer[4:].strip()
        p_status = str(event.get('PeerStatus') or "").strip()
        addr = str(event.get('Address') or "").strip()
        ip_m = re.search(r'\b(?:\d{1,3}\.){3}\d{1,3}\b', addr)
        extracted_ip = ip_m.group(0) if ip_m else ""
        if peer_name:
            mapped_ext = _resolve_sip_peer_to_ext(peer_name)
            csip_keys = _resolve_chan_sip_peer_keys(peer_name)
            if p_status in ("Registered", "Reachable"):
                for ck in csip_keys:
                    registered_endpoints.add(ck, extracted_ip, user_agent="Cisco/chan_sip")
                try:
                    from backend.services.registration_telemetry import record_registration_transition
                    record_registration_transition(
                        mapped_ext or peer_name,
                        is_online=True,
                        ip_address=extracted_ip,
                        user_agent="Cisco/chan_sip",
                        reason=f"SIP {p_status}",
                        endpoint_key=peer_name,
                    )
                except Exception:
                    pass
                print(f"[AMI] chan_sip Peer Kaydedildi: {peer_name} -> keys={csip_keys} (Dahili: {mapped_ext or peer_name}, IP: {extracted_ip})")
            elif p_status in ("Unregistered", "Unreachable", "Lagged"):
                for ck in csip_keys:
                    registered_endpoints.discard(ck)
                try:
                    from backend.services.registration_telemetry import record_registration_transition
                    record_registration_transition(
                        mapped_ext or peer_name,
                        is_online=False,
                        ip_address=extracted_ip,
                        user_agent="Cisco/chan_sip",
                        reason=f"SIP {p_status}",
                        endpoint_key=peer_name,
                    )
                except Exception:
                    pass
                print(f"[AMI] chan_sip Peer Koptu: {peer_name} -> keys={csip_keys} ({p_status})")

    @manager.register_event('Registry')
    def handle_registry_event(m, event):
        domain = str(event.get('Domain') or event.get('Username') or "").strip()
        reg_status = str(event.get('Status') or "").strip()
        cause = str(event.get('Cause') or "").strip()
        if domain and reg_status:
            is_up = reg_status.lower() == "registered"
            asyncio.create_task(_handle_trunk_health_transition(domain, is_up, f"Registry={reg_status} {cause}".strip(), ""))

    @manager.register_event('DTMFEnd')
    def handle_dtmf_end(m, event):
        digit = str(event.get('Digit') or "").strip()
        direction = str(event.get('Direction') or "").strip().lower()
        if not digit or (direction and direction != "received"):
            return
        uid = str(event.get('Uniqueid') or "").strip()
        lid = str(event.get('Linkedid') or uniqueid_to_linkedid.get(uid) or "").strip()
        if not dtmf_waiters:
            return
        for cid, q in list(dtmf_waiters.items()):
            ast_id = str(call_id_to_asterisk_id.get(cid) or "").strip()
            if cid in (uid, lid) or (ast_id and ast_id in (uid, lid)):
                try:
                    q.put_nowait(digit)
                except Exception:
                    pass

    @manager.register_event('QueueCallerJoin')
    def handle_queue_caller_join(m, event):
        q_name = str(event.get('Queue') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        pos_v = event.get('Position')
        cnt_v = event.get('Count')
        if q_name:
            try:
                from backend.main import handle_ami_queue_call_event
                asyncio.create_task(
                    handle_ami_queue_call_event(
                        "join",
                        q_name,
                        caller_num,
                        "",
                        uniqueid,
                        meta={
                            "linkedid": linkedid,
                            "position": int(pos_v) if str(pos_v or "").isdigit() else None,
                            "count": int(cnt_v) if str(cnt_v or "").isdigit() else None,
                        },
                    )
                )
            except Exception as e_qj:
                print(f"[AMI QueueCallerJoin Hook Error]: {e_qj}")

    @manager.register_event('QueueCallerAbandon')
    def handle_queue_caller_abandon(m, event):
        q_name = str(event.get('Queue') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        pos_v = event.get('Position')
        orig_pos_v = event.get('OriginalPosition')
        hold_v = event.get('HoldTime')
        if q_name:
            try:
                from backend.main import handle_ami_queue_call_event
                asyncio.create_task(
                    handle_ami_queue_call_event(
                        "abandon",
                        q_name,
                        caller_num,
                        "",
                        uniqueid,
                        meta={
                            "linkedid": linkedid,
                            "position": int(pos_v) if str(pos_v or "").isdigit() else None,
                            "orig_position": int(orig_pos_v) if str(orig_pos_v or "").isdigit() else None,
                            "hold_sec": int(float(hold_v)) if str(hold_v or "").replace(".", "", 1).isdigit() else None,
                        },
                    )
                )
            except Exception as e_qa:
                print(f"[AMI QueueCallerAbandon Hook Error]: {e_qa}")

    @manager.register_event('QueueCallerLeave')
    def handle_queue_caller_leave(m, event):
        q_name = str(event.get('Queue') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        pos_v = event.get('Position')
        cnt_v = event.get('Count')
        if q_name:
            try:
                from backend.main import handle_ami_queue_call_event
                asyncio.create_task(
                    handle_ami_queue_call_event(
                        "leave",
                        q_name,
                        caller_num,
                        "",
                        uniqueid,
                        meta={
                            "linkedid": linkedid,
                            "position": int(pos_v) if str(pos_v or "").isdigit() else None,
                            "count": int(cnt_v) if str(cnt_v or "").isdigit() else None,
                        },
                    )
                )
            except Exception:
                pass

    _agent_ring_start_ts: dict = {}

    @manager.register_event('AgentCalled')
    def handle_agent_called(m, event):
        import re as _re_ac
        iface = str(event.get('Interface') or event.get('MemberName') or "").strip()
        q_name = str(event.get('Queue') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        m_peer = _re_ac.search(r"(?:Local|PJSIP|SIP|SCCP|IAX2)/([^-\;@/\s]+)", iface, _re_ac.IGNORECASE)
        peer_raw = m_peer.group(1) if m_peer else iface
        ext_val = _resolve_sip_peer_to_ext(peer_raw) or peer_raw
        if ext_val:
            _agent_ring_start_ts[(q_name, ext_val)] = time.time()
            if q_name:
                try:
                    from backend.main import handle_ami_queue_call_event
                    asyncio.create_task(
                        handle_ami_queue_call_event(
                            "agent_called",
                            q_name,
                            caller_num,
                            ext_val,
                            uniqueid,
                            meta={"linkedid": linkedid},
                        )
                    )
                except Exception:
                    pass

    @manager.register_event('AgentRingNoAnswer')
    def handle_agent_ring_no_answer(m, event):
        import re
        iface = str(event.get('Interface') or event.get('MemberName') or "").strip()
        q_name = str(event.get('Queue') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        caller_name = str(event.get('CallerIDName') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        m_peer = re.search(r"(?:Local|PJSIP|SIP|SCCP|IAX2)/([^-\;@/\s]+)", iface, re.IGNORECASE)
        peer_raw = m_peer.group(1) if m_peer else iface
        ext_val = _resolve_sip_peer_to_ext(peer_raw) or peer_raw

        # Parse exact ring duration in seconds (Asterisk 16+ sends RingTime in milliseconds, older in seconds)
        ring_sec = None
        raw_rt = event.get('RingTime') or event.get('Ringtime')
        if raw_rt is not None and str(raw_rt).strip() != "":
            try:
                rt_val = float(str(raw_rt).strip())
                ring_sec = max(1, int(round(rt_val / 1000.0))) if rt_val >= 1000 else max(1, int(round(rt_val)))
            except Exception:
                ring_sec = None
        if ring_sec is None and ext_val:
            started_ts = _agent_ring_start_ts.pop((q_name, ext_val), None)
            if started_ts:
                ring_sec = max(1, int(round(time.time() - started_ts)))
        elif ext_val:
            _agent_ring_start_ts.pop((q_name, ext_val), None)

        if ext_val:
            print(f"[AMI] AgentRingNoAnswer: {ext_val} (Peer: {peer_raw}, Queue: {q_name}, Caller: {caller_num}, RingSec: {ring_sec})")
            try:
                from backend.services.agent_presence import handle_agent_missed_call_for_auto_pause
                asyncio.create_task(
                    handle_agent_missed_call_for_auto_pause(
                        ext_val,
                        queue_ext=q_name,
                        caller_number=caller_num,
                        caller_name=caller_name,
                        ring_duration_sec=ring_sec,
                        miss_cause="queue_rona",
                    )
                )
            except Exception as e_rna:
                print(f"[AMI AgentRingNoAnswer AutoPause Error]: {e_rna}")
            if q_name:
                try:
                    from backend.main import handle_ami_queue_call_event
                    asyncio.create_task(
                        handle_ami_queue_call_event(
                            "ring_no_answer",
                            q_name,
                            caller_num,
                            ext_val,
                            uniqueid,
                            meta={"linkedid": linkedid, "ring_sec": ring_sec},
                        )
                    )
                except Exception:
                    pass

    @manager.register_event('AgentConnect')
    def handle_agent_connect(m, event):
        import re
        iface = str(event.get('Interface') or event.get('MemberName') or "").strip()
        q_name = str(event.get('Queue') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        _record_call_answered(uniqueid=uniqueid, linkedid=linkedid, overwrite=True)
        m_peer = re.search(r"(?:Local|PJSIP|SIP|SCCP|IAX2)/([^-\;@/\s]+)", iface, re.IGNORECASE)
        peer_raw = m_peer.group(1) if m_peer else iface
        ext_val = _resolve_sip_peer_to_ext(peer_raw) or peer_raw

        hold_sec = None
        raw_ht = event.get('HoldTime') or event.get('Holdtime')
        if raw_ht is not None and str(raw_ht).strip() != "":
            try:
                hold_sec = max(0, int(round(float(str(raw_ht).strip()))))
            except Exception:
                hold_sec = None

        ring_sec = None
        raw_rt = event.get('RingTime') or event.get('Ringtime')
        if raw_rt is not None and str(raw_rt).strip() != "":
            try:
                rt_val = float(str(raw_rt).strip())
                ring_sec = max(1, int(round(rt_val / 1000.0))) if rt_val >= 1000 else max(0, int(round(rt_val)))
            except Exception:
                ring_sec = None
        if ext_val:
            started_ts = _agent_ring_start_ts.pop((q_name, ext_val), None)
            if ring_sec is None and started_ts:
                ring_sec = max(0, int(round(time.time() - started_ts)))
            try:
                from backend.services.agent_presence import reset_agent_missed_calls
                reset_agent_missed_calls(ext_val)
            except Exception:
                pass
            if q_name:
                try:
                    from backend.main import handle_ami_queue_call_event
                    asyncio.create_task(
                        handle_ami_queue_call_event(
                            "connect",
                            q_name,
                            caller_num,
                            ext_val,
                            uniqueid,
                            meta={"linkedid": linkedid, "hold_sec": hold_sec, "ring_sec": ring_sec},
                        )
                    )
                except Exception as e_ac:
                    print(f"[AMI AgentConnect Hook Error]: {e_ac}")

    @manager.register_event('Hold')
    def handle_ami_hold(m, event):
        ch_s = str(event.get('Channel') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        ext_val = _extract_ext_from_channel(ch_s) or ""
        try:
            from backend.main import handle_ami_queue_call_event
            asyncio.create_task(
                handle_ami_queue_call_event(
                    "hold",
                    "",
                    caller_num,
                    ext_val,
                    uniqueid,
                    meta={"linkedid": linkedid},
                )
            )
        except Exception:
            pass

    @manager.register_event('Unhold')
    def handle_ami_unhold(m, event):
        ch_s = str(event.get('Channel') or "").strip()
        uniqueid = str(event.get('Uniqueid') or "").strip()
        linkedid = str(event.get('Linkedid') or "").strip()
        caller_num = str(event.get('CallerIDNum') or "").strip()
        ext_val = _extract_ext_from_channel(ch_s) or ""
        try:
            from backend.main import handle_ami_queue_call_event
            asyncio.create_task(
                handle_ami_queue_call_event(
                    "unhold",
                    "",
                    caller_num,
                    ext_val,
                    uniqueid,
                    meta={"linkedid": linkedid},
                )
            )
        except Exception:
            pass

    @manager.register_event('Pickup')
    def handle_ami_pickup(m, event):
        try:
            picker_chan = str(event.get('Channel') or "").strip()
            target_chan = str(event.get('TargetChannel') or "").strip()
            picker_ext = _extract_ext_from_channel(picker_chan) or _resolve_sip_peer_to_ext(str(event.get('CallerIDNum') or "").strip())
            ringing_ext = _extract_ext_from_channel(target_chan) or _resolve_sip_peer_to_ext(str(event.get('TargetCallerIDNum') or "").strip())
            caller_num = str(event.get('TargetConnectedLineNum') or event.get('ConnectedLineNum') or "").strip()
            if picker_ext and ringing_ext:
                print(f"[AMI Pickup Event]: Picker={picker_ext} ({picker_chan}) -> Ringing={ringing_ext} ({target_chan}), Caller={caller_num}")
                from backend.main import _record_call_pickup_in_db
                asyncio.create_task(
                    _record_call_pickup_in_db(
                        picker_ext=picker_ext,
                        ringing_ext=ringing_ext,
                        caller_num=caller_num,
                        channel=picker_chan
                    )
                )
        except Exception as e_pk_ami:
            print(f"[AMI Pickup Event Error]: {e_pk_ami}")

    @manager.register_event('BlindTransfer')
    def handle_ami_blind_transfer(m, event):
        try:
            res_str = str(event.get('Result') or "").strip().lower()
            if res_str and res_str != "success":
                print(f"[AMI BlindTransfer Skipped]: Result={res_str} (transfer basarisiz/iptal)")
                return
            tr_chan = str(event.get('TransfererChannel') or event.get('Channel') or "").strip()
            from_ext = _extract_ext_from_channel(tr_chan) or _resolve_sip_peer_to_ext(str(event.get('TransfererCallerIDNum') or "").strip())
            target_ext = str(event.get('Extension') or "").strip()
            cust_num = str(event.get('TransfereeCallerIDNum') or event.get('TransfererConnectedLineNum') or "").strip()
            if target_ext and (from_ext or cust_num):
                print(f"[AMI BlindTransfer Event]: From={from_ext} -> Target={target_ext}, Customer={cust_num}, Chan={tr_chan}")
                from backend.main import record_call_transfer_event
                asyncio.create_task(
                    record_call_transfer_event(
                        from_ext=from_ext,
                        target_ext=target_ext,
                        remote_number=cust_num,
                        transfer_type="blind",
                        channel=tr_chan
                    )
                )
        except Exception as e_bt_ami:
            print(f"[AMI BlindTransfer Event Error]: {e_bt_ami}")

    @manager.register_event('AttendedTransfer')
    def handle_ami_attended_transfer(m, event):
        try:
            import re as _re_at
            res_str = str(event.get('Result') or "").strip().lower()
            if res_str and res_str != "success":
                print(f"[AMI AttendedTransfer Skipped]: Result={res_str} (transfer basarisiz/iptal)")
                return
            orig_chan = str(event.get('OrigTransfererChannel') or event.get('SecondTransfererChannel') or "").strip()
            second_chan = str(event.get('SecondTransfererChannel') or "").strip()
            transferee_chan = str(event.get('TransfereeChannel') or "").strip()
            target_chan = str(event.get('TransferTargetChannel') or "").strip()
            dest_bridge_uid = str(event.get('DestBridgeUniqueid') or event.get('OrigBridgeUniqueid') or "").strip()

            from_ext = (
                _extract_ext_from_channel(orig_chan)
                or _resolve_sip_peer_to_ext(str(event.get('OrigTransfererCallerIDNum') or event.get('SecondTransfererCallerIDNum') or "").strip())
            )
            cust_num = str(event.get('TransfereeCallerIDNum') or event.get('OrigTransfererConnectedLineNum') or "").strip()
            target_ext = (
                _extract_ext_from_channel(target_chan)
                or _resolve_sip_peer_to_ext(str(event.get('TransferTargetCallerIDNum') or event.get('DestExten') or event.get('SecondTransfererConnectedLineNum') or "").strip())
            )
            # Fallback for external GSM / PSTN numbers transferred via Attended Transfer from desk phones.
            # Prioritize SecondTransfererConnectedLineNum FIRST because outbound_failover_dial_sub explicitly sets it
            # to the clean dialed number (e.g. 05388102829), whereas TransferTargetCallerIDNum on a trunk channel may hold
            # the trunk's outbound CallerID (e.g. 08504744391) or dial prefix (e.g. 43205388102829).
            if not target_ext:
                for cand_raw in (
                    event.get('SecondTransfererConnectedLineNum'),
                    event.get('SecondTransfererExten'),
                    event.get('DestExten'),
                    event.get('TransferTargetCallerIDNum'),
                    event.get('TransferTargetConnectedLineNum'),
                ):
                    cand_s = str(cand_raw or "").strip()
                    cand_dig = _re_at.sub(r"\D", "", cand_s)
                    if len(cand_dig) >= 3 and cand_s not in (from_ext, cust_num, "s"):
                        target_ext = cand_s
                        break
            if not cust_num:
                for c_raw in (
                    event.get('OrigTransfererConnectedLineNum'),
                    event.get('TransfereeConnectedLineNum'),
                    event.get('OrigTransfererExten'),
                ):
                    c_s = str(c_raw or "").strip()
                    c_dig = _re_at.sub(r"\D", "", c_s)
                    if len(c_dig) >= 3 and c_s not in (from_ext, target_ext):
                        cust_num = c_s
                        break

            if from_ext or target_ext:
                print(
                    f"[AMI AttendedTransfer Event]: From={from_ext} -> Target={target_ext}, "
                    f"Customer={cust_num}, OrigChan={orig_chan}, TransfereeChan={transferee_chan}, TargetChan={target_chan}"
                )
                surviving_cands = [ch for ch in (transferee_chan, target_chan) if ch and ch not in (orig_chan, second_chan)]
                asyncio.create_task(
                    _process_ami_attended_transfer_event(
                        from_ext=from_ext,
                        target_ext=target_ext,
                        cust_num=cust_num,
                        orig_chan=orig_chan,
                        second_chan=second_chan,
                        surviving_candidates=surviving_cands,
                        bridge_uniqueid=dest_bridge_uid,
                    )
                )
        except Exception as e_at_ami:
            print(f"[AMI AttendedTransfer Event Error]: {e_at_ami}")

    def _handle_ami_security_event(m, event):
        import re
        ev_name = str(event.get('Event') or "Security").strip()
        remote_addr = str(event.get('RemoteAddress') or "").strip()
        account_id = str(event.get('AccountID') or "").strip()
        service = str(event.get('Service') or "PJSIP").strip()
        # Format: IPV4/UDP/85.184.251.234/61661
        m_ip = re.search(r"(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})", remote_addr)
        if not m_ip:
            return
        ip_addr = m_ip.group(1)
        try:
            from backend.main import record_and_ban_realtime_sip_attack
            record_and_ban_realtime_sip_attack(
                ip_addr=ip_addr,
                event_type=ev_name,
                account_id=account_id,
                service=service
            )
        except Exception as e_sec:
            print(f"[AMI Security Handler Error]: {e_sec}")

    for sec_ev in ('InvalidAccountID', 'ChallengeResponseFailed', 'InvalidPassword', 'FailedACL', 'RequestNotSupported', 'UnexpectedAddress'):
        manager.register_event(sec_ev)(_handle_ami_security_event)


_last_asterisk_self_heal_ts = 0.0


def _probe_ami_banner_sync(timeout_sec: float = 2.0) -> bool:
    """Probes AMI port and verifies that Asterisk actually sends its 'Asterisk Call Manager' banner (not deadlocked)."""
    import socket
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout_sec)
    try:
        s.connect((AMI_HOST, AMI_PORT))
        banner = s.recv(128)
        return bool(banner and b"Asterisk" in banner)
    except Exception:
        return False
    finally:
        try:
            s.close()
        except Exception:
            pass


def ensure_asterisk_alive_sync(force_restart: bool = False) -> bool:
    """
    Checks if local Asterisk is responsive on AMI (port 5038).
    If deadlocked (TCP open but 0 bytes returned) or stopped on a Linux host, force-restarts Asterisk cleanly.
    """
    global _last_asterisk_self_heal_ts
    import time, subprocess
    if not os.path.exists("/etc/asterisk"):
        return False

    if not force_restart and _probe_ami_banner_sync(timeout_sec=2.0):
        return True

    now = time.time()
    if not force_restart and (now - _last_asterisk_self_heal_ts) < 45.0:
        return False
    _last_asterisk_self_heal_ts = now

    print("[AMI Self-Heal] Asterisk AMI yanıt vermiyor veya kilitlendi (deadlock). Otomatik kurtarma başlatılıyor...")
    try:
        if os.path.exists("/etc/asterisk/keys"):
            os.chmod("/etc/asterisk/keys", 0o755)
            for fn in os.listdir("/etc/asterisk/keys"):
                fp = os.path.join("/etc/asterisk/keys", fn)
                if os.path.isfile(fp):
                    os.chmod(fp, 0o644)
        subprocess.run(
            ["chown", "-R", "asterisk:asterisk", "/etc/asterisk/keys", "/var/log/asterisk", "/var/run/asterisk"],
            check=False, capture_output=True, timeout=3.0
        )
    except Exception:
        pass

    try:
        subprocess.run(["systemctl", "kill", "-s", "SIGKILL", "asterisk"], check=False, capture_output=True, timeout=3.0)
    except Exception:
        pass
    try:
        subprocess.run(["killall", "-9", "asterisk"], check=False, capture_output=True, timeout=3.0)
    except Exception:
        pass
    time.sleep(0.5)
    try:
        subprocess.run(["systemctl", "restart", "asterisk"], check=False, capture_output=True, timeout=8.0)
    except Exception:
        try:
            subprocess.run(["service", "asterisk", "restart"], check=False, capture_output=True, timeout=8.0)
        except Exception:
            pass

    for _ in range(8):
        time.sleep(0.6)
        if _probe_ami_banner_sync(timeout_sec=1.5):
            print("[AMI Self-Heal] Asterisk servisi başarıyla kurtarıldı ve AMI aktif!")
            return True
    return False


_ami_connect_lock = None


async def get_ami_manager() -> Manager:
    """Returns or initializes the active AMI manager connection."""
    global manager_instance, _ami_connect_lock
    if manager_instance is not None and getattr(manager_instance, "_connected", False) and getattr(manager_instance, "authenticated", True):
        return manager_instance

    if _ami_connect_lock is None:
        _ami_connect_lock = asyncio.Lock()

    async with _ami_connect_lock:
        if manager_instance is not None and getattr(manager_instance, "_connected", False) and getattr(manager_instance, "authenticated", True):
            return manager_instance

        # Close any stale disconnected manager instance before creating a new one
        if manager_instance is not None:
            try:
                manager_instance.close()
            except Exception:
                pass
            manager_instance = None

        # Opt-in HA Asterisk pool failover via ASTERISK_NODES="10.10.30.11:5038,10.10.30.12:5038"
        raw_nodes = (os.getenv("ASTERISK_NODES") or "").strip()
        target_host = os.getenv("AMI_HOST", AMI_HOST)
        target_port = int(os.getenv("AMI_PORT", AMI_PORT))
        if raw_nodes:
            node_candidates = []
            for item in raw_nodes.split(","):
                item = item.strip()
                if not item:
                    continue
                if ":" in item:
                    h_part, p_part = item.rsplit(":", 1)
                    try:
                        node_candidates.append((h_part.strip(), int(p_part.strip())))
                    except Exception:
                        node_candidates.append((h_part.strip(), target_port))
                else:
                    node_candidates.append((item, target_port))
            for cand_h, cand_p in node_candidates:
                try:
                    import socket as _sock
                    with _sock.create_connection((cand_h, cand_p), timeout=1.5) as _s:
                        _banner = _s.recv(64)
                        if b"Asterisk Call Manager" in _banner:
                            target_host, target_port = cand_h, cand_p
                            break
                except Exception:
                    continue
        else:
            # Verify AMI socket is responsive (not deadlocked) before connecting panoramisk
            banner_ok = await asyncio.to_thread(_probe_ami_banner_sync, 1.8)
            if not banner_ok and os.path.exists("/etc/asterisk"):
                recovered = await asyncio.to_thread(ensure_asterisk_alive_sync, False)
                if not recovered:
                    return None

        print(f"[AMI] Connecting to Asterisk AMI at {target_host}:{target_port}...")
        try:
            live_ami_secret = os.getenv("AMI_SECRET") or AMI_SECRET
            mgr = Manager(
                host=target_host,
                port=target_port,
                username=os.getenv("AMI_USER", AMI_USER),
                secret=live_ami_secret,
                loop=asyncio.get_event_loop()
            )
            await asyncio.wait_for(mgr.connect(), timeout=2.0)
            for _ in range(20):
                if getattr(mgr, "authenticated", False):
                    break
                auth_fut = getattr(mgr, "authenticated_future", None)
                if auth_fut is not None:
                    try:
                        await asyncio.wait_for(asyncio.shield(auth_fut), timeout=1.5)
                    except Exception:
                        pass
                    break
                await asyncio.sleep(0.05)
            register_event_handlers(mgr)
            try:
                from backend.services.sip_trapper import sip_trapper
                sip_trapper.register_ami_hooks(mgr)
            except Exception as _sip_err:
                print(f"[AMI] SipTrapper hook warning: {_sip_err}")
            manager_instance = mgr
            print("[AMI] Connected successfully and event handlers registered!")

            # Fetch initial SIP registration states with strict timeout so it never hangs
            try:
                res = await asyncio.wait_for(mgr.send_action({"Action": "PJSIPShowContacts"}), timeout=2.5)
                for r in _iter_ami_responses(res):
                    if hasattr(r, "get") and r.get('Event') == 'ContactList':
                        raw_aor = str(r.get('AOR') or r.get('Endpoint') or r.get('ObjectName') or "").strip()
                        aor = raw_aor.split(";@")[0].split("/")[0].strip()
                        status = str(r.get('Status') or r.get('ContactStatus') or "").strip()
                        uri = str(r.get('URI') or r.get('Uri') or "")
                        path_val = str(r.get('Path') or "")
                        via_val = str(r.get('ViaAddress') or r.get('ViaAddr') or "")
                        ua_val = str(r.get('UserAgent') or r.get('User-Agent') or "").strip()
                        extracted_ip = _extract_real_sip_ip(uri=uri, path=path_val, via_addr=via_val)
                        if aor and status in ["Reachable", "Created", "Registered", "NonQualified", "NonQual", "Avail", "Available"]:
                            registered_endpoints.add(aor, extracted_ip, user_agent=ua_val)
            except Exception as ex:
                print(f"[AMI] Error fetching initial contacts: {ex}")
            # Also sync legacy chan_sip (Cisco UseCallManager) peers if chan_sip is loaded
            try:
                res_sip = await asyncio.wait_for(mgr.send_action({"Action": "SIPpeers"}), timeout=2.0)
                for r in _iter_ami_responses(res_sip):
                    if hasattr(r, "get") and r.get('Event') == 'PeerEntry':
                        p_obj = str(r.get('ObjectName') or "").strip()
                        p_st = str(r.get('Status') or "").strip()
                        p_ip = str(r.get('IPaddress') or "").strip()
                        if p_ip in ("-none-", "0.0.0.0"):
                            p_ip = ""
                        if p_obj and (p_st.upper().startswith("OK") or (p_ip and p_st.upper() not in ("UNREACHABLE", "UNKNOWN"))):
                            for ck in _resolve_chan_sip_peer_keys(p_obj):
                                registered_endpoints.add(ck, p_ip, user_agent="Cisco/chan_sip")
                        elif p_obj and (p_st.upper() in ("UNREACHABLE", "UNKNOWN") or not p_ip):
                            for ck in _resolve_chan_sip_peer_keys(p_obj):
                                registered_endpoints.discard(ck)
            except Exception:
                pass
            # Hydrate live active channels immediately on AMI connect/reconnect (survives backend restart)
            try:
                await sync_active_channels_from_asterisk(mgr=mgr, max_age_sec=0.0)
            except Exception as ex_ch:
                print(f"[AMI] Error hydrating active channels on startup: {ex_ch}")
        except Exception as e:
            print(f"[AMI] Connection error: {e}")
            manager_instance = None
        return manager_instance


_last_pjsip_contacts_sync_ts = 0.0
_last_active_channels_sync_ts = 0.0
_last_active_channels_sync_authoritative = False
_pjsip_contacts_sync_lock: Optional[asyncio.Lock] = None
_active_channels_sync_lock: Optional[asyncio.Lock] = None


async def sync_active_channels_from_asterisk(mgr=None, max_age_sec: float = 3.0) -> Tuple[int, bool]:
    """
    Synchronizes in-memory `active_channels`, `channel_states`, `uniqueid_to_linkedid`,
    and `live_extension_call_state` against Asterisk's authoritative `CoreShowChannels`.
    - Hydrates ongoing calls immediately after a backend restart (`pm2 restart`).
    - Prunes ghost/ended channels that missed an AMI Hangup event.
    Returns `(live_channel_count, synced_authoritatively)`.
    """
    global _last_active_channels_sync_ts, _last_active_channels_sync_authoritative, _active_channels_sync_lock
    import time as _t
    now_m = _t.monotonic()
    if max_age_sec > 0 and (now_m - _last_active_channels_sync_ts) < max_age_sec:
        return len(active_channels), _last_active_channels_sync_authoritative
    if _active_channels_sync_lock is None:
        _active_channels_sync_lock = asyncio.Lock()
    if _active_channels_sync_lock.locked() and _last_active_channels_sync_ts > 0:
        # Another coroutine is already syncing AMI; return current live snapshot immediately
        return len(active_channels), _last_active_channels_sync_authoritative
    async with _active_channels_sync_lock:
        now_m = _t.monotonic()
        if max_age_sec > 0 and (now_m - _last_active_channels_sync_ts) < max_age_sec:
            return len(active_channels), _last_active_channels_sync_authoritative
        _last_active_channels_sync_ts = now_m
        return await _sync_active_channels_from_asterisk_locked(mgr=mgr)


async def _sync_active_channels_from_asterisk_locked(mgr=None) -> Tuple[int, bool]:
    global _last_active_channels_sync_authoritative

    manager = mgr or manager_instance
    if not manager:
        try:
            manager = await asyncio.wait_for(get_ami_manager(), timeout=2.5)
        except Exception:
            manager = None
    if not manager:
        _last_active_channels_sync_authoritative = False
        return len(active_channels), False

    hydrated = 0
    got_authoritative = False
    try:
        res = await asyncio.wait_for(manager.send_action({"Action": "CoreShowChannels"}), timeout=3.5)
        items = _iter_ami_responses(res)
        live_uids = set()
        live_ch_names = set()
        live_exts = set()
        got_complete = False
        got_success = False

        for item in items:
            if not hasattr(item, "get"):
                continue
            ev_name = str(item.get("Event") or "").strip()
            resp_val = str(item.get("Response") or "").strip().lower()
            ev_list = str(item.get("EventList") or "").strip().lower()
            if resp_val == "success" or ev_list in ("start", "complete"):
                got_success = True
            if ev_name == "CoreShowChannelsComplete":
                got_complete = True
                continue
            ch_name = str(item.get("Channel") or "").strip()
            uid_val = str(item.get("Uniqueid") or item.get("UniqueID") or "").strip()
            if not ch_name or not uid_val or ch_name.startswith("Message/"):
                continue

            linked_val = str(item.get("Linkedid") or item.get("LinkedID") or uid_val).strip()
            caller_num = str(item.get("CallerIDNum") or "").strip()
            connected_num = str(item.get("ConnectedLineNum") or "").strip()
            exten_val = str(item.get("Exten") or "").strip()
            state_desc = str(item.get("ChannelStateDesc") or "").strip().lower()
            app_val = str(item.get("Application") or "").strip()
            st_norm = "busy" if state_desc == "up" else "ringing"

            live_uids.add(uid_val)
            live_ch_names.add(ch_name)
            active_channels[uid_val] = ch_name
            uniqueid_to_linkedid[uid_val] = linked_val
            prev_st = channel_states.get(uid_val) if isinstance(channel_states.get(uid_val), dict) else {}
            channel_states[uid_val] = {
                **prev_st,
                "channel": ch_name,
                "caller": caller_num or prev_st.get("caller") or "",
                "connected": connected_num or prev_st.get("connected") or "",
                "exten": exten_val or prev_st.get("exten") or "",
                "state": st_norm,
                "linkedid": linked_val,
                "application": app_val or prev_st.get("application") or "",
            }
            hydrated += 1

            try:
                from backend.main import set_live_extension_call_state
                ch_ext = _extract_ext_from_channel(ch_name)
                if ch_ext:
                    live_exts.add(ch_ext)
                    peer_num = connected_num if (connected_num and connected_num != ch_ext) else caller_num
                    set_live_extension_call_state(ch_ext, st_norm, caller_number=peer_num)
            except Exception:
                pass

        got_authoritative = bool(got_complete or got_success)
        _last_active_channels_sync_authoritative = got_authoritative

        # Prune BOTH `active_channels` and `channel_states` + stale `live_extension_call_state` entries
        if got_authoritative:
            for uid_k, ch_v in list(active_channels.items()):
                if uid_k not in live_uids and str(ch_v or "") not in live_ch_names:
                    active_channels.pop(uid_k, None)
            for uid_k, st_v in list(channel_states.items()):
                ch_v = st_v.get("channel") if isinstance(st_v, dict) else ""
                if uid_k not in live_uids and str(ch_v or "") not in live_ch_names:
                    channel_states.pop(uid_k, None)
            try:
                from backend.main import live_extension_call_state
                import datetime as _dt
                _now_u = _dt.datetime.utcnow()
                for ext_k, l_info in list(live_extension_call_state.items()):
                    if ext_k in live_exts:
                        continue
                    if isinstance(l_info, dict):
                        upd_dt = l_info.get("updated_at")
                        age_s = (_now_u - upd_dt).total_seconds() if upd_dt else 999
                        if age_s > 10:
                            live_extension_call_state.pop(ext_k, None)
            except Exception:
                pass
        if hydrated > 0:
            print(f"[AMI] CoreShowChannels senkronizasyonu: {hydrated} aktif kanal (authoritative={got_authoritative}).")
    except Exception as ex:
        _last_active_channels_sync_authoritative = False
        print(f"[AMI] sync_active_channels_from_asterisk warning: {ex}")
    return hydrated, got_authoritative


def _sync_asterisk_cli_contacts_sync():
    """
    Fast Asterisk CLI fallback/enrichment for live PJSIP & chan_sip contacts.
    Guarantees real deskphone IP (parsed from Kamailio `Path` received=sip:...) and live `user_agent`
    (e.g. 'Yealink SIP-T42S 66.86.0.160') even when AMI ContactList omits Path/UserAgent.
    """
    import re
    import shutil
    import subprocess

    ast_bin = shutil.which("asterisk")
    if not ast_bin:
        return

    try:
        r_list = subprocess.run([ast_bin, "-rx", "pjsip show contacts"], capture_output=True, text=True, timeout=2.0)
        if r_list.returncode == 0 and r_list.stdout:
            for ln in r_list.stdout.splitlines():
                s = ln.strip()
                if not s.startswith("Contact:"):
                    continue
                parts = s.split()
                if len(parts) < 4:
                    continue
                aor_uri = parts[1]
                status = parts[3] if len(parts) > 3 else ""
                if "/" not in aor_uri:
                    continue
                aor_name, uri_part = aor_uri.split("/", 1)
                aor_name = aor_name.strip()
                if not aor_name:
                    continue
                if status.lower() not in ("avail", "nonqual", "nonqualified", "created", "reachable", "registered"):
                    continue
                cur_ip = registered_endpoints.get_ip(aor_name)
                cur_meta = registered_endpoints._meta.get(aor_name) or {}
                cur_ua = str(cur_meta.get("user_agent") or "").strip()
                ext_ip = _extract_real_sip_ip(uri=uri_part)
                ua_found = cur_ua
                # If contact is routed via Kamailio (10.200.0.1) or lacks UserAgent, query `pjsip show contact`
                needs_detail = (not cur_ua) or (ext_ip in ("", "10.200.0.1") and cur_ip in ("", "10.200.0.1"))
                if needs_detail:
                    contact_hash = parts[2].strip() if len(parts) > 2 else ""
                    # Asterisk contact object key in `pjsip show contact` is `<aor>;@<hash>` or `<aor>/sip:...`
                    c_lookup = f"{aor_name};@{contact_hash}" if contact_hash and len(contact_hash) >= 6 else aor_uri
                    try:
                        r_det = subprocess.run([ast_bin, "-rx", f"pjsip show contact {c_lookup}"], capture_output=True, text=True, timeout=1.5)
                        if r_det.returncode != 0 or "Unable to find" in (r_det.stdout or ""):
                            r_det = subprocess.run([ast_bin, "-rx", f"pjsip show aor {aor_name}"], capture_output=True, text=True, timeout=1.5)
                        det_txt = r_det.stdout or ""
                        m_ua = re.search(r"(?mi)^\s*user_agent\s*:\s*(.+)$", det_txt)
                        if m_ua and m_ua.group(1).strip():
                            ua_found = m_ua.group(1).strip()
                        m_path = re.search(r"(?mi)^\s*path\s*:\s*(.+)$", det_txt)
                        m_via = re.search(r"(?mi)^\s*via_addr\s*:\s*(.+)$", det_txt)
                        m_uri = re.search(r"(?mi)^\s*uri\s*:\s*(.+)$", det_txt)
                        better_ip = _extract_real_sip_ip(
                            uri=m_uri.group(1).strip() if m_uri else uri_part,
                            path=m_path.group(1).strip() if m_path else "",
                            via_addr=m_via.group(1).strip() if m_via else "",
                        )
                        if better_ip:
                            ext_ip = better_ip
                    except Exception:
                        pass
                registered_endpoints.add(aor_name, ext_ip, user_agent=ua_found)
    except Exception:
        pass

    # Also check legacy chan_sip (Cisco UseCallManager) peers via CLI if loaded
    try:
        r_sip = subprocess.run([ast_bin, "-rx", "sip show peers"], capture_output=True, text=True, timeout=1.5)
        if r_sip.returncode == 0 and r_sip.stdout and "No such command" not in r_sip.stdout:
            for ln in r_sip.stdout.splitlines():
                m_sp = re.match(r"^\s*([A-Za-z0-9_.-]+)(?:/[^\s]+)?\s+((?:\d{1,3}\.){3}\d{1,3})\s+.*\b(?:OK\s*\(|Unmonitored\b)", ln, re.IGNORECASE)
                if m_sp:
                    p_name = m_sp.group(1).strip()
                    p_ip = m_sp.group(2).strip()
                    csip_keys = _resolve_chan_sip_peer_keys(p_name)
                    sip_key = f"SIP/{p_name}"
                    cur_meta = registered_endpoints._meta.get(sip_key) or {}
                    cur_ua = str(cur_meta.get("user_agent") or "").strip()
                    cur_ip = registered_endpoints.get_ip(sip_key)
                    needs_peer_det = (not cur_ua or cur_ua.lower() == "cisco/chan_sip") or (p_ip in ("", "10.200.0.1") and cur_ip in ("", "10.200.0.1"))
                    if needs_peer_det:
                        det_ip, det_ua = _extract_chan_sip_peer_live_info(ast_bin, p_name, fallback_ip=p_ip)
                        if det_ip:
                            p_ip = det_ip
                        if det_ua:
                            cur_ua = det_ua
                    for ck in csip_keys:
                        registered_endpoints.add(ck, p_ip, user_agent=cur_ua or "Cisco/chan_sip")
                    continue
                m_off = re.match(r"^\s*([A-Za-z0-9_.-]+)(?:/[^\s]+)?\s+(?:(\(Unspecified\))|(?:\d{1,3}\.){3}\d{1,3}\s+.*\b(UNKNOWN|UNREACHABLE)\b)", ln, re.IGNORECASE)
                if m_off:
                    p_off = m_off.group(1).strip()
                    if p_off and p_off.lower() != "name":
                        for ck in _resolve_chan_sip_peer_keys(p_off):
                            registered_endpoints.discard(ck)
    except Exception:
        pass

    # Also check Cisco Skinny / chan_sccp devices via CLI if chan_sccp.so is loaded
    try:
        r_sccp = subprocess.run([ast_bin, "-rx", "sccp show devices"], capture_output=True, text=True, timeout=1.5)
        if r_sccp.returncode == 0 and r_sccp.stdout and "No such command" not in r_sccp.stdout:
            for ln in r_sccp.stdout.splitlines():
                m_sep = re.search(r"\b(SEP[0-9A-Fa-f]{12})\b", ln)
                if not m_sep:
                    continue
                sep_id = m_sep.group(1).upper()
                sccp_sep_key = f"SCCP/{sep_id}"
                # Extract description (usually extension number) from first column `| <descr>  <ip/--> ...`
                m_desc = re.match(r"^\s*\|?\s*([A-Za-z0-9_.-]+)\s+", ln)
                sccp_desc = m_desc.group(1).strip() if m_desc else ""
                m_ip_ok = re.search(r"((?:\d{1,3}\.){3}\d{1,3})(?::\d+)?\s+" + re.escape(sep_id) + r"\s+(OK|Registered)\b", ln, re.IGNORECASE)
                if m_ip_ok:
                    s_ip = m_ip_ok.group(1).strip()
                    registered_endpoints.add(sccp_sep_key, s_ip, user_agent="Cisco/chan_sccp")
                    if sccp_desc and sccp_desc.isdigit():
                        registered_endpoints.add(f"SCCP/{sccp_desc}", s_ip, user_agent="Cisco/chan_sccp")
                else:
                    registered_endpoints.discard(sccp_sep_key)
    except Exception:
        pass


async def sync_pjsip_contacts_live(max_age_sec: float = 4.0):
    global _last_pjsip_contacts_sync_ts, _pjsip_contacts_sync_lock
    import time
    now_m = time.monotonic()
    if (now_m - _last_pjsip_contacts_sync_ts) < max_age_sec:
        return
    if _pjsip_contacts_sync_lock is None:
        _pjsip_contacts_sync_lock = asyncio.Lock()
    if _pjsip_contacts_sync_lock.locked() and _last_pjsip_contacts_sync_ts > 0:
        return
    async with _pjsip_contacts_sync_lock:
        now_m = time.monotonic()
        if (now_m - _last_pjsip_contacts_sync_ts) < max_age_sec:
            return
        _last_pjsip_contacts_sync_ts = now_m
        await _sync_pjsip_contacts_live_locked()


async def _sync_pjsip_contacts_live_locked():
    mgr = manager_instance
    if not mgr:
        try:
            mgr = await asyncio.wait_for(get_ami_manager(), timeout=2.0)
        except Exception:
            mgr = None
    if mgr:
        try:
            res = await asyncio.wait_for(mgr.send_action({"Action": "PJSIPShowContacts"}), timeout=1.5)
            for r in _iter_ami_responses(res):
                if hasattr(r, "get") and r.get('Event') == 'ContactList':
                    raw_aor = str(r.get('AOR') or r.get('Endpoint') or r.get('ObjectName') or "").strip()
                    aor = raw_aor.split(";@")[0].split("/")[0].strip()
                    status = str(r.get('Status') or r.get('ContactStatus') or "").strip()
                    uri = str(r.get('URI') or r.get('Uri') or "")
                    path_val = str(r.get('Path') or "")
                    via_val = str(r.get('ViaAddress') or r.get('ViaAddr') or "")
                    ua_val = str(r.get('UserAgent') or r.get('User-Agent') or "").strip()
                    extracted_ip = _extract_real_sip_ip(uri=uri, path=path_val, via_addr=via_val)
                    if aor and status in ["Reachable", "Created", "Registered", "NonQualified", "NonQual", "Avail", "Available"]:
                        registered_endpoints.add(aor, extracted_ip, user_agent=ua_val)
        except Exception:
            pass
        try:
            res_sip = await asyncio.wait_for(mgr.send_action({"Action": "SIPpeers"}), timeout=1.5)
            for r in _iter_ami_responses(res_sip):
                if hasattr(r, "get") and r.get('Event') == 'PeerEntry':
                    p_obj = str(r.get('ObjectName') or "").strip()
                    p_st = str(r.get('Status') or "").strip()
                    p_ip = str(r.get('IPaddress') or "").strip()
                    if p_ip in ("-none-", "0.0.0.0"):
                        p_ip = ""
                    if p_obj and (p_st.upper().startswith("OK") or (p_ip and p_st.upper() not in ("UNREACHABLE", "UNKNOWN"))):
                        for ck in _resolve_chan_sip_peer_keys(p_obj):
                            registered_endpoints.add(ck, p_ip, user_agent="Cisco/chan_sip")
                    elif p_obj and (p_st.upper() in ("UNREACHABLE", "UNKNOWN") or not p_ip):
                        for ck in _resolve_chan_sip_peer_keys(p_obj):
                            registered_endpoints.discard(ck)
        except Exception:
            pass
    # Run lightweight CLI enrichment for real Kamailio Path IP & live phone User-Agent (brand/model)
    try:
        await asyncio.to_thread(_sync_asterisk_cli_contacts_sync)
    except Exception:
        pass

async def redirect_call_to_human(
    call_id: str,
    extension: str = "transfer_to_human",
    context: str = "default",
    is_direct_route: bool = False,
    outbound_trunk_id: str = "",
    outbound_rule_id: str = "",
    tenant_id: str = "",
) -> bool:
    """
    AMI command to redirect the Asterisk call to the human agent queue/extension.
    Uses the uniqueid (call_id) to look up the active channel name.
    """
    manager = await get_ami_manager()
    if not manager:
        print("[AMI] Hata: AMI baglantisi kurulamadigi icin transfer iptal edildi.")
        return False

    ast_id = call_id_to_asterisk_id.get(call_id, call_id)
    channel_name = active_channels.get(ast_id)
    
    if not channel_name:
        for k, v in list(active_channels.items()):
            if k in ast_id or ast_id in k or k in call_id or call_id in k:
                channel_name = v
                break
                
    if not channel_name:
        try:
            res = await manager.send_action({"Action": "CoreShowChannels"})
            for r in _iter_ami_responses(res):
                if not hasattr(r, "get"):
                    continue
                ch = r.get('Channel')
                uid = r.get('Uniqueid')
                if ch and uid:
                    active_channels[uid] = ch
                    if uid == ast_id or uid in ast_id or ast_id in uid:
                        channel_name = ch
            if not channel_name and active_channels:
                if len(active_channels) == 1:
                    channel_name = list(active_channels.values())[0]
        except Exception as ex:
            print(f"[AMI] CoreShowChannels error: {ex}")

    if not channel_name:
        print(f"[AMI] Hata: UniqueID {call_id} (Asterisk ID: {ast_id}) için aktif kanal adi bulunamadi.")
        return False

    # Normalize external GSM/PSTN targets (e.g. "+90 507 179 63 72" / "90507..." / "507..." -> "05071796372")
    raw_ext = str(extension or "").strip()
    target_ext = raw_ext
    if raw_ext and raw_ext != "transfer_to_human" and context == "webrtc_agents":
        cleaned_ext = re.sub(r"[\s\-().]+", "", raw_ext)
        digits_only = re.sub(r"\D", "", cleaned_ext)
        if len(digits_only) == 10 and digits_only.startswith("5"):
            target_ext = "0" + digits_only
        elif len(digits_only) == 12 and digits_only.startswith("90"):
            target_ext = "0" + digits_only[2:]
        elif cleaned_ext.startswith("+"):
            target_ext = cleaned_ext[1:]
        else:
            target_ext = cleaned_ext

        # Authorize external GSM/PSTN transfer on inbound trunk channel (bypass WebRTC UDP ACL & enforce trunk/rule routing)
        eff_digits = re.sub(r"\D", "", target_ext)
        if len(eff_digits) >= 7:
            try:
                from backend.main import set_callflow_outbound_override
                set_callflow_outbound_override(
                    call_id=str(call_id),
                    callee=target_ext,
                    trunk_id=str(outbound_trunk_id or "").strip(),
                    outbound_rule_id=str(outbound_rule_id or "").strip(),
                    tenant_id=str(tenant_id or "").strip(),
                    caller_id_mode="trunk_did",
                )
                print(
                    f"[AMI] Harici GSM/PSTN Transfer Yetkilendirildi: call_id={call_id} -> {target_ext} "
                    f"(trunk={outbound_trunk_id or 'auto'}, rule={outbound_rule_id or 'auto'}, tenant={tenant_id or 'default'})"
                )
            except Exception as _ov_err:
                print(f"[AMI] Outbound override warning: {_ov_err}")

    print(f"[AMI] Kanal {channel_name} transfer ediliyor -> Exten: {target_ext}, Context: {context} (DirectRoute: {is_direct_route})")

    try:
        await manager.send_action({
            'Action': 'Setvar',
            'Channel': channel_name,
            'Variable': '__CALL_UUID',
            'Value': str(call_id)
        })
        await manager.send_action({
            'Action': 'Setvar',
            'Channel': channel_name,
            'Variable': '__APPEND_REC',
            'Value': '0' if is_direct_route else '1'
        })
    except Exception:
        pass
    
    # Send Redirect action
    action = {
        'Action': 'Redirect',
        'Channel': channel_name,
        'Exten': str(target_ext),
        'Context': context,
        'Priority': '1'
    }
    
    try:
        response = await manager.send_action(action)
        res_item = response[0] if isinstance(response, list) and len(response) > 0 else response
        resp_val = res_item.get('Response') if hasattr(res_item, 'get') else getattr(res_item, 'Response', None)
        if resp_val == 'Success':
            print(f"[AMI] Transfer Basarili: {call_id} -> {extension}")
            answered_at_by_id.pop(str(ast_id or ""), None)
            answered_at_by_id.pop(str(call_id or ""), None)
            try:
                from backend.database.config import AsyncSessionLocal
                from backend.database.models import Call
                from backend.main import resolve_user_name_by_ext_or_id, set_live_extension_call_state
                async with AsyncSessionLocal() as session:
                    db_call = await session.get(Call, call_id)
                    if db_call:
                        db_call.end_time = None
                        db_call.answered_at = None
                        if extension and str(extension) != "transfer_to_human":
                            _prev_ami_c = str(db_call.callee_number or "").strip()
                            _prev_ami_d = re.sub(r"\D", "", _prev_ami_c)
                            if 7 <= len(_prev_ami_d) <= 15 and not re.search(r"[a-zA-Z*_\[\].?]", _prev_ami_c):
                                _td_ami = dict(db_call.transfer_details) if isinstance(db_call.transfer_details, dict) else {}
                                if not _td_ami.get("inbound_did"):
                                    _td_ami["inbound_did"] = _prev_ami_c
                                    db_call.transfer_details = _td_ami
                                    try:
                                        from sqlalchemy.orm.attributes import flag_modified
                                        flag_modified(db_call, "transfer_details")
                                    except Exception:
                                        pass
                            db_call.callee_number = str(extension)
                        if not is_direct_route:
                            db_call.status = "transferred"
                            db_call.hangup_source = f"transfer:{extension}"
                        else:
                            db_call.status = "in_progress"
                        resolved_u_name = resolve_user_name_by_ext_or_id(extension)
                        if resolved_u_name and (not is_direct_route or not db_call.agent_name):
                            db_call.agent_name = resolved_u_name
                        caller_for_ring = str(db_call.caller_number or "").strip()
                        await session.commit()
                        if extension and str(extension) != "transfer_to_human" and len(str(extension)) <= 6:
                            set_live_extension_call_state(str(extension), "ringing", caller_number=caller_for_ring, call_id=str(call_id))
            except Exception as db_err:
                print(f"[AMI] Transfer DB update error: {db_err}")
            return True
        else:
            print(f"[AMI] Transfer Basarisiz (Asterisk Red): {response}")
            return False
    except Exception as e:
        print(f"[AMI] Transfer sirasinda hata olustu: {e}")
        return False

async def resolve_active_channel_for_spy(
    call_id: str = None,
    target_extension: str = None,
    caller_number: str = None,
    mode: str = "listen"
) -> str:
    """
    Resolves the exact active Asterisk channel name for ChanSpy.
    Supports both human extension calls (PJSIP/1000-xxxx) and AI Agent calls (AudioSocket on inbound trunk/extension channel).
    When mode == 'whisper' (Sufle) and a human agent leg (PJSIP/<target_ext>-...) exists, prefers that leg so only the agent hears the supervisor.
    """
    import re
    manager = await get_ami_manager()
    target_ext_clean = str(target_extension or "").strip()
    call_id_clean = str(call_id or "").strip()
    caller_digits = re.sub(r"\D", "", str(caller_number or ""))
    caller_last10 = caller_digits[-10:] if len(caller_digits) >= 10 else caller_digits

    ast_id = call_id_to_asterisk_id.get(call_id_clean, call_id_clean) if call_id_clean else ""

    # 1. If target_extension is a specific human extension (e.g. 1000), check if there is a direct PJSIP/<ext>- channel first
    if target_ext_clean and target_ext_clean not in ("ai", "all", "0", "200") and not target_ext_clean.startswith("agent-"):
        pjsip_pfx = f"pjsip/{target_ext_clean.lower()}-"
        sip_pfx = f"sip/{target_ext_clean.lower()}-"
        for uid, info in list(channel_states.items()):
            ch = str(info.get("channel") or "") if isinstance(info, dict) else str(info or "")
            if ch.lower().startswith(pjsip_pfx) or ch.lower().startswith(sip_pfx):
                return ch
        for uid, ch_val in list(active_channels.items()):
            ch = str(ch_val.get("channel") or "") if isinstance(ch_val, dict) else str(ch_val or "")
            if ch.lower().startswith(pjsip_pfx) or ch.lower().startswith(sip_pfx):
                return ch

    # 2. Check by call_id / ast_id in active_channels & channel_states
    if ast_id:
        ch_val = active_channels.get(ast_id)
        if ch_val:
            ch = str(ch_val.get("channel") or "") if isinstance(ch_val, dict) else str(ch_val or "")
            if ch:
                return ch
        for k, v in list(active_channels.items()):
            if k in ast_id or ast_id in k or (call_id_clean and (k in call_id_clean or call_id_clean in k)):
                ch = str(v.get("channel") or "") if isinstance(v, dict) else str(v or "")
                if ch:
                    return ch

    # 3. Check channel_states by caller or exten matching target_extension or caller_number
    for uid, info in list(channel_states.items()):
        if not isinstance(info, dict):
            continue
        ch = str(info.get("channel") or "")
        c_num = str(info.get("caller") or "").strip()
        e_num = str(info.get("exten") or "").strip()
        if not ch:
            continue
        if target_ext_clean and (c_num == target_ext_clean or e_num == target_ext_clean):
            return ch
        if caller_last10:
            c_dig = re.sub(r"\D", "", c_num)[-10:]
            e_dig = re.sub(r"\D", "", e_num)[-10:]
            if caller_last10 in (c_dig, e_dig):
                return ch

    # 4. Query Asterisk AMI CoreShowChannels live as authoritative fallback (critical for AI Agent AudioSocket calls & Desk Phones)
    if manager:
        try:
            res = await manager.send_action({"Action": "CoreShowChannels"})
            fallback_audio_ch = ""
            any_up_ch = ""
            for r in _iter_ami_responses(res):
                if not hasattr(r, "get"):
                    continue
                ch = str(r.get("Channel") or "").strip()
                if not ch or ch.lower().startswith(" local/"):
                    continue
                uid = str(r.get("Uniqueid") or "").strip()
                app_name = str(r.get("Application") or "").strip().lower()
                app_data = str(r.get("ApplicationData") or "").strip()
                cid_num = str(r.get("CallerIDNum") or "").strip()
                conn_num = str(r.get("ConnectedLineNum") or "").strip()
                exten_num = str(r.get("Exten") or "").strip()

                # Keep active_channels synced
                if uid and ch and app_name != "chanspy":
                    active_channels[uid] = ch

                if app_name == "chanspy":
                    continue

                # Match by exact call_id in AudioSocket ApplicationData (e.g. "uuid,127.0.0.1:9092")
                if call_id_clean and call_id_clean in app_data:
                    return ch

                # Match by Uniqueid
                if ast_id and uid and (uid == ast_id or uid in ast_id or ast_id in uid):
                    return ch

                # Match by target_extension on PJSIP/<ext>-
                if target_ext_clean:
                    if ch.lower().startswith(f"pjsip/{target_ext_clean.lower()}-") or ch.lower().startswith(f"sip/{target_ext_clean.lower()}-"):
                        return ch
                    if target_ext_clean in (cid_num, conn_num, exten_num):
                        return ch

                # Match by caller_number last 10 digits
                if caller_last10:
                    cid_last10 = re.sub(r"\D", "", cid_num)[-10:]
                    conn_last10 = re.sub(r"\D", "", conn_num)[-10:]
                    if caller_last10 in (cid_last10, conn_last10):
                        return ch

                if app_name == "audiosocket" and not fallback_audio_ch:
                    fallback_audio_ch = ch
                if not any_up_ch:
                    any_up_ch = ch

            # If spying on AI Agent (or generic active call) and an AudioSocket channel is active, return it
            if fallback_audio_ch and (not target_ext_clean or target_ext_clean in ("ai", "200", "0") or target_ext_clean.startswith("agent-") or call_id_clean):
                return fallback_audio_ch
            if any_up_ch and len(active_channels) == 1:
                return any_up_ch
        except Exception as ex:
            print(f"[AMI] resolve_active_channel_for_spy CoreShowChannels error: {ex}")

    # 5. Final fallback if only 1 channel is in active_channels
    if len(active_channels) == 1:
        only_val = list(active_channels.values())[0]
        return str(only_val.get("channel") if isinstance(only_val, dict) else only_val or "")

    return ""


async def spy_on_call(
    call_id: str,
    agent_extension: str,
    mode: str = "listen",
    target_extension: str = None,
    caller_number: str = None
) -> bool:
    """
    AMI command to Originate a call to the supervisor's extension,
    connecting them to ChanSpy on the target call's active channel.
    Modes:
      - 'listen'  (Fısılda / Sessiz Dinle): ChanSpy flags 'qE'
      - 'whisper' (Sufle Verme):            ChanSpy flags 'qwE'
      - 'barge'   (Araya Girme):            ChanSpy flags 'qBE'
    """
    manager = await get_ami_manager()
    if not manager:
        print("[AMI] Hata: AMI baglantisi kurulamadigi icin ChanSpy baslatilamadi.")
        return False

    norm_mode = str(mode or "listen").strip().lower()
    if norm_mode in ("barge", "araya_gir", "conference"):
        norm_mode = "barge"
        chanspy_flags = "qBE"
        caller_label = "Canli Dinleme (Araya Gir)"
    elif norm_mode in ("whisper", "sufle", "coach"):
        norm_mode = "whisper"
        chanspy_flags = "qwE"
        caller_label = "Canli Dinleme (Sufle)"
    else:
        norm_mode = "listen"
        chanspy_flags = "qE"
        caller_label = "Canli Dinleme (Fisilda)"

    channel_name = await resolve_active_channel_for_spy(
        call_id=call_id,
        target_extension=target_extension,
        caller_number=caller_number,
        mode=norm_mode
    )
    if not channel_name:
        print(f"[AMI] Hata: CallID={call_id}, TargetExt={target_extension} icin aktif kanal adi bulunamadi.")
        return False

    target_num_display = str(target_extension or caller_number or (call_id[:6] if call_id else "Cagri")).strip()
    print(f"[AMI] ChanSpy ({norm_mode} / {chanspy_flags}) baslatiliyor -> Supervisor: {agent_extension} -> Channel: {channel_name}")

    action = {
        'Action': 'Originate',
        'Channel': f'PJSIP/{agent_extension}',
        'Application': 'ChanSpy',
        'Data': f'{channel_name},{chanspy_flags}',
        'CallerID': f'"{caller_label}" <{target_num_display}>',
        'Variable': f'__CHANSPY_MODE={norm_mode},PJSIP_HEADER(add,Call-Info)=<sip:127.0.0.1>;answer-after=0,PJSIP_HEADER(add,Alert-Info)=<http://127.0.0.1>;info=alert-autoanswer',
        'Async': 'true'
    }

    try:
        response = await manager.send_action(action)
        res_item = response[0] if isinstance(response, list) and len(response) > 0 else response
        resp_val = res_item.get('Response') if hasattr(res_item, 'get') else getattr(res_item, 'Response', None)
        if resp_val == 'Success':
            print(f"[AMI] ChanSpy ({norm_mode}) basariyla tetiklendi: {call_id} -> {channel_name}")
            return True
        else:
            print(f"[AMI] ChanSpy basarisiz (Asterisk Red): {response}")
            return False
    except Exception as e:
        print(f"[AMI] ChanSpy sirasinda hata: {e}")
        return False

async def hangup_call(call_id: str, caller_number: str = None) -> bool:
    """
    AMI command to hang up/drop the active Asterisk call channel.
    """
    manager = await get_ami_manager()

    ast_id = call_id_to_asterisk_id.get(call_id, call_id)
    channel_name = active_channels.get(ast_id)

    if not channel_name:
        for k, v in list(active_channels.items()):
            if k in ast_id or ast_id in k or k in call_id or call_id in k:
                channel_name = v
                break

    if not channel_name and manager:
        try:
            import re
            caller_digits = re.sub(r"\D", "", str(caller_number or ""))
            caller_last10 = caller_digits[-10:] if len(caller_digits) >= 10 else caller_digits
            res = await manager.send_action({"Action": "CoreShowChannels"})
            for r in _iter_ami_responses(res):
                if not hasattr(r, "get"):
                    continue
                ch = r.get('Channel')
                uid = r.get('Uniqueid')
                cid = re.sub(r"\D", "", str(r.get('CallerIDNum') or ""))
                cid_last10 = cid[-10:] if len(cid) >= 10 else cid
                if ch and uid:
                    active_channels[uid] = ch
                    if uid == ast_id or uid in ast_id or ast_id in uid:
                        channel_name = ch
                        break
                    if caller_last10 and cid_last10 and caller_last10 == cid_last10:
                        channel_name = ch
                        break
            if not channel_name and len(active_channels) == 1:
                channel_name = list(active_channels.values())[0]
        except Exception as ex:
            print(f"[AMI] Hangup CoreShowChannels error: {ex}")

    if not channel_name:
        print(f"[AMI] Hata: UniqueID {call_id} (Asterisk ID: {ast_id}) için aktif kanal adi bulunamadi.")
        return False

    print(f"[AMI] Arama sonlandiriliyor (Hangup) -> Channel: {channel_name}")
    ok = False
    if manager:
        action = {
            'Action': 'Hangup',
            'Channel': channel_name,
            'Cause': '21'
        }
        try:
            response = await manager.send_action(action)
            res_item = response[0] if isinstance(response, list) and len(response) > 0 else response
            resp_val = res_item.get('Response') if hasattr(res_item, 'get') else getattr(res_item, 'Response', None)
            ok = (resp_val == 'Success')
        except Exception as e:
            print(f"[AMI] Hangup sirasinda hata olustu: {e}")

    try:
        import subprocess
        subprocess.run(["asterisk", "-rx", f"channel request hangup {channel_name}"], check=False, timeout=1.5)
        ok = True
    except Exception:
        pass

    return ok


async def blind_transfer_agent_call(agent_extension: str, target_extension: str, remote_number: str = "") -> bool:
    """
    Redirects the peer channel currently talking/ringing with agent_extension
    to target_extension in webrtc_agents context via Asterisk AMI.
    """
    import re
    manager = await get_ami_manager()
    if not manager:
        print("[AMI] Hata: AMI baglantisi olmadigi icin blind transfer yapilamadi.")
        return False

    ag_ext = str(agent_extension or "").strip()
    tgt_ext = str(target_extension or "").strip()
    rem_digits = re.sub(r"\D", "", str(remote_number or ""))
    rem_last10 = rem_digits[-10:] if len(rem_digits) >= 10 else rem_digits

    if not ag_ext or not tgt_ext:
        return False

    agent_ch = None
    agent_bridge_id = None
    peer_ch = None
    ch_rows = []
    ag_prefixes = _get_ext_channel_prefixes(ag_ext)

    def _is_agent_ch(ch_low: str) -> bool:
        return any(ch_low.startswith(p) for p in ag_prefixes)

    try:
        res = await manager.send_action({"Action": "CoreShowChannels"})
        for r in _iter_ami_responses(res):
            if not hasattr(r, "get"):
                continue
            ch = str(r.get("Channel") or "").strip()
            if not ch:
                continue
            uid = str(r.get("Uniqueid") or "").strip()
            cid = str(r.get("CallerIDNum") or "").strip()
            conn_num = str(r.get("ConnectedLineNum") or "").strip()
            exten_val = str(r.get("Exten") or "").strip()
            bridge_id = str(r.get("BridgeId") or "").strip()
            if uid:
                active_channels[uid] = ch
            row = {
                "channel": ch,
                "ch_lower": ch.lower(),
                "uid": uid,
                "cid": cid,
                "cid_digits": re.sub(r"\D", "", cid),
                "conn_num": conn_num,
                "exten": exten_val,
                "bridge_id": bridge_id,
            }
            ch_rows.append(row)
            if _is_agent_ch(row["ch_lower"]):
                agent_ch = ch
                if bridge_id:
                    agent_bridge_id = bridge_id

        # 1. If remote_number is specified, match peer_ch by remote_number first (crucial for multi-line calls)
        if rem_digits:
            rem_prefixes = _get_ext_channel_prefixes(rem_digits)
            for row in ch_rows:
                if _is_agent_ch(row["ch_lower"]):
                    continue
                if any(row["ch_lower"].startswith(p) for p in rem_prefixes):
                    peer_ch = row["channel"]
                    if row["bridge_id"]:
                        agent_bridge_id = row["bridge_id"]
                    break
                row_last10 = row["cid_digits"][-10:] if len(row["cid_digits"]) >= 10 else row["cid_digits"]
                if rem_last10 and row_last10 and rem_last10 == row_last10:
                    peer_ch = row["channel"]
                    if row["bridge_id"]:
                        agent_bridge_id = row["bridge_id"]
                    break

        # 2. Match by shared BridgeId with agent_ch
        if not peer_ch and agent_bridge_id:
            for row in ch_rows:
                if row["channel"] != agent_ch and row["bridge_id"] == agent_bridge_id:
                    peer_ch = row["channel"]
                    break

        # 3. Match by ConnectedLineNum or Exten == ag_ext
        if not peer_ch:
            for row in ch_rows:
                if row["channel"] == agent_ch:
                    continue
                if row["conn_num"] == ag_ext or row["exten"] == ag_ext:
                    peer_ch = row["channel"]
                    break

        # 4. Fallback if exactly 2 channels exist and one is agent_ch
        if not peer_ch and agent_ch and len(ch_rows) == 2:
            for row in ch_rows:
                if row["channel"] != agent_ch:
                    peer_ch = row["channel"]
                    break

        # Resolve the specific agent_ch bridged with peer_ch if multiple agent lines exist
        if peer_ch:
            peer_row = next((r for r in ch_rows if r["channel"] == peer_ch), None)
            if peer_row and peer_row.get("bridge_id"):
                matching_ag = next(
                    (
                        r["channel"]
                        for r in ch_rows
                        if r["channel"] != peer_ch
                        and r["bridge_id"] == peer_row["bridge_id"]
                        and _is_agent_ch(r["ch_lower"])
                    ),
                    None,
                )
                if matching_ag:
                    agent_ch = matching_ag
    except Exception as ex:
        print(f"[AMI] BlindTransfer CoreShowChannels error: {ex}")

    if not peer_ch:
        print(f"[AMI] BlindTransfer icin hedef peer kanal bulunamadi (Agent={ag_ext}, Remote={remote_number}, Target={tgt_ext})")
        return False

    print(f"[AMI] BlindTransfer: Peer Kanal {peer_ch} -> Hedef {tgt_ext} (Context: webrtc_agents, Actor: {ag_ext})")
    try:
        # Reset forwarding loop chain on explicit manual blind transfer & record transferring extension for outbound ACL
        for var_name, var_val in (
            ("FWD_CHAIN", ""),
            ("FWD_HOP", "0"),
            ("TRANSFER_ACTOR_EXT", ag_ext),
        ):
            try:
                await manager.send_action({
                    "Action": "Setvar",
                    "Channel": peer_ch,
                    "Variable": var_name,
                    "Value": var_val,
                })
            except Exception:
                pass
        response = await manager.send_action({
            "Action": "Redirect",
            "Channel": peer_ch,
            "Exten": tgt_ext,
            "Context": "webrtc_agents",
            "Priority": "1",
        })
        res_item = response[0] if isinstance(response, list) and len(response) > 0 else response
        resp_val = res_item.get("Response") if hasattr(res_item, "get") else getattr(res_item, "Response", None)
        if resp_val == "Success":
            if agent_ch:
                try:
                    await manager.send_action({"Action": "Hangup", "Channel": agent_ch, "Cause": "16"})
                except Exception:
                    pass
            return True
    except Exception as e_red:
        print(f"[AMI] BlindTransfer Redirect error: {e_red}")

    return False


async def attended_transfer_agent_calls(agent_extension: str, remote_number_1: str, remote_number_2: str, call_id: str = "") -> bool:
    """
    Attended (Warm) Transfer:
    Finds the two peer channels currently connected to agent_extension (Line 1: remote_number_1, Line 2: remote_number_2)
    and bridges them directly together using Asterisk AMI Bridge action, then hangs up the agent's channels.
    """
    import re
    manager = await get_ami_manager()
    if not manager:
        print("[AMI] Hata: AMI baglantisi olmadigi icin attended transfer yapilamadi.")
        return False

    ag_ext = str(agent_extension or "").strip()
    rem1_digits = re.sub(r"\D", "", str(remote_number_1 or ""))
    rem2_digits = re.sub(r"\D", "", str(remote_number_2 or ""))
    rem1_last10 = rem1_digits[-10:] if len(rem1_digits) >= 10 else rem1_digits
    rem2_last10 = rem2_digits[-10:] if len(rem2_digits) >= 10 else rem2_digits

    if not ag_ext:
        return False

    ch_rows = []
    agent_channels = []
    agent_bridge_ids = set()

    ag_prefixes = _get_ext_channel_prefixes(ag_ext)
    try:
        res = await manager.send_action({"Action": "CoreShowChannels"})
        for r in _iter_ami_responses(res):
            if not hasattr(r, "get"):
                continue
            ch = str(r.get("Channel") or "").strip()
            if not ch:
                continue
            cid = str(r.get("CallerIDNum") or "").strip()
            conn_num = str(r.get("ConnectedLineNum") or "").strip()
            exten_val = str(r.get("Exten") or "").strip()
            bridge_id = str(r.get("BridgeId") or "").strip()
            ch_lower = ch.lower()
            is_agent_leg = any(ch_lower.startswith(pfx) for pfx in ag_prefixes)
            row = {
                "channel": ch,
                "ch_lower": ch_lower,
                "cid": cid,
                "cid_digits": re.sub(r"\D", "", cid),
                "conn_num": conn_num,
                "conn_digits": re.sub(r"\D", "", conn_num),
                "exten": exten_val,
                "bridge_id": bridge_id,
                "is_agent_leg": is_agent_leg,
            }
            ch_rows.append(row)
            if is_agent_leg:
                agent_channels.append(ch)
                if bridge_id:
                    agent_bridge_ids.add(bridge_id)

        def match_peer_for_remote(rem_dig, rem_l10, exclude_ch=None):
            if not rem_dig:
                return None
            rem_prefixes = _get_ext_channel_prefixes(rem_dig)
            for row in ch_rows:
                if row["is_agent_leg"] or row["channel"] == exclude_ch:
                    continue
                if any(row["ch_lower"].startswith(p) for p in rem_prefixes):
                    return row["channel"]
                row_l10 = row["cid_digits"][-10:] if len(row["cid_digits"]) >= 10 else row["cid_digits"]
                if rem_l10 and row_l10 and rem_l10 == row_l10:
                    return row["channel"]
                if row["exten"] == rem_dig or row["conn_digits"] == rem_dig:
                    return row["channel"]
            return None

        peer_1 = match_peer_for_remote(rem1_digits, rem1_last10)
        peer_2 = match_peer_for_remote(rem2_digits, rem2_last10, exclude_ch=peer_1)

        # Fallback: check non-agent channels sharing a bridge with agent_channels
        if not peer_1 or not peer_2:
            bridged_peers = [
                r["channel"]
                for r in ch_rows
                if not r["is_agent_leg"] and (r["bridge_id"] in agent_bridge_ids or r["conn_num"] == ag_ext or r["exten"] == ag_ext)
            ]
            for bp in bridged_peers:
                if not peer_1 and bp != peer_2:
                    peer_1 = bp
                elif not peer_2 and bp != peer_1:
                    peer_2 = bp

        if not peer_1 or not peer_2:
            print(f"[AMI] AttendedTransfer: Iki peer kanal bulunamadi (peer1={peer_1}, peer2={peer_2}, ag={ag_ext})")
            return False

        print(f"[AMI] AttendedTransfer Bridge: {peer_1} <---> {peer_2}")
        response = await manager.send_action({
            "Action": "Bridge",
            "Channel1": peer_1,
            "Channel2": peer_2,
            "Tone": "yes"
        })
        res_item = response[0] if isinstance(response, list) and len(response) > 0 else response
        resp_val = res_item.get("Response") if hasattr(res_item, "get") else getattr(res_item, "Response", None)
        if resp_val == "Success":
            for ag_ch in agent_channels:
                try:
                    await manager.send_action({"Action": "Hangup", "Channel": ag_ch, "Cause": "16"})
                except Exception:
                    pass
            if call_id:
                asyncio.create_task(
                    _ensure_outbound_attended_mixmonitor(
                        call_id=call_id,
                        from_ext=ag_ext,
                        surviving_candidates=[peer_1, peer_2],
                        exclude_channels=set(agent_channels),
                    )
                )
            return True
    except Exception as ex:
        print(f"[AMI] AttendedTransfer error: {ex}")

    return False


# Registry of currently paused/masked call recordings keyed by extension or call_id
recording_paused_state = {}


async def toggle_call_recording_pause(
    extension: str = "",
    channel: str = "",
    call_id: str = "",
    paused: bool = None,
    requested_paused: bool = None,
) -> dict:
    """
    Masks/pauses or resumes MixMonitor recording on all bridged legs of an active call
    for KVKK / PCI-DSS compliance using Asterisk AMI MuteMixMonitor (with PauseMixMonitor fallback).
    """
    ext_s = str(extension or "").strip()
    ch_s = str(channel or "").strip()
    cid_s = str(call_id or "").strip()

    state_key = cid_s or ext_s or ch_s
    current_paused = bool(recording_paused_state.get(state_key, False))
    eff_req = requested_paused if requested_paused is not None else paused
    target_paused = (not current_paused) if eff_req is None else bool(eff_req)

    manager = await get_ami_manager()
    matched_channels = []
    matched_bridges = set()
    matched_linked_ids = set()

    if manager:
        try:
            ext_prefixes = _get_ext_channel_prefixes(ext_s) if ext_s else []
            ast_uid = str(call_id_to_asterisk_id.get(cid_s) or "").strip() if cid_s else ""
            res = await manager.send_action({"Action": "CoreShowChannels"})
            all_rows = []
            for r in _iter_ami_responses(res):
                if not hasattr(r, "get"):
                    continue
                c_name = str(r.get("Channel") or "").strip()
                if not c_name:
                    continue
                u_id = str(r.get("Uniqueid") or "").strip()
                l_id = str(r.get("Linkedid") or "").strip()
                b_id = str(r.get("BridgeId") or "").strip()
                cid_num = str(r.get("CallerIDNum") or "").strip()
                conn_num = str(r.get("ConnectedLineNum") or "").strip()
                row_obj = {
                    "channel": c_name,
                    "ch_lower": c_name.lower(),
                    "uid": u_id,
                    "lid": l_id,
                    "bid": b_id,
                    "cid": cid_num,
                    "conn": conn_num,
                }
                all_rows.append(row_obj)
                direct_hit = False
                if ch_s and c_name.lower() == ch_s.lower():
                    direct_hit = True
                elif ast_uid and (u_id == ast_uid or l_id == ast_uid):
                    direct_hit = True
                elif ext_prefixes and any(row_obj["ch_lower"].startswith(p) for p in ext_prefixes):
                    direct_hit = True
                elif ext_s and (cid_num == ext_s or conn_num == ext_s):
                    direct_hit = True
                if direct_hit:
                    if c_name not in matched_channels:
                        matched_channels.append(c_name)
                    if b_id:
                        matched_bridges.add(b_id)
                    if l_id:
                        matched_linked_ids.add(l_id)

            # Include bridged/linked peer channels because MixMonitor is frequently attached to the trunk/caller leg!
            if matched_bridges or matched_linked_ids:
                for row_obj in all_rows:
                    if (
                        (row_obj["bid"] and row_obj["bid"] in matched_bridges)
                        or (row_obj["lid"] and row_obj["lid"] in matched_linked_ids)
                    ) and row_obj["channel"] not in matched_channels:
                        matched_channels.append(row_obj["channel"])

            for target_ch in matched_channels:
                try:
                    await manager.send_action({
                        "Action": "MuteMixMonitor",
                        "Channel": target_ch,
                        "Direction": "both",
                        "State": "1" if target_paused else "0",
                    })
                except Exception:
                    pass
                try:
                    await manager.send_action({
                        "Action": "PauseMixMonitor",
                        "Channel": target_ch,
                        "Direction": "both",
                        "State": "1" if target_paused else "0",
                    })
                except Exception:
                    pass
        except Exception as e_pm:
            print(f"[AMI] toggle_call_recording_pause warning: {e_pm}")

    if state_key:
        recording_paused_state[state_key] = target_paused
    if ext_s:
        recording_paused_state[ext_s] = target_paused
    if cid_s:
        recording_paused_state[cid_s] = target_paused

    return {
        "status": "success",
        "paused": target_paused,
        "channels": matched_channels,
        "ami_connected": bool(manager),
    }


async def _resolve_live_channel_for_call_id(call_id: str) -> Optional[str]:
    """Resolves the active Asterisk channel name for a given call UUID using memory map + CoreShowChannels fallback."""
    cid_s = str(call_id or "").strip()
    if not cid_s:
        return None
    ast_uid = str(call_id_to_asterisk_id.get(cid_s) or "").strip()
    if ast_uid and ast_uid in active_channels:
        return active_channels.get(ast_uid)
    if cid_s in active_channels:
        return active_channels.get(cid_s)

    manager = await get_ami_manager()
    if not manager:
        return None
    try:
        res = await manager.send_action({"Action": "CoreShowChannels"})
        for r in _iter_ami_responses(res):
            if not hasattr(r, "get"):
                continue
            ch_nm = str(r.get("Channel") or "").strip()
            u_id = str(r.get("Uniqueid") or "").strip()
            l_id = str(r.get("Linkedid") or "").strip()
            if not ch_nm:
                continue
            if ast_uid and (u_id == ast_uid or l_id == ast_uid):
                return ch_nm
            if u_id == cid_s or l_id == cid_s:
                return ch_nm
    except Exception as e_res:
        print(f"[AMI] _resolve_live_channel_for_call_id warning: {e_res}")
    return None


async def stop_call_mixmonitor(call_id: str, delete_files: bool = False) -> bool:
    """Stops any active MixMonitor on a call channel (and optionally removes pre-IVR recording files)."""
    cid_s = str(call_id or "").strip()
    if not cid_s:
        return False
    ch_name = await _resolve_live_channel_for_call_id(cid_s)
    manager = await get_ami_manager()
    stopped = False
    if manager and ch_name:
        try:
            await manager.send_action({"Action": "StopMixMonitor", "Channel": ch_name})
            stopped = True
        except Exception as e_sm:
            print(f"[AMI] stop_call_mixmonitor warning ({cid_s}): {e_sm}")
    if delete_files:
        await asyncio.sleep(0.06)
        for suffix in (".wav", "_rx.wav", "_tx.wav"):
            fp = f"/var/spool/asterisk/monitor/{cid_s}{suffix}"
            try:
                if os.path.exists(fp):
                    os.remove(fp)
            except Exception:
                pass
    return stopped


# Registry of surviving channels carrying post-transfer MixMonitor (for outbound attended transfers)
post_transfer_recording_channels: dict[str, str] = {}


async def _process_ami_attended_transfer_event(
    from_ext: str = "",
    target_ext: str = "",
    cust_num: str = "",
    orig_chan: str = "",
    second_chan: str = "",
    surviving_candidates: Optional[list] = None,
    bridge_uniqueid: str = "",
):
    """
    Records a desk-phone / DTMF Attended Transfer in DB and, if the original call was outbound
    (where MixMonitor lived on the transferer's channel that just hung up), attaches append-mode
    MixMonitor onto the surviving bridged channel so Leg 2 is recorded seamlessly.
    """
    try:
        from backend.main import record_call_transfer_event
        cid_main = await record_call_transfer_event(
            from_ext=from_ext,
            target_ext=target_ext,
            remote_number=cust_num,
            transfer_type="attended",
            channel=orig_chan,
        )
        if cid_main:
            exclude_set = {ch for ch in (orig_chan, second_chan) if ch}
            await _ensure_outbound_attended_mixmonitor(
                call_id=cid_main,
                from_ext=from_ext,
                surviving_candidates=list(surviving_candidates or []),
                exclude_channels=exclude_set,
                bridge_uniqueid=bridge_uniqueid,
            )
    except Exception as e_proc_at:
        print(f"[AMI AttendedTransfer Post-Process Error]: {e_proc_at}")


async def _ensure_outbound_attended_mixmonitor(
    call_id: str,
    from_ext: str = "",
    surviving_candidates: Optional[list] = None,
    exclude_channels: Optional[set] = None,
    bridge_uniqueid: str = "",
) -> bool:
    """
    On an OUTBOUND attended transfer (agent dialed external customer -> consulted colleague -> bridged),
    MixMonitor was started on the transferer's channel which hangs up at transfer completion.
    Re-attaches append-mode MixMonitor ('a') to a surviving channel in the bridged call and tracks it
    so the final WAV and segments are finalized when the post-transfer leg actually hangs up.
    On INBOUND calls, MixMonitor already stays alive on the customer's trunk channel so we skip.
    """
    cid_s = str(call_id or "").strip()
    if not cid_s:
        return False
    try:
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Call
        async with AsyncSessionLocal() as session:
            db_call = await session.get(Call, cid_s)
            if not db_call:
                return False
            c_dir = str(getattr(db_call, "direction", "") or "").strip().lower()
            c_caller = str(getattr(db_call, "caller_number", "") or "").strip()
            # Only outbound calls (or calls originated by from_ext) lose their original MixMonitor on transferer hangup
            is_originated_by_transferer = bool(c_dir == "outbound" or (from_ext and c_caller == str(from_ext).strip()))
            if not is_originated_by_transferer:
                return False

        # Wait briefly so transferer's channel finishes hanging up and flushes Leg 1 WAV header
        await asyncio.sleep(0.25)

        manager = await get_ami_manager()
        if not manager:
            return False

        excl = set(exclude_channels or set())
        chosen_ch = None

        # 1) Check live channels in bridge_uniqueid or surviving_candidates via CoreShowChannels
        live_set = set()
        bridge_live = []
        try:
            res = await manager.send_action({"Action": "CoreShowChannels"})
            for r in _iter_ami_responses(res):
                if not hasattr(r, "get"):
                    continue
                ch = str(r.get("Channel") or "").strip()
                if not ch or ch in excl:
                    continue
                live_set.add(ch)
                if bridge_uniqueid and str(r.get("BridgeId") or "").strip() == bridge_uniqueid:
                    bridge_live.append(ch)
        except Exception:
            pass

        for cand in (surviving_candidates or []):
            if cand and cand not in excl and (not live_set or cand in live_set):
                chosen_ch = cand
                break
        if not chosen_ch and bridge_live:
            chosen_ch = bridge_live[0]
        if not chosen_ch and bridge_uniqueid and bridge_uniqueid in bridge_channels:
            for bch in list(bridge_channels.get(bridge_uniqueid) or []):
                if bch and bch not in excl:
                    chosen_ch = bch
                    break

        if not chosen_ch:
            print(f"[AMI Outbound Attended MixMonitor] Surviving channel not found for call_id={cid_s}")
            return False

        # Avoid duplicate attachment if already tracked
        if post_transfer_recording_channels.get(chosen_ch) == cid_s:
            return True

        base_wav = f"/var/spool/asterisk/monitor/{cid_s}.wav"
        rx_wav = f"/var/spool/asterisk/monitor/{cid_s}_rx.wav"
        tx_wav = f"/var/spool/asterisk/monitor/{cid_s}_tx.wav"
        opts = f"ar({rx_wav})t({tx_wav})"

        res_mm = await manager.send_action({
            "Action": "MixMonitor",
            "Channel": chosen_ch,
            "File": base_wav,
            "Options": opts,
        })
        res_item = res_mm[0] if isinstance(res_mm, list) and len(res_mm) > 0 else res_mm
        resp_val = res_item.get("Response") if hasattr(res_item, "get") else getattr(res_item, "Response", None)
        ok = str(resp_val or "").lower() == "success"
        if ok:
            post_transfer_recording_channels[chosen_ch] = cid_s
            call_to_channel[cid_s] = chosen_ch
            print(f"[AMI Outbound Attended MixMonitor] Devam kaydi baslatildi: call_id={cid_s}, ch={chosen_ch}")
        return ok
    except Exception as e_oam:
        print(f"[AMI Outbound Attended MixMonitor Error] ({cid_s}): {e_oam}")
        return False


async def _finalize_post_transfer_recording_after_hangup(call_id: str, channel_name: str = ""):
    """
    Runs when the surviving channel of an outbound attended transfer hangs up:
    syncs the appended WAV to RECORDINGS_DIR and re-runs _finalize_transfer_audio_segments
    so Leg 2 and full master duration are accurately reflected in Reports & Audio Player.
    """
    cid_s = str(call_id or "").strip()
    if not cid_s:
        return
    try:
        await asyncio.sleep(0.65)
        import shutil
        from backend.main import RECORDINGS_DIR, _finalize_transfer_audio_segments, _WAV_DURATION_CACHE
        os.makedirs(RECORDINGS_DIR, exist_ok=True)
        for suffix in (".wav", "_rx.wav", "_tx.wav"):
            src_fp = f"/var/spool/asterisk/monitor/{cid_s}{suffix}"
            dst_fp = os.path.join(RECORDINGS_DIR, f"{cid_s}{suffix}")
            if os.path.exists(src_fp):
                try:
                    shutil.copy2(src_fp, dst_fp)
                except Exception:
                    pass
        _WAV_DURATION_CACHE.clear()
        await _finalize_transfer_audio_segments(cid_s)
        print(f"[AMI Outbound Attended Finalized] call_id={cid_s}, ch={channel_name}")
    except Exception as e_fin:
        print(f"[AMI Outbound Attended Finalize Error] ({cid_s}): {e_fin}")


async def start_call_mixmonitor(call_id: str, reset_existing: bool = True, append: bool = False) -> bool:
    """
    Starts dual-channel (combined + RX/TX split) Asterisk MixMonitor via AMI precisely when
    the AI Voice Agent answers (strictly AFTER IVR & pre-announcements complete).
    """
    cid_s = str(call_id or "").strip()
    if not cid_s:
        return False
    ch_name = await _resolve_live_channel_for_call_id(cid_s)
    manager = await get_ami_manager()
    if not manager or not ch_name:
        print(f"[AMI] start_call_mixmonitor skipped (channel not found for call_id={cid_s})")
        return False

    if reset_existing:
        try:
            await manager.send_action({"Action": "StopMixMonitor", "Channel": ch_name})
        except Exception:
            pass
        await asyncio.sleep(0.06)
        for suffix in (".wav", "_rx.wav", "_tx.wav"):
            fp = f"/var/spool/asterisk/monitor/{cid_s}{suffix}"
            try:
                if os.path.exists(fp):
                    os.remove(fp)
            except Exception:
                pass

    base_wav = f"/var/spool/asterisk/monitor/{cid_s}.wav"
    rx_wav = f"/var/spool/asterisk/monitor/{cid_s}_rx.wav"
    tx_wav = f"/var/spool/asterisk/monitor/{cid_s}_tx.wav"
    opts = f"{'a' if append else ''}r({rx_wav})t({tx_wav})"

    try:
        res = await manager.send_action({
            "Action": "MixMonitor",
            "Channel": ch_name,
            "File": base_wav,
            "Options": opts,
        })
        res_item = res[0] if isinstance(res, list) and len(res) > 0 else res
        resp_val = res_item.get("Response") if hasattr(res_item, "get") else getattr(res_item, "Response", None)
        ok = str(resp_val or "").lower() == "success"
        print(f"[AMI] Post-IVR MixMonitor baslatildi: call_id={cid_s}, ch={ch_name}, ok={ok}")
        return ok
    except Exception as e_mm:
        print(f"[AMI] start_call_mixmonitor error ({cid_s}): {e_mm}")
        return False


trunk_health_states = {}


async def _handle_trunk_health_transition(peer_identifier: str, is_online: bool, reason_str: str = "", ip_addr: str = ""):
    """
    Proactively monitors SIP Trunk state transitions (ONLINE <-> UNREACHABLE/REJECTED)
    and records system alerts & audit logs when a configured trunk drops or recovers.
    """
    try:
        from backend.main import settings_db, add_system_log, log_event
        import re

        key = str(peer_identifier or "").strip()
        if not key:
            return

        # Match against configured trunks in settings_db
        matched_trunk = None
        for tr in (settings_db.get("trunks") or []):
            if not isinstance(tr, dict):
                continue
            t_name = str(tr.get("name") or "").strip()
            t_safe = re.sub(r"[^a-zA-Z0-9_-]", "_", t_name)
            t_host = str(tr.get("host") or "").strip()
            t_user = str(tr.get("username") or "").strip()
            if key.lower() in {t_name.lower(), t_safe.lower(), t_host.lower(), t_user.lower()}:
                matched_trunk = tr
                break

        if not matched_trunk:
            return

        canon_name = str(matched_trunk.get("name") or key).strip()
        prev_state = trunk_health_states.get(canon_name)
        trunk_health_states[canon_name] = is_online

        # Only fire transition alert when state actually flips (or first time dropping offline)
        if prev_state is not None and prev_state == is_online:
            return
        if prev_state is None and is_online:
            return

        host_info = str(matched_trunk.get("host") or ip_addr or "-").strip()
        if not is_online:
            msg = f"Dış Hat (SIP Trunk) Bağlantısı Koptu: '{canon_name}' ({host_info}) erişilemez durumda [{reason_str}]. Yedek hat (Failover) devrede."
            add_system_log("TRUNK_MONITOR", "ERROR", msg)
            await log_event(
                user_id="SYSTEM",
                action="TRUNK_DOWN",
                module="SIPTrunk",
                details={"trunk_name": canon_name, "host": host_info, "reason": reason_str, "status": "offline"},
            )
        else:
            msg = f"Dış Hat (SIP Trunk) Yeniden Çevrimiçi: '{canon_name}' ({host_info}) bağlantısı normale döndü [{reason_str}]."
            add_system_log("TRUNK_MONITOR", "INFO", msg)
            await log_event(
                user_id="SYSTEM",
                action="TRUNK_UP",
                module="SIPTrunk",
                details={"trunk_name": canon_name, "host": host_info, "reason": reason_str, "status": "online"},
            )
    except Exception as e:
        print(f"[AMI Trunk Health Monitor Error]: {e}")


async def notify_voicemail_mwi(extension: str, unread_count: int = 0, old_count: int = 0) -> bool:
    """
    Publishes MWI (Message Waiting Indicator) state for a user's physical SIP endpoints via AMI/CLI
    so IP desk phones illuminate or extinguish their voicemail LED (RFC 3842 message-summary).
    """
    ext_s = str(extension or "").strip()
    if not ext_s:
        return False
    manager = await get_ami_manager()
    if not manager:
        return False
    try:
        new_cnt = max(0, int(unread_count or 0))
        old_cnt = max(0, int(old_count or 0))
        waiting_str = "yes" if new_cnt > 0 else "no"
        await manager.send_action({
            "Action": "Command",
            "Command": f"dialplan set global VM_MWI_{ext_s} {new_cnt}",
        })
        await manager.send_action({
            "Action": "MWIUpdate",
            "Mailbox": f"{ext_s}@default",
            "NewMessages": str(new_cnt),
            "OldMessages": str(old_cnt),
        })
        await manager.send_action({
            "Action": "Command",
            "Command": f"mwi update mailbox {ext_s}@default {new_cnt} {old_cnt}",
        })
        await manager.send_action({
            "Action": "UserEvent",
            "UserEvent": "VoicemailMWI",
            "Extension": ext_s,
            "MessagesWaiting": waiting_str,
            "NewMessages": str(new_cnt),
            "OldMessages": str(old_cnt),
        })
        return True
    except Exception:
        return False


def _parse_duration_to_seconds(dur_str: str) -> int:
    """Parses Asterisk CoreShowChannel Duration ('HH:MM:SS' or 'MM:SS' or seconds) into integer seconds."""
    s = str(dur_str or "").strip()
    if not s:
        return 0
    if s.isdigit():
        return int(s)
    parts = s.split(":")
    try:
        if len(parts) == 3:
            return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(float(parts[2]))
        if len(parts) == 2:
            return int(parts[0]) * 60 + int(float(parts[1]))
    except Exception:
        return 0
    return 0


async def _run_asterisk_watchdog_sweep(manager) -> None:
    """
    Periodic 60-second Fortress Watchdog:
    1. Queries `CoreShowChannels` from Asterisk AMI.
    2. Reconciles in-memory `active_channels` and `channel_states` against actual live channels in Asterisk
       so no subscriber extension ever stays stuck in 'Busy (Meşgul)' or 'Ringing (Çalıyor)' state if an AMI Hangup event was missed.
    3. Hangs up zombie channels stuck in 'Ring' / 'Ringing' / 'Down' state for > 180 seconds (3 minutes).
    4. Hangs up runaway channels whose total duration exceeds 14400 seconds (4 hours).
    """
    if not manager:
        return
    try:
        res = await asyncio.wait_for(manager.send_action({"Action": "CoreShowChannels"}), timeout=5.0)
        items = res if isinstance(res, list) else ([res] if res else [])
        live_channel_names = set()
        live_uniqueids = set()
        got_complete = False

        for item in items:
            ev_name = ""
            ch_name = ""
            uid_val = ""
            state_desc = ""
            dur_str = ""
            if hasattr(item, "get"):
                ev_name = str(item.get("Event") or "").strip()
                ch_name = str(item.get("Channel") or "").strip()
                uid_val = str(item.get("Uniqueid") or item.get("UniqueID") or "").strip()
                state_desc = str(item.get("ChannelStateDesc") or "").strip().lower()
                dur_str = str(item.get("Duration") or "").strip()
            else:
                raw_s = str(item)
                for line in raw_s.splitlines():
                    if ":" not in line:
                        continue
                    k, v = line.split(":", 1)
                    k_l = k.strip().lower()
                    v_s = v.strip()
                    if k_l == "event":
                        ev_name = v_s
                    elif k_l == "channel":
                        ch_name = v_s
                    elif k_l == "uniqueid":
                        uid_val = v_s
                    elif k_l == "channelstatedesc":
                        state_desc = v_s.lower()
                    elif k_l == "duration":
                        dur_str = v_s

            if ev_name == "CoreShowChannelsComplete":
                got_complete = True
                continue
            if not ch_name or ch_name.startswith("Message/"):
                continue

            live_channel_names.add(ch_name)
            if uid_val:
                live_uniqueids.add(uid_val)

            dur_sec = _parse_duration_to_seconds(dur_str)
            # 1) Zombie Ringing / Down channels (> 180s without answer)
            if state_desc in ("ring", "ringing", "down", "rsrvd") and dur_sec > 180:
                print(f"🛡️ [FORTRESS WATCHDOG] Asılı kalan çalma/kurulum kanalı kapatılıyor ({dur_sec}sn, State={state_desc}): {ch_name}")
                try:
                    await manager.send_action({"Action": "Hangup", "Channel": ch_name, "Cause": "19"})
                except Exception:
                    pass
            # 2) Runaway calls (> 14400s = 4 hours)
            elif dur_sec > 14400:
                print(f"🛡️ [FORTRESS WATCHDOG] Maksimum süre sınırını (4 saat) aşan askıdaki kanal kapatılıyor ({dur_sec}sn): {ch_name}")
                try:
                    await manager.send_action({"Action": "Hangup", "Channel": ch_name, "Cause": "16"})
                except Exception:
                    pass

        # 3) Reconcile in-memory `active_channels` & `channel_states` if we got a valid response from Asterisk
        if got_complete or items:
            stale_uids = []
            for uid_k, ch_v in list(active_channels.items()):
                if uid_k not in live_uniqueids and str(ch_v or "") not in live_channel_names:
                    stale_uids.append(uid_k)
            for uid_k, st_v in list(channel_states.items()):
                ch_v = st_v.get("channel") if isinstance(st_v, dict) else ""
                if uid_k not in live_uniqueids and str(ch_v or "") not in live_channel_names:
                    if uid_k not in stale_uids:
                        stale_uids.append(uid_k)
            for s_uid in stale_uids:
                active_channels.pop(s_uid, None)
                removed_st = channel_states.pop(s_uid, None)
                if removed_st:
                    print(f"🧹 [FORTRESS WATCHDOG] Hayalet meşguliyet kaydı temizlendi: UID={s_uid} Info={removed_st}")

        # 4) Sweep idle Omnichannel (WhatsApp/Email) engagements (> 3 min idle) to auto-restore voice availability
        try:
            from backend.services.agent_presence import (
                sweep_expired_omnichannel_engagements,
                process_omnichannel_acd_queue_and_sla,
            )
            await sweep_expired_omnichannel_engagements()
            await process_omnichannel_acd_queue_and_sla()
        except Exception:
            pass
    except Exception as e:
        print(f"[AMI Watchdog Sweep Warning]: {e}")


def register_call_flip_protection(call_id: str, old_channel: str = "", new_channel: str = "", peer_channel: str = ""):
    import time as _t
    cid = str(call_id or "").strip()
    if not cid:
        return
    now = _t.time()
    # Prune old entries (> 6 hours)
    for k in list(call_flip_protected_calls.keys()):
        if now - float(call_flip_protected_calls[k].get("ts") or 0) > 21600:
            call_flip_protected_calls.pop(k, None)
    entry = call_flip_protected_calls.get(cid) or {
        "old_channels": set(),
        "new_channel": "",
        "peer_channel": "",
        "ts": now,
    }
    if old_channel:
        entry["old_channels"].add(str(old_channel).strip().lower())
    prev_new = str(entry.get("new_channel") or "").strip()
    if prev_new and new_channel and prev_new.lower() != str(new_channel).strip().lower():
        entry["old_channels"].add(prev_new.lower())
    if new_channel:
        entry["new_channel"] = str(new_channel).strip()
    if peer_channel:
        entry["peer_channel"] = str(peer_channel).strip()
    entry["ts"] = now
    call_flip_protected_calls[cid] = entry


def is_call_flip_protected_hangup(call_id: str, channel: str = "") -> bool:
    """
    Returns True when /api/calls/end is triggered by the OLD channel hanging up
    during a Yeastar-style Call Flip or direct Call Pull so we do NOT close CDR prematurely.
    """
    import time as _t
    cid = str(call_id or "").strip()
    if not cid or cid not in call_flip_protected_calls:
        return False
    entry = call_flip_protected_calls.get(cid) or {}
    ch_low = str(channel or "").strip().lower()
    old_set = entry.get("old_channels") or set()
    new_ch = str(entry.get("new_channel") or "").strip().lower()
    age = _t.time() - float(entry.get("ts") or 0)

    # Exact match on an old channel that was flipped away from
    if ch_low and ch_low in old_set and ch_low != new_ch:
        # Only protect if flip happened recently or new_channel/peer_channel is still live
        live_lower = {str(v or "").strip().lower() for v in active_channels.values()}
        peer_ch = str(entry.get("peer_channel") or "").strip().lower()
        if age <= 20.0 or (new_ch and new_ch in live_lower) or (peer_ch and peer_ch in live_lower):
            return True
    # Protect Local/ helper leg from previous flip or queue leg
    if ch_low.startswith("local/") and ch_low != new_ch and age <= 20.0:
        return True
    # If channel was omitted in /api/calls/end right during the flip window (< 6s) and peer is still up
    if not ch_low and age <= 6.0:
        live_lower = {str(v or "").strip().lower() for v in active_channels.values()}
        peer_ch = str(entry.get("peer_channel") or "").strip().lower()
        if peer_ch and peer_ch in live_lower:
            return True
    return False


async def ami_get_channel_var(channel: str, var_name: str, mgr=None) -> str:
    ch = str(channel or "").strip()
    vn = str(var_name or "").strip()
    if not ch or not vn:
        return ""
    manager = mgr or await get_ami_manager()
    if not manager:
        return ""
    try:
        res = await asyncio.wait_for(
            manager.send_action({"Action": "Getvar", "Channel": ch, "Variable": vn}, as_list=False),
            timeout=1.5,
        )
        items = res if isinstance(res, list) else ([res] if res else [])
        for it in items:
            if not it:
                continue
            val = it.get("Value") if hasattr(it, "get") else getattr(it, "Value", None)
            if val is not None:
                val_s = str(val).strip()
                if val_s and val_s.lower() != "(null)":
                    return val_s
    except Exception:
        pass
    return ""


async def _fetch_live_core_channels(mgr=None) -> list:
    manager = mgr or await get_ami_manager()
    if not manager:
        return []
    try:
        res = await asyncio.wait_for(manager.send_action({"Action": "CoreShowChannels"}), timeout=3.0)
        items = res if isinstance(res, list) else ([res] if res else [])
        out = []
        for it in items:
            if not it or not hasattr(it, "get"):
                continue
            ch = str(it.get("Channel") or "").strip()
            if not ch:
                continue
            out.append({
                "channel": ch,
                "uniqueid": str(it.get("Uniqueid") or "").strip(),
                "linkedid": str(it.get("Linkedid") or "").strip(),
                "bridge_id": str(it.get("BridgeId") or "").strip(),
                "state": str(it.get("ChannelState") or "").strip(),
                "state_desc": str(it.get("ChannelStateDesc") or "").strip(),
                "caller_num": str(it.get("CallerIDNum") or "").strip(),
                "caller_name": str(it.get("CallerIDName") or "").strip(),
                "connected_num": str(it.get("ConnectedLineNum") or "").strip(),
                "connected_name": str(it.get("ConnectedLineName") or "").strip(),
                "context": str(it.get("Context") or "").strip(),
                "exten": str(it.get("Exten") or "").strip(),
                "application": str(it.get("Application") or "").strip(),
                "duration": str(it.get("Duration") or "").strip(),
            })
        return out
    except Exception as e:
        print(f"[CallFlip CoreShowChannels Error]: {e}")
        return []


async def resolve_call_flip_context(
    ext: str,
    source_channel: str = "",
    known_peer_channel: str = "",
    exclude_channel: str = "",
) -> dict:
    """
    Resolves the exact active call context for a subscriber extension (ext) for Yeastar-style
    Call Flip (ringing all other devices) or direct Call Pull (*11 from idle device).
    Unwraps Local/ proxy legs (e.g. Queue or previous Call Flip legs) to reach the real peer channel.
    """
    ext_s = str(ext or "").strip()
    src_in = str(source_channel or "").strip()
    excl_low = str(exclude_channel or "").strip().lower()
    mgr = await get_ami_manager()
    live_rows = await _fetch_live_core_channels(mgr)
    by_chan = {r["channel"]: r for r in live_rows}
    by_chan_low = {r["channel"].lower(): r for r in live_rows}
    by_bridge = {}
    for r in live_rows:
        bid = r.get("bridge_id") or channel_to_bridge.get(r["channel"]) or ""
        if bid:
            by_bridge.setdefault(bid, []).append(r["channel"])

    # 1. Determine the user's currently active source_channel
    src_row = None
    if src_in:
        src_row = by_chan.get(src_in) or by_chan_low.get(src_in.lower())
    if not src_row and ext_s:
        prefixes = _get_ext_channel_prefixes(ext_s)
        candidates = []
        for r in live_rows:
            ch_l = r["channel"].lower()
            if excl_low and ch_l == excl_low:
                continue
            if ch_l.startswith("local/"):
                continue
            if any(ch_l.startswith(pfx) for pfx in prefixes):
                is_up = (r["state"] == "6" or r["state_desc"].lower() == "up")
                has_bridge = bool(r.get("bridge_id") or channel_to_bridge.get(r["channel"]))
                if is_up or has_bridge:
                    candidates.append((1 if has_bridge else 0, 1 if is_up else 0, r))
        if candidates:
            candidates.sort(key=lambda x: (x[0], x[1]), reverse=True)
            src_row = candidates[0][2]

    if not src_row:
        return {}

    src_ch = src_row["channel"]
    visited = {src_ch.lower()}
    all_old_legs = [src_ch]

    # 2. Resolve direct bridge peer
    peer_ch = str(known_peer_channel or "").strip()
    if peer_ch and peer_ch.lower() not in by_chan_low:
        peer_ch = ""
    if not peer_ch:
        peer_ch = await ami_get_channel_var(src_ch, "BRIDGEPEER", mgr=mgr)
    if not peer_ch:
        bid = src_row.get("bridge_id") or channel_to_bridge.get(src_ch) or ""
        if bid:
            for member_ch in (by_bridge.get(bid) or list(bridge_channels.get(bid) or [])):
                if member_ch.lower() != src_ch.lower():
                    peer_ch = member_ch
                    break

    if not peer_ch:
        return {}

    # 3. Unwrap Local/ proxy hops (Queue [queue_agent_ring] or chained [call_flip_ring_out] legs)
    hop = 0
    while peer_ch and peer_ch.lower().startswith("local/") and hop < 4:
        hop += 1
        visited.add(peer_ch.lower())
        all_old_legs.append(peer_ch)
        if peer_ch.endswith(";2"):
            sibling = peer_ch[:-2] + ";1"
        elif peer_ch.endswith(";1"):
            sibling = peer_ch[:-2] + ";2"
        else:
            break
        visited.add(sibling.lower())
        all_old_legs.append(sibling)
        next_peer = await ami_get_channel_var(sibling, "BRIDGEPEER", mgr=mgr)
        if not next_peer:
            sib_row = by_chan.get(sibling) or by_chan_low.get(sibling.lower())
            sib_bid = (sib_row.get("bridge_id") if sib_row else "") or channel_to_bridge.get(sibling) or ""
            if sib_bid:
                for m_ch in (by_bridge.get(sib_bid) or list(bridge_channels.get(sib_bid) or [])):
                    if m_ch.lower() not in visited:
                        next_peer = m_ch
                        break
        if next_peer and next_peer.lower() not in visited:
            peer_ch = next_peer
        else:
            break

    if not peer_ch or peer_ch.lower() == src_ch.lower():
        return {}

    peer_row = by_chan.get(peer_ch) or by_chan_low.get(peer_ch.lower()) or {}

    # 4. Resolve original CALL_UUID across peer_ch, old Local legs, and src_ch
    peer_uuid = await ami_get_channel_var(peer_ch, "CALL_UUID", mgr=mgr)
    src_uuid = await ami_get_channel_var(src_ch, "CALL_UUID", mgr=mgr)
    orig_call_uuid = peer_uuid or src_uuid
    if not orig_call_uuid:
        for leg in all_old_legs:
            leg_u = await ami_get_channel_var(leg, "CALL_UUID", mgr=mgr)
            if leg_u:
                orig_call_uuid = leg_u
                break
    if not orig_call_uuid:
        # Reverse lookup in call_id_to_asterisk_id via uniqueid / linkedid
        target_ids = {
            str(src_row.get("uniqueid") or ""),
            str(src_row.get("linkedid") or ""),
            str(peer_row.get("uniqueid") or ""),
            str(peer_row.get("linkedid") or ""),
        }
        target_ids.discard("")
        for cid_k, aid_v in list(call_id_to_asterisk_id.items()):
            if str(aid_v or "") in target_ids:
                orig_call_uuid = str(cid_k)
                break

    # 5. Determine whether this was an outbound call (MixMonitor attached to src_ch rather than peer_ch)
    is_outbound = False
    if src_uuid and not peer_uuid:
        is_outbound = True
    elif str(src_row.get("context") or "").lower() == "webrtc_agents" and str(peer_row.get("context") or "").lower() not in ("default", "queue_router_sub", "from-trunk"):
        is_outbound = True

    # 6. Resolve remote party display number & name (avoid returning the user's own extension)
    peer_num = ""
    peer_name = ""
    for cand_num, cand_name in [
        (src_row.get("connected_num"), src_row.get("connected_name")),
        (peer_row.get("caller_num"), peer_row.get("caller_name")),
        (peer_row.get("connected_num"), peer_row.get("connected_name")),
        (src_row.get("exten"), ""),
    ]:
        cn = str(cand_num or "").strip()
        if cn and cn != ext_s and not cn.startswith("*") and cn.lower() not in ("s", "ring"):
            peer_num = cn
            peer_name = str(cand_name or "").strip()
            break
    if not peer_num:
        peer_num = str(peer_row.get("caller_num") or src_row.get("connected_num") or "Bilinmeyen").strip()
    if not peer_name or peer_name == peer_num:
        peer_name = peer_num

    return {
        "extension": ext_s,
        "source_channel": src_ch,
        "old_channels": all_old_legs,
        "peer_channel": peer_ch,
        "call_id": orig_call_uuid,
        "peer_num": peer_num,
        "peer_name": peer_name,
        "is_outbound": is_outbound,
        "duration": str(src_row.get("duration") or peer_row.get("duration") or ""),
    }


async def initiate_yeastar_call_flip(flip_token: str, peer_num: str, peer_name: str) -> bool:
    """
    Originates a simultaneous ring to all OTHER devices of the subscriber via
    Local/{flip_token}@call_flip_ring_out/n -> call_flip_bridge_dest,{flip_token},1.
    Whichever device answers first cancels all others and seamlessly bridges to the active peer channel.
    """
    import time as _t
    import re as _re
    tok = _re.sub(r"[^0-9a-zA-Z_-]", "", str(flip_token or "").strip())
    if not tok:
        return False
    safe_num = _re.sub(r"[^0-9a-zA-Z+*#_-]", "", str(peer_num or "").strip()) or "0"
    safe_name = _re.sub(r'["<>\\r\\n]', "", str(peer_name or safe_num).strip())[:40] or safe_num
    caller_id_str = f'"Cihaz Degistir: {safe_name}" <{safe_num}>'

    mgr = await get_ami_manager()
    originated = False
    if mgr:
        try:
            res = await asyncio.wait_for(
                mgr.send_action(
                    {
                        "Action": "Originate",
                        "ActionID": f"cflip-{tok}-{int(_t.time() * 1000)}",
                        "Channel": f"Local/{tok}@call_flip_ring_out/n",
                        "Context": "call_flip_bridge_dest",
                        "Exten": tok,
                        "Priority": "1",
                        "CallerID": caller_id_str,
                        "Timeout": "25000",
                        "Async": "true",
                    },
                    as_list=False,
                ),
                timeout=2.5,
            )
            items = res if isinstance(res, list) else ([res] if res else [])
            for it in items:
                if not it:
                    continue
                r_st = str(getattr(it, "response", "") or (it.get("Response") if hasattr(it, "get") else "") or "").strip().lower()
                r_msg = str((it.get("Message") if hasattr(it, "get") else "") or "").strip().lower()
                if r_st == "success" or "successfully queued" in r_msg:
                    originated = True
                    break
            if not originated:
                print(f"[CallFlip AMI Originate Non-Success]: {res}")
        except Exception as e:
            print(f"[CallFlip AMI Originate Error]: {e}")

    if not originated and os.path.exists("/etc/asterisk"):
        try:
            import subprocess
            await asyncio.to_thread(
                subprocess.run,
                [
                    "asterisk",
                    "-rx",
                    f"channel originate Local/{tok}@call_flip_ring_out/n extension {tok}@call_flip_bridge_dest",
                ],
                check=False,
                timeout=2.5,
            )
            originated = True
        except Exception as e_cli:
            print(f"[CallFlip CLI Originate Fallback Error]: {e_cli}")
    return originated


# background task to keep AMI connected & run 60-second Fortress Watchdog
async def start_ami_listener():
    tick = 0
    consecutive_ami_failures = 0
    while True:
        try:
            try:
                from backend.services.agent_presence import process_omnichannel_acd_queue_and_sla
                await process_omnichannel_acd_queue_and_sla()
            except Exception:
                pass
            mgr = await get_ami_manager()
            if mgr:
                consecutive_ami_failures = 0
                tick += 1
                if tick >= 6:  # Every 60 seconds (6 * 10s)
                    tick = 0
                    await _run_asterisk_watchdog_sweep(mgr)
            else:
                consecutive_ami_failures += 1
        except Exception:
            consecutive_ami_failures += 1

        # Self-healing Asterisk service check on production Linux server if AMI is unreachable for >= 60s
        if consecutive_ami_failures >= 6 and os.path.exists("/etc/asterisk"):
            consecutive_ami_failures = 0
            try:
                import subprocess
                chk = subprocess.run(
                    ["asterisk", "-rx", "core show version"],
                    capture_output=True,
                    text=True,
                    timeout=3.0,
                )
                if chk.returncode != 0 or "Asterisk" not in (chk.stdout or ""):
                    print("🚨 [FORTRESS WATCHDOG] Asterisk servisi yanıt vermiyor! Otomatik yeniden başlatılıyor (systemctl restart asterisk)...")
                    subprocess.run(["systemctl", "restart", "asterisk"], capture_output=True, timeout=10.0)
            except Exception as heal_err:
                print(f"[Fortress Self-Heal Error]: {heal_err}")

        await asyncio.sleep(10)
