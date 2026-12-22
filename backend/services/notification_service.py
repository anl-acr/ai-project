import os
import re
import ssl
import html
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
from email.mime.application import MIMEApplication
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


def normalize_nornia_from_name(from_name: Optional[str]) -> str:
    """Normalizes empty or legacy AIDA sender display names to 'Nornia'."""
    val = str(from_name or "").strip()
    low = val.lower()
    if not val or low in ("aida", "aida pbx", "aida santral", "aida destek") or low.startswith("aida "):
        return "Nornia"
    return val


def render_nornia_email_html(
    subtitle: str,
    title: str,
    body_html: str,
    footer_note: str = "Destek gerektiğinde sistem yöneticinizle iletişime geçebilirsiniz.",
    max_width: int = 560,
    brand_name: str = "Nornia",
) -> str:
    """
    Renders the unified minimalist Nornia HTML email layout (matching the Welcome email):
    clean white card on #f8fafc canvas, subtle #e2e8f0 hairline borders, inline Nornia logo
    header (cid:nornia-logo), clean typography, and understated footer.
    """
    safe_brand = html.escape(str(brand_name or "Nornia").strip())
    safe_subtitle = html.escape(str(subtitle or "").strip())
    safe_title = html.escape(str(title or "").strip())
    subtitle_html = (
        f'<div style="font-size: 12px; color: #64748b; margin-top: 2px; line-height: 1.2;">{safe_subtitle}</div>'
        if safe_subtitle
        else ""
    )
    title_html = (
        f'<h1 style="margin: 0 0 10px 0; font-size: 19px; font-weight: 700; letter-spacing: -0.2px; color: #0f172a;">{safe_title}</h1>'
        if safe_title
        else ""
    )
    footer_text = f"&copy; 2026 {safe_brand}"
    if footer_note:
        footer_text += f" &middot; {footer_note}"

    return f"""<!DOCTYPE html>
<html lang="tr">
  <body style="margin: 0; padding: 32px 16px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a;">
    <div style="max-width: {int(max_width)}px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">

      <!-- Minimal Header with Nornia Logo -->
      <div style="padding: 22px 32px 18px 32px; border-bottom: 1px solid #f1f5f9;">
        <table role="presentation" style="border-collapse: collapse;">
          <tr>
            <td style="vertical-align: middle; padding-right: 12px;">
              <img src="cid:nornia-logo" alt="{safe_brand}" width="38" height="38" style="display: block; width: 38px; height: 38px; border-radius: 10px;" />
            </td>
            <td style="vertical-align: middle;">
              <div style="font-size: 18px; font-weight: 800; letter-spacing: -0.3px; color: #0f172a; line-height: 1.2;">
                {safe_brand}
              </div>
              {subtitle_html}
            </td>
          </tr>
        </table>
      </div>

      <!-- Body -->
      <div style="padding: 28px 32px;">
        {title_html}
        {body_html}
      </div>

      <!-- Footer -->
      <div style="background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 16px 32px; text-align: center; font-size: 11.5px; color: #94a3b8;">
        {footer_text}
      </div>
    </div>
  </body>
</html>"""


