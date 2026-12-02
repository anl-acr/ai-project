import os
import re
import ssl
import socket
import time
import asyncio
import datetime
import smtplib
from email.header import Header
from email.utils import formataddr
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.image import MIMEImage
from typing import Dict, Any, List, Optional, Tuple

_NORNIA_LOGO_BYTES_CACHE: Optional[bytes] = None


def _get_nornia_logo_png_bytes() -> Optional[bytes]:
    global _NORNIA_LOGO_BYTES_CACHE
    if _NORNIA_LOGO_BYTES_CACHE is not None:
        return _NORNIA_LOGO_BYTES_CACHE or None
    try:
        svc_dir = os.path.dirname(os.path.abspath(__file__))
        project_root = os.path.dirname(os.path.dirname(svc_dir))
        candidates = [
            os.path.join(project_root, "frontend", "public", "apple-touch-icon.png"),
            "/opt/ai-project/frontend/public/apple-touch-icon.png",
        ]
        for p in candidates:
            if os.path.exists(p) and os.path.isfile(p):
                with open(p, "rb") as f:
                    _NORNIA_LOGO_BYTES_CACHE = f.read()
                    return _NORNIA_LOGO_BYTES_CACHE
    except Exception:
        pass
    _NORNIA_LOGO_BYTES_CACHE = b""
    return None

from backend.services.whatsapp_service import send_whatsapp_message
from backend.services.audit_logger import log_event

# Default critical notification events metadata
DEFAULT_NOTIFICATION_EVENTS: Dict[str, Dict[str, Any]] = {
    "trunk_status_change": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "Dış Hat (SIP Trunk) Bağlandığında veya Koptuğunda",
        "description": "Operatör SIP Trunk dış hat bağlantısı kurulduğunda (Registered) veya koptuğunda (Unreachable / Disconnected) anında bildirim gönderir.",
        "category": "Santral & Telekom",
        "severity": "critical"
    },
    "concurrent_channels_full": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "Eş Zamanlı Çağrı Kanalı Dolduğunda / Tolerans Kanalı Devreye Girdiğinde",
        "description": "Lisanslı eş zamanlı çağrı kanalı dolup +N Tolerans Kanalı devreye girdiğinde veya maksimum kapasite aşılıp çağrı durdurulduğunda E-Mail ve WhatsApp ile uyarır.",
        "category": "Kapasite & Lisans",
        "severity": "warning"
    },
    "ai_provider_error_or_quota": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "AI Agent STT, TTS ve LLM Bağlantı Sorunlarında ve Kotaları Dolduğunda",
        "description": "Google Gemini, ElevenLabs, OpenAI, Deepgram, Anthropic veya Groq servislerinde API bağlantı hatası oluştuğunda veya tanımlı bakiye/kota tükendiğinde bildirim gönderir.",
        "category": "Yapay Zeka (AI)",
        "severity": "critical"
    },
    "system_reboot": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "Sistem Reboot Edildiğinde / Servisler Yeniden Başlatıldığında",
        "description": "Sunucu reboot edildiğinde veya AIDA arka plan ses ve santral servisleri yeniden başlatıldığında bilgi mesajı gönderir.",
        "category": "Sistem & Sunucu",
        "severity": "info"
    },
    "license_updated": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "Lisans Güncelleme İşlemi Olduğunda",
        "description": "Kriptografik lisans anahtarı yenilendiğinde, merkezi lisans sunucusundan kota/paket değişikliği yapıldığında veya lisans durumu değiştiğinde bildirir.",
        "category": "Kapasite & Lisans",
        "severity": "info"
    },
    "license_limit_reached": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "Lisanslar Son Limite Ulaştığında veya Süresi Dolmak Üzereyken",
        "description": "Kullanıcı, AI Temsilci, Kuyruk, Dış Hat vb. lisans kotaları %100 limite ulaştığında veya lisans bitiş süresine 7 günden az kaldığında uyarır.",
        "category": "Kapasite & Lisans",
        "severity": "warning"
    },
    "service_health_error": {
        "enabled": True,
        "email": True,
        "whatsapp": True,
        "title": "Sistem Genelinde Bir Serviste Sorun Oluştuğunda",
        "description": "Asterisk AMI, AudioSocket Ses Sunucusu (Port 9092), PostgreSQL Veritabanı veya Ses Kayıt (NAS) dizininde erişim/çökme sorunu yaşandığında acil bildirim gönderir.",
        "category": "Sistem & Sunucu",
        "severity": "critical"
    },
    "system_resource_high": {
        "enabled": True,
        "email": True,
        "whatsapp": False,
        "title": "Sunucu Disk, CPU veya RAM Kullanımı Kritik Eşiği Aştığında",
        "description": "Sunucu disk doluluk oranı, işlemci (CPU) veya bellek (RAM) kullanımı %90 kritik sınırını aştığında sistem yöneticisini uyarır.",
        "category": "Sistem & Sunucu",
        "severity": "warning"
    },
    "security_login_failed": {
        "enabled": True,
        "email": True,
        "whatsapp": False,
        "title": "Güvenlik İhlali & Başarısız Giriş Denemelerinde",
        "description": "Yönetici veya kullanıcı hesaplarına yönelik art arda başarısız giriş denemeleri veya yetkisiz erişim tespit edildiğinde uyarır.",
        "category": "Güvenlik",
        "severity": "warning"
    },
    "abuse_blacklist_triggered": {
        "enabled": False,
        "email": True,
        "whatsapp": False,
        "title": "Çağrıda Küfür / Suistimal Algılanıp Numara Kara Listeye Alındığında",
        "description": "AI Abuse Shield tarafından görüşme esnasında hakaret/küfür tespit edilip arayan numara otomatik engellendiğinde bilgi verir.",
        "category": "Güvenlik",
        "severity": "info"
    },
    "dialer_campaign_status": {
        "enabled": False,
        "email": True,
        "whatsapp": False,
        "title": "Otomatik Arama (Dialer) Kampanyası Tamamlandığında veya Durduğunda",
        "description": "Başlatılan dış arama kampanyası tamamlandığında veya dış hat hatası nedeniyle duraklatıldığında bildirim gönderir.",
        "category": "Santral & Telekom",
        "severity": "info"
    },
    "emergency_human_transfer": {
        "enabled": False,
        "email": True,
        "whatsapp": True,
        "title": "Kriz / Öfke Algılanıp Acil Canlı Temsilciye Aktarım Yapıldığında",
        "description": "Dinamik duygu analizi müşteride yüksek öfke tespit edip çağrıyı acil olarak insan temsilciye devrettiğinde uyarır.",
        "category": "Yapay Zeka (AI)",
        "severity": "warning"
    }
}

