import os
import re
import uuid
import wave
import json
import copy
import asyncio
import datetime
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.application import MIMEApplication
from typing import Dict, Any, List, Optional, Tuple

TR_TZ = datetime.timezone(datetime.timedelta(hours=3))

DEFAULT_EMERGENCY_NUMBERS = ["112", "110", "155", "156", "177", "185", "186", "187"]

DEFAULT_PBX_FEATURE_CODES = {
    "voicemail_listen": "*97",
    "recording_pause": "*9",
    "profile_switch": "*70",
    "boss_secretary_toggle": "*74",
    "hotdesk_login": "*75",
    "hotdesk_logout": "*76",
    "call_flip": "*11",
    "ai_concierge": "*90",
}


def get_tr_now() -> datetime.datetime:
    return datetime.datetime.now(TR_TZ)


def get_tr_date_str(dt: Optional[datetime.datetime] = None) -> str:
    target = dt or get_tr_now()
    if target.tzinfo is None:
        target = target.replace(tzinfo=datetime.timezone.utc).astimezone(TR_TZ)
    else:
        target = target.astimezone(TR_TZ)
    return target.strftime("%Y-%m-%d")


def normalize_emergency_config(raw: Any) -> Dict[str, Any]:
    if not isinstance(raw, dict):
        raw = {}
    raw_nums = raw.get("numbers")
    nums: List[str] = []
    if isinstance(raw_nums, list):
        for item in raw_nums:
            cleaned = re.sub(r"[^0-9]", "", str(item or "").strip())
            if cleaned and cleaned not in nums:
                nums.append(cleaned)
    elif raw_nums is None:
        nums = list(DEFAULT_EMERGENCY_NUMBERS)
    pref_trunk = str(raw.get("preferred_trunk") or "").strip()
    raw_u_ids = raw.get("alert_user_ids")
    alert_u_ids: List[str] = []
    if isinstance(raw_u_ids, list):
        for uid in raw_u_ids:
            us = str(uid or "").strip()
            if us and us not in alert_u_ids:
                alert_u_ids.append(us)
    raw_chs = raw.get("alert_channels")
    alert_chs: List[str] = []
    if isinstance(raw_chs, list):
        for ch in raw_chs:
            cl = str(ch or "").strip().lower()
            if cl in ("screen", "email", "whatsapp") and cl not in alert_chs:
                alert_chs.append(cl)
    if not alert_chs:
        alert_chs = ["screen", "email", "whatsapp"]
    return {
        "numbers": nums,
        "preferred_trunk": pref_trunk,
        "alert_enabled": bool(raw.get("alert_enabled", False)),
        "alert_user_ids": alert_u_ids,
        "alert_channels": alert_chs,
        "alert_extra_emails": str(raw.get("alert_extra_emails") or "").strip(),
        "alert_extra_whatsapp": str(raw.get("alert_extra_whatsapp") or "").strip(),
    }


def normalize_pbx_features_config(raw: Any) -> Dict[str, str]:
    if not isinstance(raw, dict):
        raw = {}
    merged = dict(DEFAULT_PBX_FEATURE_CODES)
    for k, def_v in DEFAULT_PBX_FEATURE_CODES.items():
        val = str(raw.get(k) or "").strip()
        if val:
            merged[k] = val
        else:
            merged[k] = def_v
    return merged


def normalize_boss_secretary_config(raw: Any) -> Dict[str, Any]:
    if isinstance(raw, str) and raw.strip().startswith("{"):
        try:
            raw = json.loads(raw)
        except Exception:
            raw = {}
    if not isinstance(raw, dict):
        raw = {}
    secs: List[str] = []
    for s in (raw.get("secretaries") or []):
        sc = re.sub(r"[^0-9]", "", str(s or "").strip())
        if sc and sc not in secs:
            secs.append(sc)
    single_sec = re.sub(r"[^0-9]", "", str(raw.get("secretary_extension") or "").strip())
    if single_sec and single_sec not in secs:
        secs.insert(0, single_sec)

    vips: List[str] = []
    for v in (raw.get("vip_whitelist") or []):
        vc = re.sub(r"[^0-9]", "", str(v or "").strip())
        if vc and vc not in vips:
            vips.append(vc)
    return {
        "enabled": bool(raw.get("enabled", False)),
        "secretaries": secs,
        "vip_whitelist": vips,
    }


def normalize_hotdesk_config(raw: Any) -> Dict[str, Any]:
    if isinstance(raw, str) and raw.strip().startswith("{"):
        try:
            raw = json.loads(raw)
        except Exception:
            raw = {}
    if not isinstance(raw, dict):
        raw = {}
    pin_clean = re.sub(r"\D", "", str(raw.get("pin") or "").strip())[:8]
    enabled_val = raw.get("enabled")
    auto_mid_val = raw.get("auto_logout_midnight")
    return {
        "enabled": True if enabled_val is None else bool(enabled_val),
        "pin": pin_clean,
        "auto_logout_midnight": True if auto_mid_val is None else bool(auto_mid_val),
    }