def build_nornia_mime_message(
    from_email: str,
    to_list: List[str],
    subject: str,
    plain_body: str,
    html_body: str,
    from_name: Optional[str] = "Nornia",
    cc_list: Optional[List[str]] = None,
    attachments: Optional[List[Tuple[str, bytes]]] = None,
    is_notification: bool = False,
    reply_to: Optional[str] = None,
) -> MIMEMultipart:
    """
    Constructs an RFC-compliant MIME message supporting:
    - UTF-8 display name & subject
    - Inline CID Nornia logo (multipart/related -> multipart/alternative + MIMEImage)
    - Optional file attachments (multipart/mixed outer wrapper)
    """
    clean_from_name = normalize_nornia_from_name(from_name)
    inline_logo_bytes = _get_nornia_logo_png_bytes() if ("cid:nornia-logo" in (html_body or "")) else None
    has_attachments = bool(attachments)

    alt_part = MIMEMultipart("alternative")
    alt_part.attach(MIMEText(plain_body or "", "plain", "utf-8"))
    alt_part.attach(MIMEText(html_body or "", "html", "utf-8"))

    if inline_logo_bytes:
        rel_part = MIMEMultipart("related")
        rel_part.attach(alt_part)
        logo_img = MIMEImage(inline_logo_bytes, _subtype="png")
        logo_img.add_header("Content-ID", "<nornia-logo>")
        logo_img.add_header("Content-Disposition", "inline", filename="nornia-logo.png")
        rel_part.attach(logo_img)
        content_root = rel_part
    else:
        content_root = alt_part

    if has_attachments:
        msg = MIMEMultipart("mixed")
        msg.attach(content_root)
        for fname, file_bytes in (attachments or []):
            if not file_bytes:
                continue
            f_low = str(fname or "").lower()
            if f_low.endswith(".xlsx"):
                subtype = "vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            elif f_low.endswith(".csv"):
                subtype = "csv"
            elif f_low.endswith(".pdf"):
                subtype = "pdf"
            else:
                subtype = "octet-stream"
            att = MIMEApplication(file_bytes, _subtype=subtype, Name=fname)
            att["Content-Disposition"] = f'attachment; filename="{fname}"'
            msg.attach(att)
    else:
        msg = content_root

    msg["From"] = formataddr((str(Header(clean_from_name, "utf-8")), from_email)) if clean_from_name else from_email
    msg["To"] = ", ".join(to_list)
    if cc_list:
        msg["Cc"] = ", ".join(cc_list)
    if reply_to and str(reply_to).strip():
        msg["Reply-To"] = str(reply_to).strip()
    if is_notification:
        import uuid as _uuid_mod
        dom = from_email.split("@", 1)[1].strip() if "@" in str(from_email or "") else "nornia.local"
        msg["Message-ID"] = f"<nornia-notif-{_uuid_mod.uuid4().hex}@{dom}>"
        msg["Auto-Submitted"] = "auto-generated"
        msg["Precedence"] = "bulk"
        msg["X-Auto-Response-Suppress"] = "All"
        msg["X-Nornia-Mail-Type"] = "notification"
    msg["Subject"] = Header(subject, "utf-8")
    return msg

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
    "ai_token_low_warning": {
        "enabled": True,
        "email": True,
        "whatsapp": False,
        "threshold_pct": 80,
        "title": "AI Token / Kredi Kotası Belirlenen Eşiği Aştığında (Azaldığında)",
        "description": "ElevenLabs (canlı kredi kotası), Google Gemini, OpenAI, Anthropic, Groq veya Deepgram servislerinden herhangi birinde tüketim oranı belirlediğiniz yüzde eşiğine ulaştığında (kredi/token azaldığında) otomatik uyarı e-postası gönderir.",
        "category": "Yapay Zeka (AI)",
        "severity": "warning"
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
    "smtp_from_name": "Nornia",
    "smtp_reply_to": "",
    "smtp_use_tls": True,
    "cooldown_minutes": 5,
    "events": DEFAULT_NOTIFICATION_EVENTS,
    "history": []
}