DEFAULT_NOTIFICATION_SETTINGS: Dict[str, Any] = {
    "enabled": True,
    "email_enabled": True,
    "email_recipients": "",
    "recipient_emails": "",
    "whatsapp_enabled": False,
    "whatsapp_recipients": "",
    "recipient_whatsapp_numbers": "",
    "use_custom_smtp": False,
    "smtp_override_enabled": False,
    "smtp_host": "",
    "smtp_port": 587,
    "smtp_user": "",
    "smtp_password": "",
    "smtp_pass": "",
    "smtp_from_name": "AIDA Sistem Bildirimi",
    "smtp_use_tls": True,
    "cooldown_minutes": 5,
    "events": DEFAULT_NOTIFICATION_EVENTS,
    "history": []
}

# Cooldown tracker in memory: { f"{tenant_id}:{event_key}": last_sent_epoch }
_LAST_NOTIFICATION_TIMES: Dict[str, float] = {}
_LAST_TRUNK_STATUS_MAP: Dict[str, bool] = {}
_LAST_AMI_CONNECTED: Optional[bool] = None


def get_tenant_notification_settings(settings_db: dict, tenant_id: str = "tenant-default") -> Dict[str, Any]:
    """Returns merged notification settings for the specified tenant."""
    tenant_map = settings_db.get("tenant_notifications", {})
    if tenant_id and tenant_id in tenant_map and isinstance(tenant_map.get(tenant_id), dict):
        raw = tenant_map.get(tenant_id, {})
    else:
        raw = settings_db.get("notifications") or settings_db.get("system_notifications") or {}

    merged = dict(DEFAULT_NOTIFICATION_SETTINGS)
    if isinstance(raw, dict):
        for k, v in raw.items():
            if k != "events":
                merged[k] = v

    # Synchronize alias fields so both frontend & backend keys always match
    emails_val = str(merged.get("email_recipients") or merged.get("recipient_emails") or "").strip()
    merged["email_recipients"] = emails_val
    merged["recipient_emails"] = emails_val

    wa_val = str(merged.get("whatsapp_recipients") or merged.get("recipient_whatsapp_numbers") or "").strip()
    merged["whatsapp_recipients"] = wa_val
    merged["recipient_whatsapp_numbers"] = wa_val

    custom_smtp = bool(merged.get("use_custom_smtp") or merged.get("smtp_override_enabled"))
    merged["use_custom_smtp"] = custom_smtp
    merged["smtp_override_enabled"] = custom_smtp

    smtp_pw = str(merged.get("smtp_password") or merged.get("smtp_pass") or "").strip()
    merged["smtp_password"] = smtp_pw
    merged["smtp_pass"] = smtp_pw

    # Deep merge events
    merged_events = {}
    raw_events = raw.get("events", {}) if isinstance(raw, dict) else {}
    for ev_key, ev_default in DEFAULT_NOTIFICATION_EVENTS.items():
        ev_copy = dict(ev_default)
        if isinstance(raw_events.get(ev_key), dict):
            user_ev = raw_events[ev_key]
            ev_copy["enabled"] = bool(user_ev.get("enabled", ev_default["enabled"]))
            ev_copy["email"] = bool(user_ev.get("email", ev_default["email"]))
            ev_copy["whatsapp"] = bool(user_ev.get("whatsapp", ev_default["whatsapp"]))
        merged_events[ev_key] = ev_copy

    merged["events"] = merged_events
    if not isinstance(merged.get("history"), list):
        merged["history"] = []
    return merged


