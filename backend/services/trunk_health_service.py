"""
Nornia PBX — Proactive SIP Trunk Health & Latency Email Alert Monitor.

Polls Asterisk PJSIP trunk registrations & qualify RTT every 30 seconds:
  - Debounced Outage Detection (2 consecutive down checks -> email alert)
  - Automatic Recovery Notification with exact outage duration
  - High Qualify RTT Warning (exceeding configured ms threshold, 15m cooldown)

Uses existing SMTP configuration via backend.services.email_service.send_email_message().
"""

import asyncio
import datetime
import re
import shutil
import socket
import subprocess
import time
from typing import Any, Dict, List, Optional, Tuple


_monitor_started = False
_trunk_state: Dict[str, Dict[str, Any]] = {}


def _sanitize_name(raw: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "_", str(raw or "").strip())


def _resolve_alert_recipients(override_emails: str = "") -> List[str]:
    from backend.main import settings_db
    pbx_cfg = settings_db.get("pbx", {}) or {}
    notif_cfg = settings_db.get("email_notifications", {}) or {}
    chan_cfg = settings_db.get("channels", {}) or {}

    raw = str(override_emails or pbx_cfg.get("trunk_alert_emails") or "").strip()
    if not raw:
        raw = str(
            notif_cfg.get("recipient_email")
            or notif_cfg.get("alert_email")
            or notif_cfg.get("smtp_user")
            or chan_cfg.get("email_smtp_user")
            or ""
        ).strip()
    parts = [p.strip() for p in re.split(r"[,;\s]+", raw) if "@" in p.strip()]
    return list(dict.fromkeys(parts))


def _query_asterisk_trunk_health_sync() -> Tuple[Dict[str, str], Dict[str, Dict[str, Any]]]:
    """Reads PJSIP registrations and contact qualify status/RTT from host Asterisk."""
    ast_bin = shutil.which("asterisk")
    regs: Dict[str, str] = {}
    contacts: Dict[str, Dict[str, Any]] = {}
    if not ast_bin:
        return regs, contacts

    try:
        p1 = subprocess.run(
            [ast_bin, "-rx", "pjsip show registrations"],
            capture_output=True,
            text=True,
            timeout=2.0,
        )
        if p1.returncode == 0 and p1.stdout:
            for line in p1.stdout.splitlines():
                s = line.strip()
                if not s or s.startswith("<") or s.startswith("=") or s.startswith("Objects found"):
                    continue
                cols = s.split()
                if len(cols) >= 3:
                    reg_name = cols[0].split("/")[0].strip()
                    status = cols[-1].strip()
                    regs[reg_name] = status
                    if reg_name.endswith("-reg"):
                        regs[reg_name[:-4]] = status
    except Exception:
        pass

    try:
        p2 = subprocess.run(
            [ast_bin, "-rx", "pjsip show contacts"],
            capture_output=True,
            text=True,
            timeout=2.0,
        )
        if p2.returncode == 0 and p2.stdout:
            for line in p2.stdout.splitlines():
                s = line.strip()
                if not s or not s.startswith("Contact:"):
                    continue
                # Example: Contact:  908503607390-aor/sip:...  hash  Avail  18.420
                cols = s.split()
                if len(cols) >= 4:
                    aor_key = cols[1].split("/")[0].strip()
                    status = cols[-2].strip() if len(cols) >= 5 else cols[-1].strip()
                    rtt_raw = cols[-1].strip() if len(cols) >= 5 else ""
                    rtt_ms: Optional[float] = None
                    try:
                        val = float(rtt_raw)
                        if val >= 0:
                            rtt_ms = round(val, 2)
                    except Exception:
                        rtt_ms = None
                    rec = {"status": status, "rtt_ms": rtt_ms}
                    contacts[aor_key] = rec
                    if aor_key.endswith("-aor"):
                        contacts[aor_key[:-4]] = rec
    except Exception:
        pass

    return regs, contacts


def _fmt_duration(seconds: float) -> str:
    sec = max(0, int(round(seconds)))
    if sec < 60:
        return f"{sec} sn"
    mins, rem = divmod(sec, 60)
    if mins < 60:
        return f"{mins} dk {rem} sn"
    hrs, mins = divmod(mins, 60)
    return f"{hrs} sa {mins} dk"