# Cooldown tracker in memory: { f"{tenant_id}:{event_key}": last_sent_epoch }
_LAST_NOTIFICATION_TIMES: Dict[str, float] = {}
_LAST_QUOTA_ALERT_TIMES: Dict[str, float] = {}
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
            if "threshold_pct" in ev_default or "threshold_pct" in user_ev:
                try:
                    t_val = int(float(user_ev.get("threshold_pct", ev_default.get("threshold_pct", 80))))
                    ev_copy["threshold_pct"] = max(10, min(99, t_val))
                except Exception:
                    ev_copy["threshold_pct"] = int(ev_default.get("threshold_pct", 80))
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

    from_name = normalize_nornia_from_name(from_name)

    smtp_host, smtp_port = normalize_smtp_host_and_port(smtp_host, smtp_port_raw, smtp_user)

    if not smtp_host or not smtp_user:
        return {
            "status": "error",
            "message": "SMTP e-posta ayarları henüz yapılandırılmamış. Lütfen Sistem Ayarları > Kanal Entegrasyonları > E-Posta (veya E-Mail ve WhatsApp Bildirimleri) bölümünden SMTP bilgilerinizi tanımlayın."
        }

    msg = build_nornia_mime_message(
        from_email=smtp_user,
        to_list=recipients,
        subject=subject,
        plain_body=plain_body,
        html_body=html_body,
        from_name=from_name,
        is_notification=True,
        reply_to=str(cfg.get("smtp_reply_to") or "").strip() or None,
    )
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
            "critical": ("Kritik Alarm", "#e11d48"),
            "warning": ("Uyarı", "#d97706"),
            "info": ("Bilgi", "#475569"),
            "success": ("Çözüldü / Aktif", "#059669")
        }
        sev_label, sev_dot = severity_badges.get(severity, ("Bildirim", "#475569"))

        results = {"email": None, "whatsapp": None}
        channels_sent = []

        # 1. Dispatch Email if enabled
        raw_emails = str(cfg.get("email_recipients") or cfg.get("recipient_emails") or "").strip()
        email_list = [e.strip() for e in raw_emails.replace(";", ",").split(",") if e.strip() and "@" in e]
        if cfg.get("email_enabled", True) and ev.get("email", True) and email_list:
            subject = f"Nornia — {sev_label}: {title}"
            plain_body = (
                f"Nornia Sistem Bildirimi\n"
                f"-----------------------\n"
                f"Olay: {title}\n"
                f"Seviye: {sev_label}\n"
                f"Tarih/Saat: {time_str}\n"
                f"Müşteri/Tenant: {tenant_id}\n\n"
                f"Detay:\n{message}\n\n"
                f"— Nornia\n"
            )
            safe_msg_html = html.escape(str(message or "")).replace("\n", "<br />")
            body_html = f"""
        <div style="margin: 0 0 18px 0;">
          <span style="display: inline-block; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 999px; padding: 4px 12px; font-size: 11.5px; font-weight: 600; color: #334155;">
            <span style="display: inline-block; width: 7px; height: 7px; border-radius: 999px; background: {sev_dot}; margin-right: 6px; vertical-align: middle;"></span>
            {html.escape(sev_label)}
          </span>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 18px; margin-bottom: 22px; font-size: 13.5px; color: #334155; line-height: 1.65;">
          {safe_msg_html}
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 18px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 12.5px;">
            <tr>
              <td style="padding: 6px 0; color: #64748b; width: 40%; border-bottom: 1px solid #eef2f6;">Zaman (TSİ)</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a; text-align: right; border-bottom: 1px solid #eef2f6;">{html.escape(time_str)}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b; border-bottom: 1px solid #eef2f6;">Tenant</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; text-align: right; border-bottom: 1px solid #eef2f6;">{html.escape(str(tenant_id))}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b;">Olay Kodu</td>
              <td style="padding: 6px 0; font-weight: 600; color: #334155; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; text-align: right;">{html.escape(str(event_key))}</td>
            </tr>
          </table>
        </div>"""
            html_body = render_nornia_email_html(
                subtitle="Sistem Bildirimi",
                title=title,
                body_html=body_html,
                footer_note="Otomatik Sistem Bildirimi",
            )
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
                f"*NORNİA SİSTEM BİLDİRİMİ ({sev_label.upper()})*\n\n"
                f"Olay: {title}\n"
                f"Zaman: {time_str}\n"
                f"Tenant: `{tenant_id}`\n\n"
                f"Detay:\n{message}"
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