def is_configured_emergency_number(callee: str, settings_db: dict) -> bool:
    clean = re.sub(r"[^0-9]", "", str(callee or "").strip())
    if not clean:
        return False
    pbx_cfg = settings_db.get("pbx", {}) if isinstance(settings_db.get("pbx"), dict) else {}
    num_plan = pbx_cfg.get("numbering_plan", {}) if isinstance(pbx_cfg.get("numbering_plan"), dict) else {}
    em_cfg = normalize_emergency_config(num_plan.get("emergency_numbers"))
    return clean in em_cfg["numbers"]


def build_ordered_outbound_trunks(
    active_trunks: List[Dict[str, Any]],
    matched_rule: Optional[Dict[str, Any]] = None,
    preferred_trunk: str = "",
) -> List[Dict[str, Any]]:
    """
    Returns ordered deduplicated list of active trunks for outbound failover:
    - If preferred_trunk is specified (e.g. Emergency Number preferred trunk), puts it first, followed by remaining active trunks.
    - If matched_rule specifies trunk_ids/trunks, returns those active trunks in exact top-to-bottom UI order!
      (Does NOT append unconfigured trunks when a rule explicitly defines allowed trunks, preserving admin routing intent;
       falls back to all active trunks only if none of the rule's trunk references exist.)
    - Otherwise returns active trunks starting with primary trunk ('908503607390' or index 0).
    """
    if not active_trunks:
        return []

    ordered: List[Dict[str, Any]] = []
    seen_keys = set()

    def _trunk_key(t_obj: dict) -> str:
        return f"{t_obj.get('id') or ''}:{t_obj.get('trunk_name') or t_obj.get('name') or ''}"

    def _add_cand(t_obj: Optional[dict]):
        if not t_obj:
            return
        tk = _trunk_key(t_obj)
        if tk not in seen_keys:
            seen_keys.add(tk)
            ordered.append(t_obj)

    def _find_trunk(ref_str: str) -> Optional[dict]:
        r = str(ref_str or "").strip()
        if not r:
            return None
        for t in active_trunks:
            if (
                str(t.get("id") or "").strip() == r
                or str(t.get("trunk_name") or "").strip() == r
                or str(t.get("name") or "").strip() == r
            ):
                return t
        return None

    if preferred_trunk:
        _add_cand(_find_trunk(preferred_trunk))
        for t in active_trunks:
            _add_cand(t)
        return ordered

    if isinstance(matched_rule, dict):
        r_trunks = (
            matched_rule.get("trunk_ids")
            or matched_rule.get("trunks")
            or ([matched_rule.get("trunk_id")] if matched_rule.get("trunk_id") else [])
        )
        if isinstance(r_trunks, list) and len(r_trunks) > 0:
            for t_ref in r_trunks:
                _add_cand(_find_trunk(str(t_ref)))
            if ordered:
                return ordered

    primary = next((t for t in active_trunks if str(t.get("trunk_name")) == "908503607390"), active_trunks[0])
    _add_cand(primary)
    for t in active_trunks:
        _add_cand(t)
    return ordered


def extract_peer_from_channel(channel_name: str) -> str:
    """
    Extracts canonical Hot-Desk / physical device key from an Asterisk channel name:
      - PJSIP/<peer>-00001 -> "<peer>" (backward-compatible PJSIP endpoint key)
      - IAX2/<peer>-00001  -> "<peer>"
      - SCCP/<line>-00001  -> "SCCP/<line>" (collision-free Cisco Skinny / chan_sccp key)
      - SIP/<peer>-00001   -> "SIP/<peer>"  (collision-free Cisco / chan_sip key)
    """
    ch = str(channel_name or "").strip()
    if not ch:
        return ""
    m = re.match(r"^(PJSIP|SIP|SCCP|IAX2)/([^-\;@/]+)", ch, re.IGNORECASE)
    if not m:
        return ""
    tech = m.group(1).strip().upper()
    peer = m.group(2).strip()
    if not peer:
        return ""
    if tech in ("SCCP", "SIP"):
        return f"{tech}/{peer}"
    return peer


def extract_raw_peer_from_channel(channel_name: str) -> str:
    """Returns bare endpoint/line token without technology prefix (e.g. '1000' from 'SCCP/1000-0001')."""
    ch = str(channel_name or "").strip()
    if not ch:
        return ""
    m = re.match(r"^(?:PJSIP|SIP|SCCP|IAX2)/([^-\;@/]+)", ch, re.IGNORECASE)
    return m.group(1).strip() if m else ""


def get_hotdesk_device_driver(device_key: str) -> str:
    k = str(device_key or "").strip().upper()
    if k.startswith("SCCP/"):
        return "sccp"
    if k.startswith("SIP/"):
        return "chan_sip"
    return "pjsip"