async def _dispatch_trunk_email(recipients: List[str], subject: str, title: str, body: str) -> Dict[str, Any]:
    from backend.services.email_service import send_email_message
    if not recipients:
        return {"ok": False, "error": "Alıcı e-posta adresi tanımlı değil."}
    primary = recipients[0]
    cc_str = ",".join(recipients[1:]) if len(recipients) > 1 else None
    return await send_email_message(
        to_email=primary,
        cc_emails=cc_str,
        subject=subject,
        body_text=body,
        email_subtitle="Santral & SIP Trunk İzleme",
        email_title=title,
        footer_note="Nornia PBX Proaktif SIP Trunk Sağlık İzleme Servisi tarafından otomatik gönderilmiştir.",
    )


async def send_test_trunk_alert_email(override_emails: str = "") -> Dict[str, Any]:
    recipients = _resolve_alert_recipients(override_emails)
    if not recipients:
        return {
            "ok": False,
            "error": "Lütfen en az bir alıcı e-posta adresi girin veya Sistem Ayarları → E-Posta Bildirimleri bölümünü yapılandırın.",
        }
    hostname = socket.gethostname()
    now_str = (datetime.datetime.utcnow() + datetime.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M:%S")
    body = (
        f"Bu mesaj, Nornia PBX SIP Trunk kesinti ve yüksek gecikme alarm sisteminin test bildirimidir.\n\n"
        f"Sunucu: {hostname}\n"
        f"Tarih / Saat: {now_str}\n"
        f"Alıcılar: {', '.join(recipients)}\n\n"
        f"Operatör dış hatlarınızda bir kesinti (Unreachable / Rejected) veya belirlenen ms eşiği üzerinde "
        f"yüksek gecikme tespit edildiğinde bu adrese anında uyarı gönderilecektir."
    )
    res = await _dispatch_trunk_email(
        recipients=recipients,
        subject=f"[Nornia PBX] SIP Trunk Alarm Test Bildirimi ({hostname})",
        title="SIP Trunk Alarm Sistemi Aktif",
        body=body,
    )
    return {
        "ok": bool(res and (res.get("status") == "success" or res.get("success") is True)),
        "recipients": recipients,
        "result": res,
    }


async def _check_trunks_once() -> None:
    from backend.main import settings_db, add_system_log

    pbx_cfg = settings_db.get("pbx", {}) or {}
    if not bool(pbx_cfg.get("trunk_alert_enabled", False)):
        return

    recipients = _resolve_alert_recipients()
    if not recipients:
        return

    rtt_threshold = max(50, min(2000, int(pbx_cfg.get("trunk_alert_rtt_ms") or 200)))
    trunks = [
        t for t in (settings_db.get("trunks") or [])
        if isinstance(t, dict) and t.get("is_active", True) is not False
    ]
    if not trunks:
        return

    regs, contacts = await asyncio.to_thread(_query_asterisk_trunk_health_sync)
    if not regs and not contacts:
        return

    hostname = socket.gethostname()
    now_ts = time.monotonic()
    now_tr = (datetime.datetime.utcnow() + datetime.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M:%S")

    for t in trunks:
        raw_name = str(t.get("trunk_name") or t.get("name") or "").strip()
        if not raw_name:
            continue
        safe_name = _sanitize_name(raw_name)
        t_type = str(t.get("trunk_type") or "register").strip().lower()
        t_host = str(t.get("host") or "").strip()

        reg_status = regs.get(safe_name) or regs.get(raw_name) or ""
        c_info = contacts.get(safe_name) or contacts.get(raw_name) or {}
        contact_status = str(c_info.get("status") or "").strip()
        rtt_ms = c_info.get("rtt_ms")

        is_down = False
        reason = ""
        if t_type == "register" and reg_status:
            if reg_status.lower() not in ("registered",):
                is_down = True
                reason = f"SIP Kayıt Durumu: {reg_status}"
        if not is_down and contact_status:
            if contact_status.lower() in ("unavail", "unreachable", "nonqualified"):
                is_down = True
                reason = f"Bağlantı Durumu: {contact_status}"

        st = _trunk_state.setdefault(
            safe_name,
            {
                "down_streak": 0,
                "is_alerted_down": False,
                "down_since": None,
                "rtt_streak": 0,
                "last_rtt_alert_ts": 0.0,
            },
        )

        # 1) Outage & Recovery evaluation (2 consecutive failed checks debounce = ~60s)
        if is_down:
            st["down_streak"] += 1
            if st["down_streak"] == 1:
                st["down_since"] = now_ts
            if st["down_streak"] >= 2 and not st["is_alerted_down"]:
                st["is_alerted_down"] = True
                body = (
                    f"Dikkat! Operatör dış hattında kesinti tespit edildi.\n\n"
                    f"Dış Hat (Trunk): {raw_name}\n"
                    f"Operatör Sunucu: {t_host or '-'}\n"
                    f"Tespit Edilen Durum: {reason}\n"
                    f"Sunucu: {hostname}\n"
                    f"Tespit Zamanı: {now_tr}\n\n"
                    f"Lütfen internet çıkışınızı, operatör SIP erişimini ve Santral Ayarları → Dış Hatlar ekranını kontrol ediniz."
                )
                await _dispatch_trunk_email(
                    recipients=recipients,
                    subject=f"[ACİL ALARM] SIP Trunk Kesintisi: {raw_name} ({hostname})",
                    title=f"SIP Trunk Kesintisi: {raw_name}",
                    body=body,
                )
                try:
                    add_system_log("TRUNK_HEALTH", "ERROR", f"SIP Trunk kesinti alarmı gönderildi: {raw_name} ({reason})")
                except Exception:
                    pass
        else:
            if st["is_alerted_down"]:
                outage_sec = (now_ts - st["down_since"]) if st["down_since"] else 0
                body = (
                    f"Operatör dış hattı tekrar çevrimiçi oldu.\n\n"
                    f"Dış Hat (Trunk): {raw_name}\n"
                    f"Operatör Sunucu: {t_host or '-'}\n"
                    f"Güncel Durum: {reg_status or contact_status or 'Aktif'}"
                    f"{f' (RTT: {rtt_ms} ms)' if rtt_ms is not None else ''}\n"
                    f"Toplam Kesinti Süresi: {_fmt_duration(outage_sec)}\n"
                    f"Düzelme Zamanı: {now_tr}"
                )
                await _dispatch_trunk_email(
                    recipients=recipients,
                    subject=f"[DÜZELDİ] SIP Trunk Tekrar Aktif: {raw_name} ({hostname})",
                    title=f"SIP Trunk Tekrar Çevrimiçi: {raw_name}",
                    body=body,
                )
                try:
                    add_system_log("TRUNK_HEALTH", "INFO", f"SIP Trunk tekrar aktif oldu: {raw_name} (Kesinti: {_fmt_duration(outage_sec)})")
                except Exception:
                    pass
            st["down_streak"] = 0
            st["is_alerted_down"] = False
            st["down_since"] = None

            # 2) High Qualify RTT evaluation (2 consecutive breaches + 15-minute cooldown)
            if rtt_ms is not None and rtt_ms >= rtt_threshold:
                st["rtt_streak"] += 1
                if st["rtt_streak"] >= 2 and (now_ts - st["last_rtt_alert_ts"]) >= 900.0:
                    st["last_rtt_alert_ts"] = now_ts
                    body = (
                        f"Operatör dış hattında yüksek SIP gecikmesi (RTT) tespit edildi.\n\n"
                        f"Dış Hat (Trunk): {raw_name}\n"
                        f"Operatör Sunucu: {t_host or '-'}\n"
                        f"Ölçülen Gecikme (RTT): {rtt_ms} ms (Alarm Eşiği: {rtt_threshold} ms)\n"
                        f"Sunucu: {hostname}\n"
                        f"Zaman: {now_tr}\n\n"
                        f"Bu gecikme ses kalitesinde yankı veya kesintiye yol açabilir. Sistem Bilgisi → Arayüz Jitter ekranından ilgili ethernet kartını inceleyebilirsiniz."
                    )
                    await _dispatch_trunk_email(
                        recipients=recipients,
                        subject=f"[UYARI] SIP Trunk Yüksek Gecikme ({rtt_ms} ms): {raw_name}",
                        title=f"Yüksek Gecikme Uyarısı: {raw_name}",
                        body=body,
                    )
                    try:
                        add_system_log("TRUNK_HEALTH", "WARNING", f"SIP Trunk yüksek gecikme alarmı: {raw_name} ({rtt_ms} ms >= {rtt_threshold} ms)")
                    except Exception:
                        pass
            else:
                st["rtt_streak"] = 0


async def _trunk_health_loop():
    await asyncio.sleep(20)
    while True:
        try:
            await _check_trunks_once()
        except Exception as e:
            print(f"[TrunkHealth Monitor Warning]: {e}")
        await asyncio.sleep(30)


def start_trunk_health_monitor():
    global _monitor_started
    if _monitor_started:
        return
    _monitor_started = True
    try:
        asyncio.create_task(_trunk_health_loop())
    except Exception:
        _monitor_started = False