class _IPv4SMTP(smtplib.SMTP):
    """SMTP client preferring IPv4 (AF_INET) first to avoid broken IPv6 blackholes on Linux servers."""
    def _get_socket(self, host, port, timeout):
        last_err = None
        for af in (socket.AF_INET, socket.AF_UNSPEC):
            try:
                addrs = socket.getaddrinfo(host, port, af, socket.SOCK_STREAM)
            except Exception as e:
                last_err = e
                continue
            for af_r, socktype, proto, _, sa in addrs:
                sock = None
                try:
                    sock = socket.socket(af_r, socktype, proto)
                    if timeout is not socket._GLOBAL_DEFAULT_TIMEOUT:
                        sock.settimeout(timeout)
                    if self.source_address:
                        sock.bind(self.source_address)
                    sock.connect(sa)
                    return sock
                except OSError as err:
                    last_err = err
                    if sock is not None:
                        sock.close()
        if last_err is not None:
            raise last_err
        raise OSError(f"DNS çözümlenemedi: {host}:{port}")


class _IPv4SMTP_SSL(smtplib.SMTP_SSL):
    """Implicit-TLS SMTP_SSL client preferring IPv4 (AF_INET) first with proper SNI."""
    def _get_socket(self, host, port, timeout):
        new_socket = _IPv4SMTP._get_socket(self, host, port, timeout)
        return self.context.wrap_socket(new_socket, server_hostname=self._host)


def normalize_smtp_host_and_port(raw_host: str, raw_port: Any, smtp_user: str = "") -> Tuple[str, int]:
    host = str(raw_host or "").strip()
    host = re.sub(r"^(https?|smtps?)://", "", host, flags=re.IGNORECASE).strip().rstrip("/")
    port_override = None
    if ":" in host and not host.startswith("["):
        h_part, p_part = host.rsplit(":", 1)
        if p_part.isdigit():
            host = h_part.strip()
            port_override = int(p_part)

    try:
        port = port_override if port_override is not None else int(str(raw_port or "587").strip())
    except ValueError:
        port = 587

    host_l = host.lower()
    if host_l in ("gmail.com", "googlemail.com", "smtp.google.com", "mail.google.com", "imap.gmail.com"):
        host = "smtp.gmail.com"
        if port == 993:
            port = 465
    elif not host and smtp_user:
        host = "smtp.gmail.com"

    return host, port