def resolve_hotdesk_session_for_channel(channel_name: str, settings_db: dict) -> Optional[Dict[str, Any]]:
    peer_key = extract_peer_from_channel(channel_name)
    if not peer_key:
        return None
    sessions = settings_db.get("hotdesk_sessions")
    if not isinstance(sessions, dict):
        return None
    peer_low = peer_key.lower()
    # 1. Exact canonical match first (e.g. "sccp/1000", "sip/1000", or "ab8kp2x9")
    for dev_key, sess in sessions.items():
        if str(dev_key or "").strip().lower() == peer_low and isinstance(sess, dict):
            if sess.get("extension"):
                return sess
    # 2. Backward-compatibility fallback for legacy unprefixed chan_sip keys only if driver matches
    if "/" in peer_key:
        tech_prefix, bare_peer = peer_key.split("/", 1)
        bare_low = bare_peer.strip().lower()
        expected_drv = "sccp" if tech_prefix.upper() == "SCCP" else "chan_sip"
        for dev_key, sess in sessions.items():
            if str(dev_key or "").strip().lower() == bare_low and isinstance(sess, dict):
                sess_drv = str(sess.get("device_driver") or "").strip().lower()
                if sess.get("extension") and sess_drv == expected_drv:
                    return sess
    return None


def cleanup_expired_midnight_hotdesk_sessions(
    settings_db: dict,
    save_fn=None,
    log_fn=None,
    on_logout_fn=None,
) -> List[Dict[str, Any]]:
    """
    Removes any Hot-Desk sessions whose auto_logout_midnight is True and whose Turkish local start date
    is earlier than today's Turkish calendar date (00:00:00 Europe/Istanbul).
    """
    sessions = settings_db.get("hotdesk_sessions")
    if not isinstance(sessions, dict) or not sessions:
        return []
    today_tr = get_tr_date_str()
    expired_items: List[Dict[str, Any]] = []
    for dev_key in list(sessions.keys()):
        sess = sessions.get(dev_key)
        if not isinstance(sess, dict):
            sessions.pop(dev_key, None)
            continue
        if not bool(sess.get("auto_logout_midnight", True)):
            continue
        started_date = str(sess.get("started_date_tr") or "").strip()
        if not started_date:
            sess["started_date_tr"] = today_tr
            continue
        if started_date < today_tr:
            exp_copy = dict(sess)
            exp_copy.setdefault("device_sip_username", str(dev_key).strip())
            expired_items.append(exp_copy)
            sessions.pop(dev_key, None)

    if expired_items:
        if callable(save_fn):
            try:
                save_fn(settings_db)
            except Exception:
                pass
        for exp in expired_items:
            if callable(on_logout_fn):
                try:
                    on_logout_fn(str(exp.get("device_sip_username") or ""), exp)
                except Exception:
                    pass
            if callable(log_fn):
                try:
                    log_fn(
                        "HOTDESK",
                        "INFO",
                        f"Gece 00:00 otomatik Hot-Desk oturum kapatma: Dahili {exp.get('extension')} -> Cihaz {exp.get('device_sip_username')}",
                    )
                except Exception:
                    pass
    return expired_items


def check_user_has_pause_recording_perm(user_dict: Optional[dict], settings_db: dict) -> bool:
    if not isinstance(user_dict, dict):
        return False
    role_code = str(user_dict.get("role") or "agent").strip()
    role_low = role_code.lower()
    if role_low in ("admin", "superadmin"):
        return True
    roles_list = settings_db.get("roles") or []
    matched_role = next(
        (r for r in roles_list if isinstance(r, dict) and str(r.get("role_code") or "").strip().lower() == role_low),
        None,
    )
    if matched_role and isinstance(matched_role.get("permissions"), list):
        perms = matched_role["permissions"]
        if "*" in perms or "call_panel:pause_recording" in perms:
            return True
        return False
    return False


def evaluate_boss_secretary_target(
    boss_user_dict: dict,
    caller_ext: str,
    channel_name: str,
    settings_db: dict,
    registered_endpoints: Any = None,
) -> Optional[str]:
    """
    Evaluates Boss/Secretary filter for `boss_user_dict`:
    - Returns None if Boss/Secretary mode is disabled, no secretary configured, or caller is Secretary / VIP!
    - Otherwise returns the target Secretary extension to intercept the call.
    """
    bs_cfg = normalize_boss_secretary_config(boss_user_dict.get("boss_secretary"))
    if not bs_cfg["enabled"] or not bs_cfg["secretaries"]:
        return None

    boss_ext = str(boss_user_dict.get("extension") or "").strip()
    eff_caller = str(caller_ext or "").strip()

    # Check Hot-Desk identity or SIP peer identity on calling channel
    hd_sess = resolve_hotdesk_session_for_channel(channel_name, settings_db)
    if hd_sess and hd_sess.get("extension"):
        eff_caller = str(hd_sess["extension"]).strip()
    elif channel_name:
        try:
            from backend.services.ami_manager import _extract_ext_from_channel
            ch_ext = _extract_ext_from_channel(channel_name)
            if ch_ext:
                eff_caller = ch_ext
        except Exception:
            pass

    if eff_caller and (
        eff_caller == boss_ext
        or eff_caller in bs_cfg["secretaries"]
        or eff_caller in bs_cfg["vip_whitelist"]
    ):
        return None

    # Prefer an online/registered secretary if multiple secretaries are configured
    if registered_endpoints is not None and len(bs_cfg["secretaries"]) > 1:
        from backend.services.autoprovision_service import normalize_user_sip_devices
        users_all = settings_db.get("users") or []
        for sec_ext in bs_cfg["secretaries"]:
            if sec_ext == boss_ext:
                continue
            if sec_ext in registered_endpoints:
                return sec_ext
            sec_u = next((u for u in users_all if isinstance(u, dict) and str(u.get("extension") or "").strip() == sec_ext), None)
            if sec_u:
                for sdev in normalize_user_sip_devices(sec_u):
                    if sdev.get("is_active") is not False and str(sdev.get("sip_username") or "").strip() in registered_endpoints:
                        return sec_ext

    for sec_ext in bs_cfg["secretaries"]:
        if sec_ext and sec_ext != boss_ext:
            return sec_ext
    return None


