import os
import re
import uuid
import html
import smtplib
import imaplib
import email
import email.header
import email.utils
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.application import MIMEApplication
from typing import Dict, Any, List, Optional
import asyncio
from backend.services.audit_logger import log_event


def decode_mime_header_value(raw_val: Optional[str]) -> str:
    """Decodes RFC 2047 encoded MIME header values (e.g. =?UTF-8?B?...?= or =?iso-8859-9?Q?...?=)."""
    if not raw_val:
        return ""
    try:
        decoded_parts = email.header.decode_header(str(raw_val))
        chunks: List[str] = []
        for content, enc in decoded_parts:
            if isinstance(content, bytes):
                decoded_str = None
                for cand_enc in [enc, "utf-8", "windows-1254", "iso-8859-9", "latin-1"]:
                    if not cand_enc:
                        continue
                    try:
                        decoded_str = content.decode(cand_enc)
                        break
                    except Exception:
                        continue
                if decoded_str is None:
                    decoded_str = content.decode("utf-8", errors="replace")
                chunks.append(decoded_str)
            else:
                chunks.append(str(content))
        joined = "".join(chunks)
        return re.sub(r"[\r\n\t]+", " ", joined).strip()
    except Exception:
        return str(raw_val).strip()


def decode_mime_part_bytes(part) -> str:
    """Decodes a MIME message part payload using declared charset and Turkish-safe fallbacks."""
    raw_bytes = part.get_payload(decode=True)
    if raw_bytes is None:
        raw_payload = part.get_payload()
        return str(raw_payload) if isinstance(raw_payload, str) else ""
    if not isinstance(raw_bytes, (bytes, bytearray)):
        return str(raw_bytes)

    declared_charset = (part.get_content_charset() or "").strip().lower()
    for cand in [declared_charset, "utf-8", "windows-1254", "iso-8859-9", "latin-1"]:
        if not cand:
            continue
        try:
            return raw_bytes.decode(cand)
        except Exception:
            continue
    return raw_bytes.decode("utf-8", errors="replace")