def deliver_mime_message_sync(
    smtp_host: str,
    smtp_port: int,
    smtp_user: str,
    smtp_pass: str,
    use_tls: bool,
    recipients: List[str],
    raw_msg_str: str
) -> Dict[str, Any]:
    """
    Resilient synchronous SMTP delivery engine:
    - Prefers IPv4 to bypass broken IPv6 routes.
    - Automatically falls back between (465 + Implicit SSL) and (587 + STARTTLS) when a firewall/ISP closes one port.
    - Falls back to unverified SSL context for corporate mail servers with self-signed/mismatched certificates.
    - Falls back to smtp.gmail.com when mail.<domain>/smtp.<domain> fails on Google Workspace domains.
    """
    smtp_host, smtp_port = normalize_smtp_host_and_port(smtp_host, smtp_port, smtp_user)

    def _effective_pass_for_host(h: str, pw: str) -> str:
        if "gmail.com" in h.lower() and re.fullmatch(r"[a-zA-Z]{4}(\s+[a-zA-Z]{4}){3}", pw):
            return pw.replace(" ", "")
        return pw

    strict_ctx = ssl.create_default_context()
    unverified_ctx = ssl._create_unverified_context()

    attempts: List[Tuple[str, int, str, ssl.SSLContext]] = []
    if smtp_port == 465:
        attempts.append((smtp_host, 465, "ssl", strict_ctx))
        attempts.append((smtp_host, 587, "starttls", strict_ctx))
    elif smtp_port == 587:
        attempts.append((smtp_host, 587, "starttls", strict_ctx))
        attempts.append((smtp_host, 465, "ssl", strict_ctx))
    else:
        primary_mode = "starttls" if use_tls else "plain"
        attempts.append((smtp_host, smtp_port, primary_mode, strict_ctx))
        if use_tls:
            attempts.append((smtp_host, smtp_port, "ssl", strict_ctx))
            attempts.append((smtp_host, smtp_port, "plain", strict_ctx))
        attempts.append((smtp_host, 465, "ssl", strict_ctx))
        attempts.append((smtp_host, 587, "starttls", strict_ctx))

    tried_labels: List[str] = []
    last_exc: Optional[Exception] = None
    is_user_gmail_host = "gmail.com" in smtp_host.lower()
    unresolvable_hosts = set()
    ssl_failed_endpoints = set()

    def _run_attempt(h: str, p: int, mode: str, ctx: ssl.SSLContext):
        pw_use = _effective_pass_for_host(h, smtp_pass)
        srv = None
        try:
            if mode == "ssl":
                srv = _IPv4SMTP_SSL(h, p, local_hostname="aida-pbx.local", timeout=9, context=ctx)
                srv.ehlo("aida-pbx.local")
            else:
                srv = _IPv4SMTP(h, p, local_hostname="aida-pbx.local", timeout=9)
                srv.ehlo("aida-pbx.local")
                if mode == "starttls":
                    srv.starttls(context=ctx)
                    srv.ehlo("aida-pbx.local")

            if smtp_user and pw_use:
                auth_adv = str(srv.esmtp_features.get("auth", "")).upper()
                if "PLAIN" in auth_adv:
                    srv.user, srv.password = smtp_user, pw_use
                    srv.auth("PLAIN", srv.auth_plain, initial_response_ok=True)
                else:
                    srv.login(smtp_user, pw_use)
            srv.sendmail(smtp_user, recipients, raw_msg_str)
            try:
                srv.quit()
            except Exception:
                pass
            return True, None
        except Exception as exc:
            try:
                if srv:
                    srv.close()
            except Exception:
                pass
            return False, exc

    # 1. Try user's configured SMTP host first (with SSL cert fallback ONLY on actual SSL errors)
    for h, p, mode, ctx in attempts:
        if h.lower() in unresolvable_hosts:
            continue
        label = f"{h}:{p} ({mode.upper()})"
        ok, exc = _run_attempt(h, p, mode, ctx)
        if ok:
            return {
                "status": "success",
                "used_endpoint": label,
                "message": f"E-posta gönderildi ({', '.join(recipients)})"
            }

        if isinstance(exc, smtplib.SMTPAuthenticationError):
            if "gmail.com" in h.lower():
                return {
                    "status": "error",
                    "message": (
                        "Google SMTP sunucusuna bağlanıldı ancak şifre reddedildi (Hata 535). "
                        "Google güvenlik politikası gereği normal e-posta giriş şifresi yerine "
                        "Google Hesabınızdan (myaccount.google.com/apppasswords) 2 Adımlı Doğrulama açıkken oluşturacağınız "
                        "16 haneli 'Uygulama Şifresi'ni E-Posta Şifresi alanına girmeniz gerekmektedir."
                    )
                }
            return {
                "status": "error",
                "message": f"SMTP Kimlik Doğrulama Hatası ({h}:{p}): Kullanıcı adı veya şifre hatalı ({str(exc)})."
            }

        if isinstance(exc, ssl.SSLError) and not is_user_gmail_host and (h, p, mode) not in ssl_failed_endpoints:
            ssl_failed_endpoints.add((h, p, mode))
            ok_unv, exc_unv = _run_attempt(h, p, mode, unverified_ctx)
            if ok_unv:
                return {
                    "status": "success",
                    "used_endpoint": f"{label} [unverified-cert]",
                    "message": f"E-posta gönderildi ({', '.join(recipients)})"
                }
            if isinstance(exc_unv, smtplib.SMTPAuthenticationError):
                return {
                    "status": "error",
                    "message": f"SMTP Kimlik Doğrulama Hatası ({h}:{p}): Kullanıcı adı veya şifre hatalı ({str(exc_unv)})."
                }
            exc = exc_unv or exc

        if isinstance(exc, socket.gaierror):
            unresolvable_hosts.add(h.lower())

        tried_labels.append(f"{label} -> {exc}")
        last_exc = exc

    # 2. Only if the user entered mail.<domain>/smtp.<domain> and it failed to connect, try smtp.gmail.com
    #    ONLY as a silent success helper — if Gmail rejects auth, report the REAL primary host error!
    user_dom = smtp_user.split("@", 1)[-1].lower() if "@" in smtp_user else ""
    if not is_user_gmail_host and user_dom and smtp_host.lower() in (user_dom, f"mail.{user_dom}", f"smtp.{user_dom}"):
        ok_gm, _ = _run_attempt("smtp.gmail.com", 465, "ssl", strict_ctx)
        if ok_gm:
            return {
                "status": "success",
                "used_endpoint": "smtp.gmail.com:465 (SSL)",
                "message": f"E-posta gönderildi ({', '.join(recipients)})"
            }

    err_summary = " | ".join(tried_labels[:3]) if tried_labels else (str(last_exc) if last_exc else "Bilinmeyen bağlantı hatası")
    err_text = str(last_exc) if last_exc else err_summary
    if isinstance(last_exc, socket.gaierror) or "Name or service not known" in err_text or "nodename nor servname" in err_text:
        return {
            "status": "error",
            "message": (
                f"SMTP sunucu adresi ({smtp_host}) DNS üzerinden çözümlenemedi ({err_text}). "
                f"Lütfen doğru SMTP sunucu adresini girin (ör. Google Workspace için 'smtp.gmail.com', "
                f"Yandex için 'smtp.yandex.com', Microsoft 365 için 'smtp.office365.com' veya hosting sağlayıcınızın SMTP adresi)."
            )
        }
    if "Connection unexpectedly closed" in err_text or "timed out" in err_text.lower() or "Connection refused" in err_text:
        return {
            "status": "error",
            "message": (
                f"SMTP sunucusuna ({smtp_host}) bağlanılamadı ({err_summary}). "
                f"Lütfen SMTP sunucu adresi/portunu kontrol edin (Google Workspace kullanıyorsanız 'smtp.gmail.com' / Port 465 + Uygulama Şifresi) "
                f"ve sunucu güvenlik duvarının dışarıya giden 587 / 465 portlarına izin verdiğinden emin olun."
            )
        }
    return {"status": "error", "message": f"SMTP Hatası ({smtp_host}:{smtp_port}): {err_summary}"}