def compute_wav_duration_seconds(filepath: str) -> int:
    if not filepath or not os.path.exists(filepath):
        return 0
    try:
        with wave.open(filepath, "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            if rate > 0:
                return max(1, int(round(frames / float(rate))))
    except Exception:
        try:
            sz = os.path.getsize(filepath)
            if sz > 44:
                return max(1, int((sz - 44) / 16000))
        except Exception:
            pass
    return 0


async def send_voicemail_email_notification(
    to_email: str,
    user_full_name: str,
    extension: str,
    caller_number: str,
    duration_seconds: int,
    wav_path: str,
    created_at_utc: datetime.datetime,
    settings_db: dict,
    transcript: Optional[str] = None,
    caller_name: Optional[str] = None,
) -> bool:
    to_addr = str(to_email or "").strip()
    if not to_addr or "@" not in to_addr:
        return False
    try:
        import html as _html
        from backend.services.notification_service import (
            normalize_smtp_host_and_port,
            deliver_mime_message_sync,
            render_nornia_email_html,
            build_nornia_mime_message,
        )
        channels_cfg = settings_db.get("channels") or {}
        smtp_user = str(channels_cfg.get("email_smtp_user") or "").strip()
        smtp_pass = str(channels_cfg.get("email_smtp_pass") or "").strip()
        smtp_host, smtp_port = normalize_smtp_host_and_port(
            channels_cfg.get("email_smtp_host", ""),
            channels_cfg.get("email_smtp_port", 587),
            smtp_user,
        )
        use_tls = bool(channels_cfg.get("email_use_tls", True))
        from_name = str(channels_cfg.get("email_from_name") or "Nornia").strip()
        if not smtp_host or not smtp_user:
            return False

        dt_tr = created_at_utc.replace(tzinfo=datetime.timezone.utc).astimezone(TR_TZ)
        time_str = dt_tr.strftime("%d.%m.%Y %H:%M:%S")
        safe_name = _html.escape(str(user_full_name or extension).strip())
        safe_ext = _html.escape(str(extension or "-").strip())
        caller_num_clean = str(caller_number or "-").strip()
        caller_name_clean = str(caller_name or "").strip()
        if caller_name_clean and caller_name_clean.lower() != caller_num_clean.lower():
            caller_line_plain = f"{caller_num_clean} ({caller_name_clean})"
            safe_caller_html = (
                f"{_html.escape(caller_num_clean)} "
                f"<span style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 600; color: #334155;\">({_html.escape(caller_name_clean)})</span>"
            )
            subject = f"Nornia — Yeni Sesli Mesaj ({caller_num_clean} — {caller_name_clean})"
        else:
            caller_line_plain = caller_num_clean
            safe_caller_html = _html.escape(caller_num_clean)
            subject = f"Nornia — Yeni Sesli Mesaj ({caller_num_clean})"

        transcript_clean = str(transcript or "").strip()
        transcript_plain = f"\n- Mesaj Metni (AI Deşifre):\n  \"{transcript_clean}\"\n" if transcript_clean else ""
        transcript_html = (
            f"""
        <div style="background: #f1f5f9; border-left: 3px solid #0f172a; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px;">
          <div style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px;">Sesli Mesaj Metni (AI Deşifre)</div>
          <p style="margin: 0; font-size: 13px; color: #0f172a; line-height: 1.6; white-space: pre-wrap;">{_html.escape(transcript_clean)}</p>
        </div>
            """
            if transcript_clean
            else ""
        )

        body_plain = (
            f"Merhaba {user_full_name or extension},\n\n"
            f"Dahili hattınıza ({extension}) yeni bir sesli mesaj bırakıldı.\n\n"
            f"- Arayan Numara: {caller_line_plain}\n"
            f"- Dahili: {extension}\n"
            f"- Tarih / Saat: {time_str} (TSİ)\n"
            f"- Mesaj Süresi: {duration_seconds} saniye\n"
            f"{transcript_plain}\n"
            f"Ses kaydı bu e-postanın ekinde (.wav) yer almaktadır. Ayrıca Web Panel > Sesli Posta sekmesinden veya masa telefonunuzdan *97 tuşlayarak dinleyebilirsiniz.\n"
            f"— Nornia\n"
        )
        body_html = f"""
        <p style="margin: 0 0 22px 0; font-size: 13.5px; color: #475569; line-height: 1.65;">
          Merhaba <strong>{safe_name}</strong>, dahili hattınıza (<strong>{safe_ext}</strong>) yeni bir sesli mesaj bırakıldı.
        </p>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px; margin-bottom: 20px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr>
              <td style="padding: 6px 0; color: #64748b; width: 42%; border-bottom: 1px solid #eef2f6;">Arayan Numara</td>
              <td style="padding: 6px 0; font-weight: 700; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; text-align: right; border-bottom: 1px solid #eef2f6;">{safe_caller_html}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; border-bottom: 1px solid #eef2f6;">Dahili Numara</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; text-align: right; border-bottom: 1px solid #eef2f6;">{safe_ext}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; border-bottom: 1px solid #eef2f6;">Tarih / Saat</td>
              <td style="padding: 6px 0; font-weight: 500; color: #334155; text-align: right; border-bottom: 1px solid #eef2f6;">{time_str} (TSİ)</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b;">Mesaj Süresi</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a; text-align: right;">{duration_seconds} saniye</td>
            </tr>
          </table>
        </div>
        {transcript_html}
        <p style="margin: 0; font-size: 12.5px; color: #64748b; line-height: 1.6;">
          Ses kaydı bu e-postanın ekinde (<strong>.wav</strong>) yer almaktadır. Dilerseniz Web Panel &gt; Sesli Posta sekmesinden veya masa telefonunuzdan <strong>*97</strong> tuşlayarak da dinleyebilirsiniz.
        </p>"""

        html_content = render_nornia_email_html(
            subtitle="Sesli Mesaj (Voicemail)",
            title="Yeni Sesli Mesajınız Var",
            body_html=body_html,
            footer_note="Otomatik Sesli Mesaj Bildirimi",
        )

        attachments = []
        if wav_path and os.path.exists(wav_path) and os.path.isfile(wav_path):
            fname = f"sesli_mesaj_{extension}_{caller_number}_{dt_tr.strftime('%Y%m%d_%H%M%S')}.wav"
            with open(wav_path, "rb") as f:
                attachments.append((fname, f.read()))

        msg = build_nornia_mime_message(
            from_email=smtp_user,
            to_list=[to_addr],
            subject=subject,
            plain_body=body_plain,
            html_body=html_content,
            from_name=from_name,
            attachments=attachments,
            is_notification=True,
        )

        res = await asyncio.to_thread(
            deliver_mime_message_sync,
            smtp_host,
            smtp_port,
            smtp_user,
            smtp_pass,
            use_tls,
            [to_addr],
            msg.as_string(),
        )
        return res.get("status") == "success"
    except Exception as e_vm_mail:
        print(f"[Voicemail Email Warning]: {e_vm_mail}")
        return False


def sanitize_trunk_name_safe(name: Any) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_\-.]", "_", str(name or "trunk").strip())
    return clean or "trunk"