def html_email_to_clean_text(html_str: str) -> str:
    """
    Converts HTML email markup into clean, structured, human-readable plain text
    without leaking <style>, <script>, MSO comments, or raw HTML tags.
    """
    if not html_str:
        return ""
    s = str(html_str)
    # Strip HTML comments (including Outlook MSO conditional blocks)
    s = re.sub(r"<!--[\s\S]*?-->", "", s)
    # Strip non-visible blocks completely with their content
    s = re.sub(r"<(head|style|script|noscript|title|svg|xml)\b[^>]*>[\s\S]*?</\1>", "", s, flags=re.IGNORECASE)
    # Strip hidden preheader divs/spans (display:none / visibility:hidden / mso-hide:all)
    s = re.sub(
        r"<(div|span|p|td)\b[^>]*style=[\"'][^\"']*(?:display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all)[^\"']*[\"'][^>]*>[\s\S]*?</\1>",
        "",
        s,
        flags=re.IGNORECASE,
    )
    # Convert links <a href="URL">Label</a> -> Label (URL) when meaningful
    def _replace_anchor(match):
        href = (match.group(1) or "").strip()
        inner = re.sub(r"<[^>]+>", "", match.group(2) or "").strip()
        inner = html.unescape(inner)
        if not href or href.lower().startswith(("javascript:", "mailto:")):
            return inner
        if not inner or inner == href or href in inner:
            return href
        return f"{inner} ({href})"

    s = re.sub(
        r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>([\s\S]*?)</a>",
        _replace_anchor,
        s,
        flags=re.IGNORECASE,
    )

    # Structural line breaks & list bullets
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"<hr\s*/?>", "\n────────────────────\n", s, flags=re.IGNORECASE)
    s = re.sub(r"<li\b[^>]*>", "\n• ", s, flags=re.IGNORECASE)
    s = re.sub(r"</(p|div|tr|h[1-6]|blockquote|section|article|header|footer|table|ul|ol)>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"</(td|th)>", "  ", s, flags=re.IGNORECASE)

    # Remove remaining tags
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    # Remove zero-width / invisible email tracking spacers
    s = re.sub(r"[\u200b\u200c\u200d\ufeff\u00ad\u034f]+", "", s)
    s = s.replace("\xa0", " ").replace("\r\n", "\n").replace("\r", "\n")

    cleaned_lines: List[str] = []
    for line in s.split("\n"):
        ln = re.sub(r"[ \t]{2,}", " ", line).strip()
        cleaned_lines.append(ln)

    text_out = "\n".join(cleaned_lines)
    text_out = re.sub(r"\n{3,}", "\n\n", text_out).strip()
    return text_out


def extract_email_reply_subject(messages_texts: List[str], default_subject: str = "Nornia Müşteri Hizmetleri Yanıtı") -> str:
    """Extracts the latest email subject from session messages and prefixes with 'Re: '."""
    for txt in reversed(messages_texts or []):
        if not txt:
            continue
        m = re.search(r"(?:^|\n)E-Posta Konusu:\s*(.+)", str(txt))
        if m:
            subj = decode_mime_header_value(m.group(1).strip())
            if subj and subj != "(Konusuz E-Posta)":
                if re.match(r"^(?:re|ynt|aw)\s*:", subj, flags=re.IGNORECASE):
                    return subj
                return f"Re: {subj}"
    return default_subject


def _save_inbound_email_attachment(filename_raw: str, content_type: str, payload_bytes: bytes) -> Optional[str]:
    """Saves an inbound email attachment into /uploads and returns a [MEDIA:type|/uploads/...|filename] tag."""
    if not payload_bytes or len(payload_bytes) > 15 * 1024 * 1024:
        return None
    try:
        decoded_name = decode_mime_header_value(filename_raw) or "ek_dosya"
        safe_base = re.sub(r"[^a-zA-Z0-9_.\-\u00C0-\u024F]", "_", os.path.basename(decoded_name)).strip("._") or "ek_dosya"
        unique_fname = f"email_{uuid.uuid4().hex[:8]}_{safe_base}"

        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        uploads_dir = os.path.join(base_dir, "uploads")
        os.makedirs(uploads_dir, exist_ok=True)
        full_path = os.path.join(uploads_dir, unique_fname)
        with open(full_path, "wb") as f:
            f.write(payload_bytes)

        ctype = (content_type or "").lower()
        ext_low = os.path.splitext(safe_base)[1].lower()
        if ctype.startswith("image/") or ext_low in (".jpg", ".jpeg", ".png", ".gif", ".webp"):
            m_type = "image"
        elif ctype.startswith("video/") or ext_low in (".mp4", ".mov", ".webm"):
            m_type = "video"
        elif ctype.startswith("audio/") or ext_low in (".mp3", ".wav", ".ogg", ".m4a"):
            m_type = "audio"
        else:
            m_type = "document"
        clean_disp_name = decoded_name.replace("|", "_").replace("]", ")")
        return f"[MEDIA:{m_type}|/uploads/{unique_fname}|{clean_disp_name}]"
    except Exception as e_att:
        print(f"[Email Inbound Attachment Save Warning]: {e_att}")
        return None


def _parse_email_address_list(raw_val: Optional[str]) -> List[str]:
    if not raw_val:
        return []
    parts = re.split(r"[,;\n]+", str(raw_val))
    cleaned: List[str] = []
    seen = set()
    for p in parts:
        _, addr = email.utils.parseaddr(p.strip())
        candidate = (addr or p).strip()
        if "@" in candidate and candidate.lower() not in seen:
            seen.add(candidate.lower())
            cleaned.append(candidate)
    return cleaned


async def send_email_message(
    to_email: str,
    subject: str,
    body_text: str,
    media_url: str = None,
    filename: str = None,
    cc_emails: str = None,
    bcc_emails: str = None,
    email_subtitle: str = "İletişim Merkezi",
    email_title: str = "",
    footer_note: str = "Nornia İletişim Merkezi üzerinden gönderilmiştir.",
) -> Dict[str, Any]:
    """
    Sends an outbound email via SMTP with optional CC, BCC, signature, and file attachment,
    using the unified minimalist Nornia HTML layout with inline logo.
    """
    try:
        from backend.main import settings_db
        from backend.services.notification_service import (
            normalize_smtp_host_and_port,
            deliver_mime_message_sync,
            render_nornia_email_html,
            build_nornia_mime_message,
            get_tenant_notification_settings,
        )
        channels_cfg = settings_db.get("channels", {})
        notif_cfg = get_tenant_notification_settings(settings_db) or {}

        smtp_user = str(channels_cfg.get("email_smtp_user") or "").strip()
        smtp_pass = str(channels_cfg.get("email_smtp_pass") or "").strip()
        raw_smtp_host = channels_cfg.get("email_smtp_host", "")
        raw_smtp_port = channels_cfg.get("email_smtp_port", 587)
        use_tls = bool(channels_cfg.get("email_use_tls", True))
        from_name = str(channels_cfg.get("email_from_name") or "Nornia").strip()

        # Fallback to Sistem Ayarları -> E-Posta Bildirimleri SMTP config when Channels SMTP is not filled
        if not smtp_user or not raw_smtp_host:
            n_user = str(notif_cfg.get("smtp_user") or "").strip()
            n_pass = str(notif_cfg.get("smtp_password") or notif_cfg.get("smtp_pass") or "").strip()
            n_host = str(notif_cfg.get("smtp_host") or "").strip()
            if n_user and n_host:
                smtp_user = n_user
                smtp_pass = n_pass
                raw_smtp_host = n_host
                raw_smtp_port = notif_cfg.get("smtp_port", 587)
                use_tls = bool(notif_cfg.get("smtp_use_tls", True))
                from_name = str(notif_cfg.get("smtp_from_name") or from_name or "Nornia").strip()

        smtp_host, smtp_port = normalize_smtp_host_and_port(
            raw_smtp_host,
            raw_smtp_port,
            smtp_user
        )

        if not smtp_host or not smtp_user:
            print("[Email Service] SMTP sunucu veya kullanıcı bilgisi bulunamadı. E-posta gönderilemedi.")
            return {"status": "error", "message": "SMTP server credentials are not configured."}

        to_list = _parse_email_address_list(to_email)
        cc_list = _parse_email_address_list(cc_emails)
        bcc_list = _parse_email_address_list(bcc_emails)
        if not to_list:
            return {"status": "error", "message": "Geçerli bir alıcı e-posta adresi bulunamadı."}

        all_recipients: List[str] = []
        seen_rcpt = set()
        for addr in to_list + cc_list + bcc_list:
            if addr.lower() not in seen_rcpt:
                seen_rcpt.add(addr.lower())
                all_recipients.append(addr)

        effective_body = body_text or ""
        signature_text = str(channels_cfg.get("email_signature") or "").strip()
        if signature_text and signature_text not in effective_body:
            effective_body = f"{effective_body.rstrip()}\n\n--\n{signature_text}" if effective_body.strip() else signature_text

        safe_html_body = html.escape(effective_body).replace("\n", "<br />")
        body_html = f'<div style="font-size: 13.5px; color: #334155; line-height: 1.7;">{safe_html_body}</div>'
        html_content = render_nornia_email_html(
            subtitle=email_subtitle or "İletişim Merkezi",
            title=email_title or "",
            body_html=body_html,
            footer_note=footer_note or "Nornia İletişim Merkezi üzerinden gönderilmiştir.",
            max_width=580,
        )

        attachments = []
        if media_url and "/uploads/" in media_url:
            rel_part = "uploads/" + media_url.split("/uploads/", 1)[1]
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            project_root = os.path.dirname(base_dir)
            for cand in [os.path.join(project_root, rel_part), os.path.join(base_dir, rel_part), rel_part]:
                if os.path.exists(cand) and os.path.isfile(cand):
                    doc_fname = filename or os.path.basename(cand)
                    with open(cand, "rb") as f:
                        attachments.append((doc_fname, f.read()))
                    break

        msg = build_nornia_mime_message(
            from_email=smtp_user,
            to_list=to_list,
            subject=subject or "Nornia Destek Yanıtı",
            plain_body=effective_body,
            html_body=html_content,
            from_name=from_name,
            cc_list=cc_list or None,
            attachments=attachments,
        )

        res = await asyncio.to_thread(
            deliver_mime_message_sync,
            smtp_host,
            smtp_port,
            smtp_user,
            smtp_pass,
            use_tls,
            all_recipients,
            msg.as_string()
        )
        if res.get("status") != "success":
            await log_event(user_id="System", action="EMAIL_EXCEPTION", module="Email", details=f"E-posta gönderme hatası: {res.get('message')}")
            return res
        print(f"[Email Service] E-posta başarıyla gönderildi -> {', '.join(all_recipients)} ({res.get('used_endpoint')})")
        await log_event(user_id="System", action="EMAIL_SENT", module="Email", details=f"E-posta yollandı: {', '.join(all_recipients)}")
        return {"status": "success", "message": f"E-posta gönderildi: {', '.join(to_list)}"}

    except Exception as e:
        print(f"[Email Service Exception]: {e}")
        await log_event(user_id="System", action="EMAIL_EXCEPTION", module="Email", details=f"E-posta gönderme hatası: {e}")
        return {"status": "error", "message": str(e)}


def parse_rfc822_email_bytes(raw_bytes: bytes) -> Optional[Dict[str, Any]]:
    """
    Parses raw RFC822 email bytes into clean sender, sender_name, subject, body, and media_tags.
    """
    msg = email.message_from_bytes(raw_bytes)
    raw_from = msg.get("From", "")
    raw_name, sender_addr = email.utils.parseaddr(raw_from)
    sender_addr = (sender_addr or "").strip()
    if not sender_addr:
        return None

    sender_name = decode_mime_header_value(raw_name).strip(' "\'')
    subject = decode_mime_header_value(msg.get("Subject", "")) or "(Konusuz E-Posta)"

    plain_chunks: List[str] = []
    html_chunks: List[str] = []
    media_tags: List[str] = []

    if msg.is_multipart():
        for part in msg.walk():
            if part.is_multipart():
                continue
            ctype = (part.get_content_type() or "").lower()
            cdisp = str(part.get("Content-Disposition") or "").lower()
            fname = part.get_filename()

            if "attachment" in cdisp or (fname and ctype not in ("text/plain", "text/html")):
                att_bytes = part.get_payload(decode=True)
                if att_bytes:
                    tag = _save_inbound_email_attachment(fname or "ek_dosya", ctype, att_bytes)
                    if tag:
                        media_tags.append(tag)
                continue

            if ctype == "text/plain":
                txt = decode_mime_part_bytes(part)
                if txt and txt.strip():
                    plain_chunks.append(txt)
            elif ctype == "text/html":
                htxt = decode_mime_part_bytes(part)
                if htxt and htxt.strip():
                    html_chunks.append(htxt)
            elif fname:
                att_bytes = part.get_payload(decode=True)
                if att_bytes:
                    tag = _save_inbound_email_attachment(fname, ctype, att_bytes)
                    if tag:
                        media_tags.append(tag)
    else:
        ctype = (msg.get_content_type() or "text/plain").lower()
        decoded_single = decode_mime_part_bytes(msg)
        if ctype == "text/html":
            html_chunks.append(decoded_single)
        else:
            plain_chunks.append(decoded_single)

    body = "\n\n".join(plain_chunks).strip()
    if body:
        # If sender put raw HTML inside text/plain, clean it as well
        if re.search(r"<(?:html|body|table|div|p|br|style|span)\b", body, flags=re.IGNORECASE):
            body = html_email_to_clean_text(body)
        else:
            body = html.unescape(body).replace("\r\n", "\n").replace("\r", "\n")
            body = re.sub(r"\n{3,}", "\n\n", body).strip()
    elif html_chunks:
        body = html_email_to_clean_text("\n".join(html_chunks))

    if not body and not media_tags:
        return None

    return {
        "sender": sender_addr,
        "sender_name": sender_name,
        "subject": subject,
        "body": body,
        "media_tags": media_tags,
        "headers_meta": {
            "auto_submitted": str(msg.get("Auto-Submitted") or "").strip().lower(),
            "precedence": str(msg.get("Precedence") or "").strip().lower(),
            "x_autoreply": str(msg.get("X-Autoreply") or msg.get("X-Autorespond") or "").strip().lower(),
            "x_nornia_mail_type": str(msg.get("X-Nornia-Mail-Type") or "").strip().lower(),
            "in_reply_to": str(msg.get("In-Reply-To") or "").strip().lower(),
            "references": str(msg.get("References") or "").strip().lower(),
        },
    }


async def poll_imap_inbox():
    """
    Background worker loop to poll IMAP inbox for incoming customer emails
    across default and multi-tenant channel configurations with socket timeout protection.
    """
    while True:
        try:
            from backend.main import settings_db
            from backend.services.chat_service import handle_inbound_chat_message

            tenant_Targets = [("tenant-default", settings_db.get("channels", {}))]
            t_ch_map = settings_db.get("tenant_channels")
            if isinstance(t_ch_map, dict):
                for t_id, t_cfg in t_ch_map.items():
                    if isinstance(t_cfg, dict) and str(t_id).strip() and str(t_id).strip() != "tenant-default":
                        tenant_Targets.append((str(t_id).strip(), t_cfg))

            seen_accounts = set()
            from backend.services.license_service import is_tenant_license_hard_expired
            for target_tenant_id, channels_cfg in tenant_Targets:
                if not isinstance(channels_cfg, dict):
                    continue
                if channels_cfg.get("email_enabled") is False:
                    continue
                if channels_cfg.get("email_imap_enabled") is False:
                    continue
                is_hard_exp, _ = is_tenant_license_hard_expired(settings_db, target_tenant_id)
                if is_hard_exp:
                    continue

                imap_host = str(channels_cfg.get("email_imap_host") or "").strip()
                try:
                    imap_port = int(channels_cfg.get("email_imap_port") or 993)
                except Exception:
                    imap_port = 993
                imap_user = str(channels_cfg.get("email_smtp_user") or "").strip()
                imap_pass = str(channels_cfg.get("email_smtp_pass") or "").strip()

                if not (imap_host and imap_user and imap_pass):
                    continue

                acct_key = (imap_host.lower(), imap_port, imap_user.lower())
                if acct_key in seen_accounts:
                    continue
                seen_accounts.add(acct_key)

                def _fetch_unread(h=imap_host, p=imap_port, u=imap_user, pw=imap_pass):
                    emails_list = []
                    mail = None
                    try:
                        mail = imaplib.IMAP4_SSL(h, p, timeout=15)
                        mail.login(u, pw)
                        mail.select("inbox")
                        status, response = mail.search(None, "UNSEEN")
                        if status == "OK" and response and response[0]:
                            for num in response[0].split():
                                status, data = mail.fetch(num, "(RFC822)")
                                if status == "OK" and data:
                                    for response_part in data:
                                        if isinstance(response_part, tuple) and response_part[1]:
                                            parsed_mail = parse_rfc822_email_bytes(response_part[1])
                                            if parsed_mail:
                                                emails_list.append(parsed_mail)
                    except Exception as ex:
                        print(f"[IMAP Poll Error ({u})]: {ex}")
                    finally:
                        if mail is not None:
                            try:
                                mail.logout()
                            except Exception:
                                pass
                    return emails_list

                own_addrs = {imap_user.lower()}
                try:
                    from backend.services.notification_service import get_tenant_notification_settings as _get_nt_cfg
                    _nc = _get_nt_cfg(settings_db, target_tenant_id) or {}
                    _nsu = str(_nc.get("smtp_user") or "").strip().lower()
                    if _nsu:
                        own_addrs.add(_nsu)
                except Exception:
                    pass
                _ignored_locals = {
                    "mailer-daemon", "postmaster", "noreply", "no-reply",
                    "do-not-reply", "donotreply", "bounces", "bounce",
                    "auto-reply", "autoreply",
                }

                incoming_emails = await asyncio.to_thread(_fetch_unread)
                for item in incoming_emails:
                    s_low = str(item.get("sender") or "").strip().lower()
                    s_local = s_low.split("@", 1)[0] if "@" in s_low else s_low
                    hm = item.get("headers_meta") or {}
                    refs_all = f"{hm.get('in_reply_to') or ''} {hm.get('references') or ''}"
                    skip_reason = ""
                    if s_low in own_addrs:
                        skip_reason = "self_sender"
                    elif s_local in _ignored_locals:
                        skip_reason = f"ignored_sender:{s_local}"
                    elif hm.get("x_nornia_mail_type") == "notification":
                        skip_reason = "system_notification"
                    elif "nornia-notif-" in refs_all:
                        skip_reason = "reply_to_system_notification"
                    elif hm.get("auto_submitted") and hm.get("auto_submitted") != "no":
                        skip_reason = f"auto_submitted:{hm.get('auto_submitted')}"
                    elif hm.get("precedence") in ("bulk", "junk", "list", "auto_reply"):
                        skip_reason = f"precedence:{hm.get('precedence')}"
                    elif hm.get("x_autoreply") in ("yes", "1", "true"):
                        skip_reason = "x_autoreply"
                    if skip_reason:
                        print(f"[Email Inbound Skipped ({target_tenant_id})] reason={skip_reason} from={s_low} subject='{item.get('subject')}'")
                        continue
                    print(f"[Email Inbound ({target_tenant_id})] Yeni e-posta alındı -> {item['sender']}: {item['subject']}")
                    msg_parts = []
                    for m_tag in item.get("media_tags", []):
                        msg_parts.append(m_tag)
                    msg_parts.append(f"E-Posta Konusu: {item['subject']}")
                    if item.get("body"):
                        msg_parts.append(item["body"])
                    formatted_text = "\n\n".join(msg_parts)

                    await handle_inbound_chat_message(
                        channel="email",
                        sender_info=item["sender"],
                        text=formatted_text,
                        recipient_phone_num=imap_user,
                        sender_display_name=item.get("sender_name") or None,
                        tenant_id=target_tenant_id,
                    )

        except Exception as e:
            print(f"[IMAP Poller Exception]: {e}")

        await asyncio.sleep(30)  # Poll every 30 seconds