async def _send_notification_email(
    cfg: Dict[str, Any],
    channels_cfg: Dict[str, Any],
    recipients: List[str],
    subject: str,
    html_body: str,
    plain_body: str
) -> Dict[str, Any]:
    """Sends notification email using either custom SMTP override or system channels SMTP."""
    use_custom = bool(cfg.get("use_custom_smtp") or cfg.get("smtp_override_enabled"))
    has_custom_creds = bool(str(cfg.get("smtp_host", "")).strip() and str(cfg.get("smtp_user", "")).strip())
    has_channel_creds = bool(str(channels_cfg.get("email_smtp_host", "")).strip() and str(channels_cfg.get("email_smtp_user", "")).strip())

    if (use_custom and has_custom_creds) or (has_custom_creds and not has_channel_creds):
        smtp_host = str(cfg.get("smtp_host", "")).strip()
        smtp_port_raw = cfg.get("smtp_port") or 587
        smtp_user = str(cfg.get("smtp_user", "")).strip()
        smtp_pass = str(cfg.get("smtp_password") or cfg.get("smtp_pass") or "").strip()
        use_tls = bool(cfg.get("smtp_use_tls", True))
        from_name = str(cfg.get("smtp_from_name") or "Nornia").strip()
    else:
        smtp_host = str(channels_cfg.get("email_smtp_host", "")).strip()
        smtp_port_raw = channels_cfg.get("email_smtp_port") or 587
        smtp_user = str(channels_cfg.get("email_smtp_user", "")).strip()
        smtp_pass = str(channels_cfg.get("email_smtp_pass", "")).strip()
        use_tls = bool(channels_cfg.get("email_use_tls", True))
        from_name = str(channels_cfg.get("email_from_name") or cfg.get("smtp_from_name") or "Nornia").strip()

    if from_name.lower() in ("aida pbx", "aida"):
        from_name = "Nornia"

    smtp_host, smtp_port = normalize_smtp_host_and_port(smtp_host, smtp_port_raw, smtp_user)

    if not smtp_host or not smtp_user:
        return {
            "status": "error",
            "message": "SMTP e-posta ayarları henüz yapılandırılmamış. Lütfen Sistem Ayarları > Kanal Entegrasyonları > E-Posta (veya E-Mail ve WhatsApp Bildirimleri) bölümünden SMTP bilgilerinizi tanımlayın."
        }

    inline_logo_bytes = _get_nornia_logo_png_bytes() if ("cid:nornia-logo" in (html_body or "")) else None
    if inline_logo_bytes:
        msg = MIMEMultipart("related")
        msg["From"] = formataddr((str(Header(from_name, "utf-8")), smtp_user)) if from_name else smtp_user
        msg["To"] = ", ".join(recipients)
        msg["Subject"] = Header(subject, "utf-8")

        alt_part = MIMEMultipart("alternative")
        alt_part.attach(MIMEText(plain_body, "plain", "utf-8"))
        alt_part.attach(MIMEText(html_body, "html", "utf-8"))
        msg.attach(alt_part)

        logo_img = MIMEImage(inline_logo_bytes, _subtype="png")
        logo_img.add_header("Content-ID", "<nornia-logo>")
        logo_img.add_header("Content-Disposition", "inline", filename="nornia-logo.png")
        msg.attach(logo_img)
    else:
        msg = MIMEMultipart("alternative")
        msg["From"] = formataddr((str(Header(from_name, "utf-8")), smtp_user)) if from_name else smtp_user
        msg["To"] = ", ".join(recipients)
        msg["Subject"] = Header(subject, "utf-8")

        msg.attach(MIMEText(plain_body, "plain", "utf-8"))
        msg.attach(MIMEText(html_body, "html", "utf-8"))
    raw_msg_str = msg.as_string()

    return await asyncio.to_thread(
        deliver_mime_message_sync,
        smtp_host,
        smtp_port,
        smtp_user,
        smtp_pass,
        use_tls,
        recipients,
        raw_msg_str
    )