def _parse_pjsip_registrations_cli_output(raw_text: str) -> Dict[str, str]:
    """
    Parses `asterisk -rx 'pjsip show registrations'` output into {reg_object_lower: status_lower}.
    Example row:
      908503607390-reg/sip:ikonsip.com:5060   908503607390-auth   Registered   (exp. 3412s)
    """
    reg_map: Dict[str, str] = {}
    known_statuses = {"registered", "unregistered", "rejected", "attempting", "stopped"}
    for line in (raw_text or "").splitlines():
        ls = line.strip()
        if not ls or ls.startswith("<") or ls.startswith("=") or ls.lower().startswith("objects found") or ls.lower().startswith("no objects"):
            continue
        parts = ls.split()
        if len(parts) < 3 or "/" not in parts[0]:
            continue
        reg_name = parts[0].split("/", 1)[0].strip().lower()
        if not reg_name:
            continue
        matched_st = ""
        for tok in parts[1:]:
            tl = tok.strip().lower()
            if tl in known_statuses:
                matched_st = tl
                break
        if matched_st:
            reg_map[reg_name] = matched_st
    return reg_map


def _parse_pjsip_registration_detail_cli_output(raw_text: str) -> str:
    """
    Parses `asterisk -rx 'pjsip show registration <name>-reg'` output and returns status_lower or ''.
    """
    if not raw_text or "Unable to find object" in raw_text or "No objects found" in raw_text:
        return ""
    m_param = re.search(r"^\s*status\s*:\s*([A-Za-z]+)", raw_text, re.IGNORECASE | re.MULTILINE)
    if m_param:
        return m_param.group(1).strip().lower()
    summary_map = _parse_pjsip_registrations_cli_output(raw_text)
    if summary_map:
        return next(iter(summary_map.values()))
    return ""