async def check_ai_token_quotas_and_notify(budgets_map: Dict[str, Any], tenant_id: str = "tenant-default"):
    """
    Evaluates all AI provider budgets and live quotas (e.g. ElevenLabs live credits, Google Gemini, OpenAI, etc.)
    against the user-configured `ai_token_low_warning.threshold_pct` and dispatches an email/WhatsApp warning
    with per-provider anti-spam cooldown (resets automatically once topped up below threshold).
    """
    if not isinstance(budgets_map, dict) or not budgets_map:
        return
    try:
        from backend.main import settings_db
        cfg = get_tenant_notification_settings(settings_db, tenant_id)
        if not cfg.get("enabled", True):
            return
        ev_cfg = (cfg.get("events") or {}).get("ai_token_low_warning") or {}
        if not ev_cfg.get("enabled", False):
            return
        if not ev_cfg.get("email", False) and not ev_cfg.get("whatsapp", False):
            return

        try:
            threshold_pct = max(10, min(99, int(float(ev_cfg.get("threshold_pct", 80)))))
        except Exception:
            threshold_pct = 80

        # Per-provider cooldown: at least 60 minutes (or configured cooldown if larger) to avoid email flooding
        cooldown_sec = max(3600, int(cfg.get("cooldown_minutes", 5) or 5) * 60)
        now_ts = time.time()

        provider_labels = {
            "elevenlabs": "ElevenLabs (Canlı Çeviri & TTS)",
            "google": "Google Gemini (Live Ses & LLM)",
            "openai": "OpenAI (GPT-4o / Whisper)",
            "anthropic": "Anthropic Claude",
            "groq": "Groq LPU",
            "deepgram": "Deepgram STT",
        }

        for p_key, p_label in provider_labels.items():
            p_data = budgets_map.get(p_key)
            if not isinstance(p_data, dict):
                continue

            live_q = p_data.get("live_quota")
            has_live = isinstance(live_q, dict) and int(live_q.get("limit", 0) or 0) > 0
            loaded = float(p_data.get("loaded_credit", 0) or 0)
            spent = float(p_data.get("spent_credit_exact", p_data.get("spent_credit", 0)) or 0)
            remaining = max(0.0, loaded - spent) if loaded > 0 else 0.0

            if has_live:
                used_pct = float(live_q.get("pct", 0) or 0)
            elif loaded > 0:
                used_pct = round((spent / loaded) * 100.0, 1)
            else:
                continue

            ckey = f"{tenant_id}:{p_key}"
            if used_pct < threshold_pct:
                # Top-up / reset detected -> clear cooldown so future crossings alert immediately
                _LAST_QUOTA_ALERT_TIMES.pop(ckey, None)
                continue

            last_sent = _LAST_QUOTA_ALERT_TIMES.get(ckey, 0.0)
            if (now_ts - last_sent) < cooldown_sec:
                continue

            _LAST_QUOTA_ALERT_TIMES[ckey] = now_ts
            rem_pct = max(0.0, round(100.0 - used_pct, 1))
            is_depleted = used_pct >= 99.5

            if has_live:
                q_used = int(live_q.get("used", 0) or 0)
                q_lim = int(live_q.get("limit", 0) or 0)
                q_rem = int(live_q.get("remaining", 0) or 0)
                q_tier = str(live_q.get("tier") or "").upper()
                q_reset = live_q.get("next_reset_display") or "Belirtilmedi"
                q_flash_min = int(live_q.get("est_flash_minutes", 0) or 0)
                detail_lines = [
                    f"• Servis: {p_label} ({q_tier} Paketi)",
                    f"• Kullanım Oranı: %{used_pct:.1f} (Kalan: %{rem_pct:.1f})",
                    f"• Kalan Kredi: {q_rem:,} / {q_lim:,} Kredi (Kullanılan: {q_used:,})",
                    f"• Tahmini Kalan Süre (Flash v2.5): ~{q_flash_min} dakika",
                    f"• Kota Yenilenme Tarihi: {q_reset}",
                    f"• Tanımlı Uyarı Eşiği: %{threshold_pct}",
                ]
            else:
                detail_lines = [
                    f"• Servis: {p_label}",
                    f"• Paket Kullanım Oranı: %{used_pct:.1f} (Kalan: %{rem_pct:.1f})",
                    f"• Harcanan / Paket: ${spent:.4f} / ${loaded:.2f} (Kalan: ${remaining:.2f})",
                    f"• Tanımlı Uyarı Eşiği: %{threshold_pct}",
                ]

            title = (
                f"ACİL: {p_label} Token/Kredi Kotası Tükendi (%{used_pct:.1f})"
                if is_depleted
                else f"Uyarı: {p_label} Token/Kredi Kotası Azaldı (%{used_pct:.1f} Kullanıldı)"
            )
            msg = (
                "Yapay zeka servisinizde kredi/token kullanımı belirlediğiniz uyarı eşiğine ulaştı.\n\n"
                + "\n".join(detail_lines)
                + "\n\nKesinti yaşamamak için ilgili platformdan paket/kredi yenilemesi yapabilirsiniz."
            )
            await dispatch_system_notification(
                event_key="ai_token_low_warning",
                title=title,
                message=msg,
                severity="critical" if is_depleted else "warning",
                tenant_id=tenant_id,
                force=True,
            )
    except Exception as e_qchk:
        print(f"[AI Quota Email Alert Check Warning]: {e_qchk}")


async def monitor_system_health_and_notify():
    """
    Background worker that periodically checks:
    - SIP Trunk connection changes (Connected / Disconnected)
    - Asterisk AMI & Core service health
    - Disk / CPU / RAM critical usage (> 90%)
    - License expiration proximity
    - AI Token / Credit quota threshold alerts (every 5 minutes)
    """
    global _LAST_AMI_CONNECTED
    await asyncio.sleep(15)
    _quota_tick = 0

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
                    title="Sunucu Kaynak Kullanımı Kritik Seviyede (%90+)",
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
                        message="Nornia Backend ile Asterisk AMI (Port 5038) arasındaki bağlantı kesildi. Sistem otomatik yeniden bağlanmayı deniyor.",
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

            # 4. Check AI Token / Credit Quotas every 5 minutes (5 * 60s)
            _quota_tick += 1
            if _quota_tick >= 5:
                _quota_tick = 0
                try:
                    from backend.database.config import AsyncSessionLocal
                    from backend.main import compute_live_api_budgets
                    async with AsyncSessionLocal() as q_db:
                        q_budgets = await compute_live_api_budgets(q_db, "tenant-default", force_refresh=True)
                    await check_ai_token_quotas_and_notify(q_budgets, "tenant-default")
                except Exception as e_qbg:
                    print(f"[Health Monitor AI Quota Check Warning]: {e_qbg}")

        except Exception as e:
            print(f"[Health Monitor Notification Loop Error]: {e}")

        await asyncio.sleep(60)