async def dispatch_system_notification(
    event_key: str,
    title: str,
    message: str,
    severity: str = "warning",
    tenant_id: str = "tenant-default",
    force: bool = False
) -> Dict[str, Any]:
    """
    Evaluates notification rules for `event_key` and dispatches Email and/or WhatsApp alerts.
    """
    try:
        from backend.main import settings_db, save_settings
        cfg = get_tenant_notification_settings(settings_db, tenant_id)
        if not force and not cfg.get("enabled", True):
            return {"status": "skipped", "reason": "Bildirim motoru devre dışı."}

        events_cfg = cfg.get("events", {})
        ev = events_cfg.get(event_key, DEFAULT_NOTIFICATION_EVENTS.get(event_key, {
            "enabled": True,
            "email": True,
            "whatsapp": True,
            "title": title
        }))

        if not force and not ev.get("enabled", False):
            return {"status": "skipped", "reason": f"'{event_key}' bildirimi devre dışı."}

        # Check anti-spam cooldown (use title hash in key if tolerance vs reject differs)
        cooldown_mins = int(cfg.get("cooldown_minutes") or 5)
        cooldown_key = f"{tenant_id}:{event_key}:{severity}"
        now_ts = time.time()
        if not force and cooldown_mins > 0:
            last_ts = _LAST_NOTIFICATION_TIMES.get(cooldown_key, 0)
            if (now_ts - last_ts) < (cooldown_mins * 60):
                return {"status": "skipped", "reason": "Cooldown süresi içinde."}

        _LAST_NOTIFICATION_TIMES[cooldown_key] = now_ts

        # Turkey local time (UTC+3)
        now_tr = datetime.datetime.utcnow() + datetime.timedelta(hours=3)
        time_str = now_tr.strftime("%d.%m.%Y %H:%M:%S")

        severity_badges = {
            "critical": ("KRİTİK ALARM", "#e11d48", "🚨"),
            "warning": ("UYARI", "#d97706", "⚠️"),
            "info": ("BİLGİ", "#2563eb", "ℹ️"),
            "success": ("ÇÖZÜLDÜ / AKTİF", "#059669", "✅")
        }
        sev_label, sev_color, sev_icon = severity_badges.get(severity, ("BİLDİRİM", "#e11d48", "🔔"))

        results = {"email": None, "whatsapp": None}
        channels_sent = []

        # 1. Dispatch Email if enabled
        raw_emails = str(cfg.get("email_recipients") or cfg.get("recipient_emails") or "").strip()
        email_list = [e.strip() for e in raw_emails.replace(";", ",").split(",") if e.strip() and "@" in e]
        if cfg.get("email_enabled", True) and ev.get("email", True) and email_list:
            subject = f"{sev_icon} [AIDA {sev_label}] {title}"
            plain_body = (
                f"AIDA SİSTEM BİLDİRİMİ\n"
                f"=====================\n"
                f"Olay: {title}\n"
                f"Seviye: {sev_label}\n"
                f"Tarih/Saat: {time_str}\n"
                f"Müşteri/Tenant: {tenant_id}\n\n"
                f"Detay:\n{message}\n"
            )
            html_body = f"""
            <html>
              <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background-color: #f8fafc; padding: 24px; color: #0f172a;">
                <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                  <div style="background: {sev_color}; color: #ffffff; padding: 18px 24px; font-weight: 800; font-size: 16px;">
                    {sev_icon} AIDA Sistem Bildirimi — {sev_label}
                  </div>
                  <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
                    <h3 style="margin-top: 0; color: #0f172a; font-size: 17px;">{title}</h3>
                    <div style="background: #f1f5f9; border-left: 4px solid {sev_color}; padding: 14px 16px; border-radius: 8px; margin: 16px 0; white-space: pre-wrap; color: #1e293b; font-weight: 500;">{message}</div>
                    <table style="width: 100%; font-size: 12px; color: #64748b; margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
                      <tr>
                        <td><strong>Zaman (TR):</strong> {time_str}</td>
                        <td><strong>Tenant:</strong> {tenant_id}</td>
                        <td><strong>Kod:</strong> {event_key}</td>
                      </tr>
                    </table>
                  </div>
                </div>
              </body>
            </html>
            """
            channels_cfg = settings_db.get("channels", {})
            email_res = await _send_notification_email(cfg, channels_cfg, email_list, subject, html_body, plain_body)
            results["email"] = email_res
            if email_res.get("status") == "success":
                channels_sent.append("email")

        # 2. Dispatch WhatsApp if enabled
        raw_wa = str(cfg.get("whatsapp_recipients") or cfg.get("recipient_whatsapp_numbers") or "").strip()
        wa_list = [n.strip() for n in raw_wa.replace(";", ",").split(",") if n.strip()]
        if cfg.get("whatsapp_enabled", False) and ev.get("whatsapp", True) and wa_list:
            wa_text = (
                f"{sev_icon} *AIDA SİSTEM BİLDİRİMİ ({sev_label})*\n\n"
                f"📌 *Olay:* {title}\n"
                f"🕒 *Zaman:* {time_str}\n"
                f"🏢 *Tenant:* `{tenant_id}`\n\n"
                f"📝 *Detay:*\n{message}"
            )
            wa_results = []
            any_wa_ok = False
            for wa_num in wa_list:
                clean_num = "".join(ch for ch in wa_num if ch.isdigit())
                if clean_num.startswith("0") and len(clean_num) == 11:
                    clean_num = "90" + clean_num[1:]
                elif len(clean_num) == 10 and clean_num.startswith("5"):
                    clean_num = "90" + clean_num
                if len(clean_num) >= 10:
                    w_res = await send_whatsapp_message(clean_num, wa_text)
                    wa_results.append(w_res)
                    if (isinstance(w_res, dict) and w_res.get("status") == "success") or (isinstance(w_res, bool) and w_res):
                        any_wa_ok = True
            if any_wa_ok:
                channels_sent.append("whatsapp")
            results["whatsapp"] = wa_results

        # Record in history (keep last 40 items)
        history_entry = {
            "id": int(time.time() * 1000),
            "timestamp": time_str,
            "event_key": event_key,
            "title": title,
            "message": message,
            "severity": severity,
            "channels": channels_sent,
            "status": "sent" if channels_sent else "no_channel_or_failed"
        }

        cfg_history = cfg.get("history", [])
        cfg_history.insert(0, history_entry)
        cfg["history"] = cfg_history[:40]

        settings_db.setdefault("tenant_notifications", {})[tenant_id] = cfg
        if tenant_id in ["tenant-default", "default", "all", "global"]:
            settings_db["notifications"] = cfg
            settings_db["system_notifications"] = cfg
        save_settings(settings_db)

        return {
            "status": "success" if channels_sent else "warning",
            "channels_sent": channels_sent,
            "results": results,
            "entry": history_entry
        }
    except Exception as e:
        print(f"[Notification Dispatch Error]: {e}")
        return {"status": "error", "message": str(e)}