def _parse_pjsip_contacts_cli_output(raw_text: str) -> Dict[str, List[str]]:
    """
    Parses `asterisk -rx 'pjsip show contacts'` or `pjsip show aor <aor>` output into
    {aor_name_lower: [status_lower, ...]}.
    Example row:
      Contact:  test-aor/sip:1.2.3.4:5060   88a12b33c9 Unavail   0.000
    """
    aor_map: Dict[str, List[str]] = {}
    known_contact_states = {"avail", "unavail", "unknown", "nonqual", "created", "removed", "reachable", "unreachable"}
    for line in (raw_text or "").splitlines():
        ls = line.strip()
        if not ls.startswith("Contact:"):
            continue
        rest = ls[len("Contact:"):].strip()
        if not rest or rest.startswith("<"):
            continue
        parts = rest.split()
        if len(parts) < 3:
            continue
        aor_name = parts[0].split("/", 1)[0].strip().lower()
        if not aor_name:
            continue
        matched_st = ""
        for tok in parts[1:]:
            tl = tok.strip().lower()
            if tl in known_contact_states:
                matched_st = tl
                break
        if matched_st:
            aor_map.setdefault(aor_name, []).append(matched_st)
    return aor_map


def _collect_asterisk_cli_trunk_snapshot(trunks_list: List[dict]) -> Tuple[bool, Dict[str, str], Dict[str, List[str]]]:
    """
    Runs Asterisk CLI commands synchronously (meant to be invoked via asyncio.to_thread)
    to gather live PJSIP registration states and AOR contact qualify states.
    """
    import subprocess

    def _run_cli(cmd_str: str, timeout_s: float = 2.0) -> Tuple[bool, str]:
        try:
            proc = subprocess.run(
                ["asterisk", "-rx", cmd_str],
                capture_output=True,
                text=True,
                timeout=timeout_s,
                check=False,
            )
            out = (proc.stdout or proc.stderr or "").strip()
            if proc.returncode == 0 and "Unable to connect to remote asterisk" not in out:
                return True, out
        except FileNotFoundError:
            pass
        except Exception:
            return False, ""

        try:
            proc_d = subprocess.run(
                ["docker", "exec", "ai_pbx_asterisk", "asterisk", "-rx", cmd_str],
                capture_output=True,
                text=True,
                timeout=timeout_s,
                check=False,
            )
            out_d = (proc_d.stdout or proc_d.stderr or "").strip()
            if proc_d.returncode == 0 and "Unable to connect to remote asterisk" not in out_d:
                return True, out_d
        except Exception:
            pass
        return False, ""

    ok_reg, raw_regs = _run_cli("pjsip show registrations", 2.0)
    ok_con, raw_cons = _run_cli("pjsip show contacts", 2.0)
    if not ok_reg and not ok_con:
        return False, {}, {}

    reg_map = _parse_pjsip_registrations_cli_output(raw_regs) if ok_reg else {}
    aor_map = _parse_pjsip_contacts_cli_output(raw_cons) if ok_con else {}

    for t in trunks_list or []:
        if not isinstance(t, dict) or t.get("is_active", True) is False:
            continue
        raw_name = t.get("trunk_name") or t.get("name") or "trunk"
        safe_name = sanitize_trunk_name_safe(raw_name)
        t_type = str(t.get("trunk_type") or "register").strip().lower()
        if t_type == "ip":
            t_type = "peer"

        if t_type == "register":
            reg_key = f"{safe_name}-reg".lower()
            if reg_key not in reg_map:
                ok_d, raw_d = _run_cli(f"pjsip show registration {safe_name}-reg", 1.5)
                if ok_d:
                    det_st = _parse_pjsip_registration_detail_cli_output(raw_d)
                    if det_st:
                        reg_map[reg_key] = det_st
        else:
            aor_key = f"{safe_name}-aor".lower()
            if aor_key not in aor_map:
                ok_a, raw_a = _run_cli(f"pjsip show aor {safe_name}-aor", 1.5)
                if ok_a and "Unable to find object" not in raw_a:
                    parsed_a = _parse_pjsip_contacts_cli_output(raw_a)
                    for k_a, v_a in parsed_a.items():
                        aor_map.setdefault(k_a, []).extend(v_a)
            if t_type == "account":
                acc_user = sanitize_trunk_name_safe(str(t.get("username") or "").strip())
                if acc_user and acc_user.lower() != safe_name.lower() and acc_user.lower() not in aor_map:
                    ok_u, raw_u = _run_cli(f"pjsip show aor {acc_user}", 1.5)
                    if ok_u and "Unable to find object" not in raw_u:
                        parsed_u = _parse_pjsip_contacts_cli_output(raw_u)
                        for k_u, v_u in parsed_u.items():
                            aor_map.setdefault(k_u, []).extend(v_u)

    return True, reg_map, aor_map


async def inspect_live_trunks_pjsip_status(trunks_list: List[dict]) -> Dict[Any, str]:
    """
    Evaluates real-time Asterisk PJSIP trunk status for all trunk types:
      - 'register': checks PJSIP outbound registration (`<name>-reg` == 'Registered').
      - 'peer' / 'ip': checks PJSIP AOR SIP OPTIONS qualify status (`<name>-aor` == 'Avail' / 'Reachable').
      - 'account': checks inbound registered contacts on `<name>-aor` / `<username>`.
      - disabled trunks (`is_active == False`): returns 'passive'.
    Never uses DNS/socket.gethostbyname to mark unreachable IPs (like 1.2.3.4) as active.
    """
    status_dict: Dict[Any, str] = {}
    if not trunks_list:
        return status_dict

    cli_ok, reg_map, aor_map = await asyncio.to_thread(_collect_asterisk_cli_trunk_snapshot, trunks_list)
    ami_ok = False

    if not cli_ok:
        try:
            from backend.services.ami_manager import get_ami_manager, _iter_ami_responses
            manager = await get_ami_manager()
            if manager:
                try:
                    res_reg = await asyncio.wait_for(
                        manager.send_action({"Action": "PJSIPShowRegistrationsOutbound"}),
                        timeout=2.5,
                    )
                    if res_reg is not None:
                        ami_ok = True
                    for ev in _iter_ami_responses(res_reg):
                        if not hasattr(ev, "get"):
                            continue
                        obj_name = str(ev.get("ObjectName") or ev.get("Registration") or "").strip().lower()
                        st_val = str(ev.get("Status") or "").strip().lower()
                        if obj_name and st_val:
                            reg_map[obj_name] = st_val
                except Exception:
                    pass

                try:
                    res_con = await asyncio.wait_for(
                        manager.send_action({"Action": "PJSIPShowContacts"}),
                        timeout=2.5,
                    )
                    if res_con is not None:
                        ami_ok = True
                    for ev in _iter_ami_responses(res_con):
                        if not hasattr(ev, "get"):
                            continue
                        aor_name = str(ev.get("AOR") or ev.get("Endpoint") or "").strip().lower()
                        st_val = str(ev.get("Status") or ev.get("ContactStatus") or "").strip().lower()
                        if aor_name and st_val:
                            aor_map.setdefault(aor_name, []).append(st_val)
                except Exception:
                    pass
        except Exception:
            pass

    ast_reachable = cli_ok or ami_ok

    for t in trunks_list:
        if not isinstance(t, dict):
            continue
        trunk_id = t.get("id")
        if trunk_id is None:
            continue

        if t.get("is_active", True) is False:
            status_dict[trunk_id] = "passive"
            continue

        if not ast_reachable:
            status_dict[trunk_id] = "inactive"
            continue

        raw_name = t.get("trunk_name") or t.get("name") or "trunk"
        safe_name = sanitize_trunk_name_safe(raw_name)
        t_type = str(t.get("trunk_type") or "register").strip().lower()
        if t_type == "ip":
            t_type = "peer"

        host = str(t.get("host") or "").strip()
        username = str(t.get("username") or "").strip()

        if t_type == "register":
            if not host or not username:
                status_dict[trunk_id] = "inactive"
                continue
            reg_st = reg_map.get(f"{safe_name}-reg".lower(), "")
            if reg_st == "registered":
                status_dict[trunk_id] = "registered"
            elif reg_st == "attempting":
                status_dict[trunk_id] = "trying"
            else:
                status_dict[trunk_id] = "inactive"

        elif t_type == "peer":
            if not host:
                status_dict[trunk_id] = "inactive"
                continue
            c_states = aor_map.get(f"{safe_name}-aor".lower(), [])
            if any(s in ("avail", "reachable") for s in c_states):
                status_dict[trunk_id] = "active"
            elif any(s == "unknown" for s in c_states):
                status_dict[trunk_id] = "trying"
            else:
                status_dict[trunk_id] = "inactive"

        elif t_type == "account":
            c_states = list(aor_map.get(f"{safe_name}-aor".lower(), []))
            acc_user = sanitize_trunk_name_safe(username) if username else ""
            if acc_user and acc_user.lower() != safe_name.lower():
                c_states.extend(aor_map.get(acc_user.lower(), []))
            if any(s in ("avail", "reachable", "nonqual", "nonqualified", "created", "registered") for s in c_states):
                status_dict[trunk_id] = "registered"
            else:
                status_dict[trunk_id] = "inactive"
        else:
            status_dict[trunk_id] = "inactive"

    return status_dict


# ==============================================================================
# DISTINCTIVE RINGTONE (ALERT-INFO) CONFIGURATION & RESOLVER
# ==============================================================================

DEFAULT_DISTINCTIVE_RING_CONFIG: Dict[str, Any] = {
    "enabled": False,
    "auto_internal_external": True,
    "vip_contacts_enabled": True,
    "profiles": {
        "internal": {
            "id": "internal",
            "label": "İç Hat Araması",
            "description": "Şirket içi dahili abonelerden gelen aramalar için kısa, yumuşak çalma.",
            "enabled": True,
            "ringer_index": 2,
            "bellcore": "dr2",
            "alert_token": "internal",
        },
        "external": {
            "id": "external",
            "label": "Dış Hat / Müşteri",
            "description": "Standart dış hat ve müşteri aramaları için kurumsal zil sesi.",
            "enabled": True,
            "ringer_index": 1,
            "bellcore": "dr1",
            "alert_token": "external",
        },
        "vip": {
            "id": "vip",
            "label": "VIP / Öncelikli Çağrı",
            "description": "VIP rehber kişileri, yönetim veya özel DID hatları için ayırt edici melodi.",
            "enabled": True,
            "ringer_index": 5,
            "bellcore": "dr3",
            "alert_token": "vip",
        },
        "queue": {
            "id": "queue",
            "label": "Kuyruk / Çağrı Merkezi",
            "description": "ACD kuyruklarından veya çalma gruplarından yönlendirilen çağrılar.",
            "enabled": True,
            "ringer_index": 3,
            "bellcore": "dr4",
            "alert_token": "queue",
        },
        "urgent": {
            "id": "urgent",
            "label": "Acil / Kapı İnterkomu",
            "description": "Acil hat, güvenlik veya kapı telefonları için hızlı uyarı zili.",
            "enabled": True,
            "ringer_index": 8,
            "bellcore": "dr5",
            "alert_token": "urgent",
        },
    },
}