def trigger_notification_bg(
    event_key: str,
    title: str,
    message: str,
    severity: str = "warning",
    tenant_id: str = "tenant-default",
    force: bool = False
):
    """Fire-and-forget helper usable from both sync and async contexts."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(dispatch_system_notification(event_key, title, message, severity, tenant_id, force))
    except RuntimeError:
        pass


async def monitor_system_health_and_notify():
    """
    Background worker that periodically checks:
    - SIP Trunk connection changes (Connected / Disconnected)
    - Asterisk AMI & Core service health
    - Disk / CPU / RAM critical usage (> 90%)
    - License expiration proximity
    """
    global _LAST_AMI_CONNECTED
    await asyncio.sleep(15)

    while True:
        try:
            import psutil
            from backend.main import settings_db
            from backend.services.ami_manager import get_ami_manager, registered_endpoints

            # 1. Check CPU, RAM, Disk
            cpu_pct = psutil.cpu_percent(interval=1)
            ram_pct = psutil.virtual_memory().percent
            disk_pct = psutil.disk_usage("/").percent

            if cpu_pct >= 90 or ram_pct >= 90 or disk_pct >= 90:
                await dispatch_system_notification(
                    event_key="system_resource_high",
                    title="Sunucu Kaynak Kullanımı Kritik Sede (%90+)",
                    message=f"Anlık Sistem Kaynak Değerleri:\n• CPU Kullanımı: %{cpu_pct}\n• RAM Kullanımı: %{ram_pct}\n• Disk Doluluğu: %{disk_pct}",
                    severity="warning"
                )

            # 2. Check Asterisk AMI connectivity
            ami = await get_ami_manager()
            ami_ok = bool(ami and getattr(ami, "connected", False))
            if _LAST_AMI_CONNECTED is not None and ami_ok != _LAST_AMI_CONNECTED:
                if not ami_ok:
                    await dispatch_system_notification(
                        event_key="service_health_error",
                        title="Asterisk AMI Santral Bağlantısı Koptu!",
                        message="AIDA Backend ile Asterisk AMI (Port 5038) arasındaki bağlantı kesildi. Sistem otomatik yeniden bağlanmayı deniyor.",
                        severity="critical"
                    )
                else:
                    await dispatch_system_notification(
                        event_key="service_health_error",
                        title="Asterisk AMI Santral Bağlantısı Yeniden Kuruldu",
                        message="Asterisk AMI (Port 5038) bağlantısı normale döndü.",
                        severity="success"
                    )
            _LAST_AMI_CONNECTED = ami_ok

            # 3. Check SIP Trunks registration/connection status changes
            trunks = settings_db.get("trunks", [])
            for tr in trunks:
                if not isinstance(tr, dict) or not tr.get("is_active", True):
                    continue
                t_name = tr.get("name") or tr.get("trunk_name") or "Operator_Trunk"
                t_host = tr.get("host") or ""
                t_tenant = tr.get("tenant_id") or "tenant-default"
                is_reg = bool(tr.get("status") in ["registered", "online", "reachable", "active"] or t_name in registered_endpoints)
                prev_reg = _LAST_TRUNK_STATUS_MAP.get(t_name)
                if prev_reg is not None and prev_reg != is_reg:
                    if is_reg:
                        await dispatch_system_notification(
                            event_key="trunk_status_change",
                            title=f"Dış Hat (SIP Trunk) Bağlandı: {t_name}",
                            message=f"'{t_name}' ({t_host}) SIP Trunk dış hattı operatöre başarıyla bağlandı ve çağrı trafiğine hazır.",
                            severity="success",
                            tenant_id=t_tenant,
                            force=True
                        )
                    else:
                        await dispatch_system_notification(
                            event_key="trunk_status_change",
                            title=f"Dış Hat (SIP Trunk) Koptu: {t_name}",
                            message=f"'{t_name}' ({t_host}) SIP Trunk dış hat bağlantısı koptu! Gelen ve giden dış aramalar etkilenebilir.",
                            severity="critical",
                            tenant_id=t_tenant,
                            force=True
                        )
                _LAST_TRUNK_STATUS_MAP[t_name] = is_reg

        except Exception as e:
            print(f"[Health Monitor Notification Loop Error]: {e}")

        await asyncio.sleep(60)