VALID_RING_PROFILE_IDS = ("internal", "external", "vip", "queue", "urgent")
VALID_BELLCORE_CODES = ("dr1", "dr2", "dr3", "dr4", "dr5")


def normalize_distinctive_ring_config(raw: Any) -> Dict[str, Any]:
    if isinstance(raw, str) and raw.strip().startswith("{"):
        try:
            raw = json.loads(raw)
        except Exception:
            raw = {}
    if not isinstance(raw, dict):
        raw = {}
    raw_profiles = raw.get("profiles") if isinstance(raw.get("profiles"), dict) else {}
    norm_profiles: Dict[str, Dict[str, Any]] = {}
    for pid, defaults in DEFAULT_DISTINCTIVE_RING_CONFIG["profiles"].items():
        src = raw_profiles.get(pid) if isinstance(raw_profiles.get(pid), dict) else {}
        try:
            r_idx = max(1, min(10, int(src.get("ringer_index", defaults["ringer_index"]))))
        except Exception:
            r_idx = defaults["ringer_index"]
        bc = str(src.get("bellcore") or defaults["bellcore"]).strip().lower()
        if bc not in VALID_BELLCORE_CODES:
            bc = defaults["bellcore"]
        tok = re.sub(r"[^a-z0-9_-]", "", str(src.get("alert_token") or defaults["alert_token"]).strip().lower()) or defaults["alert_token"]
        norm_profiles[pid] = {
            "id": pid,
            "label": str(src.get("label") or defaults["label"]).strip() or defaults["label"],
            "description": str(src.get("description") or defaults["description"]).strip() or defaults["description"],
            "enabled": src.get("enabled", True) is not False,
            "ringer_index": r_idx,
            "bellcore": bc,
            "alert_token": tok,
        }
    return {
        "enabled": bool(raw.get("enabled", False)),
        "auto_internal_external": raw.get("auto_internal_external", True) is not False,
        "vip_contacts_enabled": raw.get("vip_contacts_enabled", True) is not False,
        "profiles": norm_profiles,
    }


def resolve_distinctive_ring_profile(
    cfg_raw: Any,
    explicit_profile: str = "",
    is_vip_caller: bool = False,
    source_type: str = "",
    caller_number: str = "",
) -> Dict[str, Any]:
    """
    Resolves the active distinctive ringtone profile for an incoming/internal call.
    Priority:
      1. Explicit override (e.g. from Inbound Rule, Queue, Ring Group: 'vip', 'urgent', 'queue', 'external', 'internal')
      2. VIP Contact caller (if vip_contacts_enabled)
      3. Queue / Ring Group source_type ('queue')
      4. Auto internal vs external detection (if auto_internal_external)
    Returns {"active": bool, "profile": str, "alert_token": str, "bellcore": str, "ringer_index": int}.
    """
    cfg = normalize_distinctive_ring_config(cfg_raw)
    if not cfg.get("enabled"):
        return {"active": False, "profile": "", "alert_token": "", "bellcore": "", "ringer_index": 1}

    profiles = cfg["profiles"]
    exp = str(explicit_profile or "").strip().lower()
    chosen = ""

    if exp in VALID_RING_PROFILE_IDS:
        chosen = exp
    elif is_vip_caller and cfg.get("vip_contacts_enabled", True):
        chosen = "vip"
    elif str(source_type or "").strip().lower() in ("queue", "ring_group"):
        chosen = "queue"
    elif cfg.get("auto_internal_external", True):
        src_low = str(source_type or "").strip().lower()
        if src_low == "internal":
            chosen = "internal"
        elif src_low in ("inbound", "external", "did"):
            chosen = "external"
        else:
            c_digits = re.sub(r"\D+", "", str(caller_number or "").strip())
            if c_digits and 2 <= len(c_digits) <= 5:
                chosen = "internal"
            elif c_digits and len(c_digits) >= 7:
                chosen = "external"

    if not chosen or chosen not in profiles:
        return {"active": False, "profile": "", "alert_token": "", "bellcore": "", "ringer_index": 1}

    p_obj = profiles[chosen]
    if not p_obj.get("enabled", True):
        return {"active": False, "profile": "", "alert_token": "", "bellcore": "", "ringer_index": 1}

    return {
        "active": True,
        "profile": chosen,
        "alert_token": p_obj["alert_token"],
        "bellcore": p_obj["bellcore"],
        "ringer_index": p_obj["ringer_index"],
    }


