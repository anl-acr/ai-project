import datetime
import uuid
import re
from sqlalchemy import select, or_, func
from backend.database.config import AsyncSessionLocal
from backend.database.models import ChatSession, ChatMessage, Contact, BlacklistItem, BlockWord
from backend.services.rag_service import get_genai_client
from backend.services.websocket_manager import ws_manager

import time as _time_mod

_CHAT_CONTACTS_CACHE: dict = {"ts": 0.0, "contacts": []}
_CHAT_CONTACTS_CACHE_TTL = 5.0
_CHAT_BLOCKWORDS_CACHE: dict = {"ts": 0.0, "words": None}
_CHAT_BLOCKWORDS_CACHE_TTL = 5.0


def load_settings():
    try:
        from backend.main import settings_db, load_settings as _main_load_settings
        if isinstance(settings_db, dict) and settings_db:
            return settings_db
        return _main_load_settings()
    except Exception:
        pass
    import json
    import os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "settings.json")
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[Settings] Error loading settings in chat_service: {e}")
    return {}

async def auto_blacklist_sender(channel: str, sender_info: str, reason: str):
    from backend.main import add_system_log, settings_db, save_settings, is_phone_or_value_blacklisted
    async with AsyncSessionLocal() as session:
        already_bl, _ = await is_phone_or_value_blacklisted(sender_info, session)
        if not already_bl:
            item_type = "email" if channel.lower() in ("mail", "email") else "phone"
            item = BlacklistItem(
                type=item_type,
                value=sender_info,
                reason=reason,
                timestamp=datetime.datetime.utcnow()
            )
            session.add(item)
            await session.commit()
            await session.refresh(item)
            current_list = settings_db.setdefault("blacklist", [])
            current_list.insert(0, {
                "id": item.id,
                "type": item_type,
                "value": sender_info,
                "reason": reason,
                "timestamp": item.timestamp.isoformat() if item.timestamp else datetime.datetime.utcnow().isoformat()
            })
            settings_db["blacklist"] = current_list
            save_settings(settings_db)
            print(f"[Abuse Shield] Auto-blacklisted sender: {sender_info} (Reason: {reason})")
            add_system_log("ABUSE_SHIELD", "WARNING", f"Gönderici Kara Listeye Alındı: {sender_info} (Sebep: {reason})")

def resolve_contact_name_by_phone(contacts: list, phone_info: str):
    if not phone_info:
        return None
    clean_target = re.sub(r"\D", "", str(phone_info))
    if not clean_target:
        return None
    for c in contacts:
        if c.phone_number:
            if c.phone_number.strip() == str(phone_info).strip():
                return f"{c.first_name} {c.last_name}".strip()
            c_clean = re.sub(r"\D", "", str(c.phone_number))
            if c_clean and c_clean == clean_target:
                return f"{c.first_name} {c.last_name}".strip()
            if len(c_clean) >= 10 and len(clean_target) >= 10:
                if c_clean[-10:] == clean_target[-10:]:
                    return f"{c.first_name} {c.last_name}".strip()
    return None

async def handle_inbound_chat_message(
    channel: str,
    sender_info: str,
    text: str,
    recipient_phone_id: str = None,
    recipient_phone_num: str = None,
    sender_display_name: str = None,
    tenant_id: str = "tenant-default",
    button_value: str = None,
):
    """
    Handles an incoming customer chat message from social channels (whatsapp, instagram, telegram, facebook, mail).
    Creates or loads the active session, saves the message, broadcasts it, and generates an automated AI reply
    using Gemini API if the session is currently assigned to the AI.
    """
    print(f"[Chat Service] Inbound message from {sender_info} on channel {channel} (Recipient ID: {recipient_phone_id}): '{text}'")
    try:
        from backend.main import is_phone_or_value_blacklisted, settings_db, add_system_log
        from backend.services.license_service import is_tenant_license_hard_expired
        is_hard_exp, exp_reason = is_tenant_license_hard_expired(settings_db, tenant_id or "tenant-default")
        if is_hard_exp:
            print(f"[Omnichannel License Block] Dropped inbound {channel} message from {sender_info}: {exp_reason}")
            try:
                add_system_log("LICENSE_BLOCK", "WARNING", f"Omnichannel ({channel}) gelen mesajı lisans süresi dolduğu için engellendi: {sender_info}")
            except Exception:
                pass
            return None
        is_loadtest_sender = str(sender_info or "").startswith("loadtest-wa-")

        # 1. Blacklist check in its own short, non-nested DB session (prevents pool deadlock!)
        if not is_loadtest_sender:
            async with AsyncSessionLocal() as session:
                is_bl, _ = await is_phone_or_value_blacklisted(sender_info, session)
                if is_bl:
                    print(f"[Abuse Shield] Ignored message from blacklisted sender: {sender_info}")
                    return "Görüşmeniz suistimal tespiti nedeniyle sistem tarafından otomatik olarak sonlandırılmıştır."

        # 2. Survey & CSAT interceptors MUST run OUTSIDE any open AsyncSessionLocal
        #    because each interceptor acquires its own DB session (nested sessions deadlock the pool under concurrency).
        if not is_loadtest_sender:
            # --- POST-VOICE-CALL WHATSAPP SURVEY / NPS REPLY INTERCEPTOR ---
            try:
                from backend.services.voice_whatsapp_survey_service import try_handle_voice_whatsapp_survey_reply
                consumed_voice_survey = await try_handle_voice_whatsapp_survey_reply(
                    channel=channel,
                    sender_info=str(sender_info),
                    text=str(text or ""),
                )
                if consumed_voice_survey:
                    print(f"[VoiceWhatsAppSurvey] Consumed post-call survey reply from {sender_info}: '{text}'")
                    return None
            except Exception as exc_vs:
                print(f"[VoiceWhatsAppSurvey Interceptor Warning]: {exc_vs}")

            # --- OMNICHANNEL CSAT SURVEY REPLY / FEEDBACK INTERCEPTOR ---
            try:
                from backend.services.omnichannel_csat_service import try_handle_omnichannel_csat_reply
                consumed_csat = await try_handle_omnichannel_csat_reply(
                    channel=channel,
                    sender_info=str(sender_info),
                    text=str(text or ""),
                    recipient_phone_id=recipient_phone_id,
                )
                if consumed_csat:
                    print(f"[Omnichannel CSAT] Consumed survey reply from {sender_info} on {channel}: '{text}'")
                    return None
            except Exception as exc_csat:
                print(f"[Omnichannel CSAT Interceptor Warning]: {exc_csat}")

        # 3. 2FA OTP check (only opens DB session if the text is actually a 2FA command!)
        if not is_loadtest_sender and str(channel or "").lower() == "whatsapp":
            raw_norm = str(text or "").strip().lower()
            tr_map = str.maketrans("ığüşöçİĞÜŞÖÇ", "igusocigusoc")
            clean_cmd = re.sub(r"[^a-z0-9\s]", "", raw_norm.translate(tr_map)).strip()
            clean_cmd = re.sub(r"\s+", " ", clean_cmd)
            explicit_2fa_cmds = {"giris kodu", "giriskodu", "2fa", "2fa kodu", "2fa kod", "dogrulama kodu", "login kodu"}
            short_2fa_cmds = {"kod", "giris"}

            if clean_cmd in explicit_2fa_cmds or clean_cmd in short_2fa_cmds:
                async with AsyncSessionLocal() as session:
                    import json as _json
                    from backend.database.models import SystemUser
                    from backend.main import settings_db, add_system_log
                    from backend.services.totp_service import (
                        normalize_phone_last10,
                        generate_whatsapp_otp,
                        format_whatsapp_2fa_message,
                        _WHATSAPP_OTP_CACHE
                    )
                    from backend.services.whatsapp_service import send_whatsapp_message

                    def _safe_dict(raw_val):
                        if isinstance(raw_val, dict):
                            return raw_val
                        if isinstance(raw_val, str) and raw_val.strip().startswith("{"):
                            try:
                                parsed = _json.loads(raw_val)
                                if isinstance(parsed, dict):
                                    return parsed
                            except Exception:
                                pass
                        return {}

                    sender_last10 = normalize_phone_last10(sender_info)
                    matched_keys = [sender_last10] if sender_last10 else []
                    matched_user_name = None
                    user_matched = False

                    if len(sender_last10) == 10:
                        # 1. Check PostgreSQL SystemUser records safely
                        try:
                            stmt_users = select(SystemUser)
                            res_users = await session.execute(stmt_users)
                            for su in res_users.scalars().all():
                                u_gsm = normalize_phone_last10(getattr(su, "gsm_number", "") or "")
                                fm = _safe_dict(getattr(su, "follow_me", None))
                                u_fm = normalize_phone_last10(fm.get("mobile_number", ""))
                                cpp = _safe_dict(getattr(su, "call_panel_prefs", None))
                                tf_meta = _safe_dict(cpp.get("twoFactorMeta"))
                                u_tf_phone = normalize_phone_last10(tf_meta.get("phone", ""))
                                if sender_last10 in (u_gsm, u_fm, u_tf_phone):
                                    user_matched = True
                                    if getattr(su, "id", None) is not None:
                                        matched_keys.append(str(su.id))
                                    if getattr(su, "extension", None):
                                        matched_keys.append(str(su.extension))
                                    if getattr(su, "email", None):
                                        matched_keys.append(str(su.email))
                                    if not matched_user_name:
                                        matched_user_name = (
                                            str(getattr(su, "full_name", "") or "").strip()
                                            or f"{getattr(su, 'first_name', '') or ''} {getattr(su, 'last_name', '') or ''}".strip()
                                            or str(getattr(su, "email", "") or "").strip()
                                            or str(getattr(su, "extension", "") or "").strip()
                                            or "Kullanıcı"
                                        )
                        except Exception as e_su_2fa:
                            print(f"[WhatsApp 2FA DB Lookup Warning]: {e_su_2fa}")
                            try:
                                await session.rollback()
                            except Exception:
                                pass

                        # 2. Check settings_db["users"] fallback
                        for u_dict in settings_db.get("users", []):
                            if not isinstance(u_dict, dict):
                                continue
                            d_gsm = normalize_phone_last10(u_dict.get("gsm_number") or "")
                            d_fm_obj = _safe_dict(u_dict.get("follow_me"))
                            d_fm = normalize_phone_last10(d_fm_obj.get("mobile_number", ""))
                            d_cpp = _safe_dict(u_dict.get("call_panel_prefs"))
                            d_tf_phone = normalize_phone_last10(_safe_dict(d_cpp.get("twoFactorMeta")).get("phone", ""))
                            if sender_last10 in (d_gsm, d_fm, d_tf_phone):
                                user_matched = True
                                if u_dict.get("id") is not None:
                                    matched_keys.append(str(u_dict.get("id")))
                                if u_dict.get("extension"):
                                    matched_keys.append(str(u_dict.get("extension")))
                                if u_dict.get("email"):
                                    matched_keys.append(str(u_dict.get("email")))
                                if u_dict.get("username"):
                                    matched_keys.append(str(u_dict.get("username")))
                                if not matched_user_name:
                                    matched_user_name = (
                                        str(u_dict.get("full_name") or u_dict.get("name") or "").strip()
                                        or f"{u_dict.get('first_name', '')} {u_dict.get('last_name', '')}".strip()
                                        or str(u_dict.get("email") or "").strip()
                                        or str(u_dict.get("extension") or "").strip()
                                        or "Kullanıcı"
                                    )

                        # 3. Also match active pending setup/test sessions in _WHATSAPP_OTP_CACHE (e.g. before modal save)
                        pending_entry = _WHATSAPP_OTP_CACHE.get(sender_last10)
                        if isinstance(pending_entry, dict):
                            user_matched = True
                            for pk in pending_entry.get("keys", []):
                                if pk and str(pk) not in matched_keys:
                                    matched_keys.append(str(pk))
                            if not matched_user_name:
                                matched_user_name = str(pending_entry.get("user_name") or "").strip() or "Kullanıcı"

                    if user_matched:
                        resolved_name = matched_user_name or "Kullanıcı"
                        otp_info = generate_whatsapp_otp(matched_keys, sender_info, ttl_seconds=300, user_name=resolved_name)
                        reply_msg = format_whatsapp_2fa_message(resolved_name, otp_info["code"], ttl_seconds=300)
                        await send_whatsapp_message(sender_info, reply_msg, phone_number_id=recipient_phone_id)
                        add_system_log(
                            "SECURITY",
                            "INFO",
                            f"WhatsApp 'Giriş Kodu' talebi karşılandı: {resolved_name} ({sender_info}) için 5 dk geçerli 2FA kodu gönderildi."
                        )
                        return reply_msg
                    elif clean_cmd in explicit_2fa_cmds:
                        no_user_msg = (
                            "🔐 *AIDA İki Faktörlü Doğrulama (2FA)*\n\n"
                            "Bu telefon numarası ile eşleşen bir AIDA kullanıcı hesabı bulunamadı.\n"
                            "Lütfen *Kullanıcı Yönetimi > Özellikler > İki Aşamalı Doğrulama (WhatsApp)* "
                            "alanından cep telefonu numaranızın tanımlı olduğundan emin olunuz."
                        )
                        await send_whatsapp_message(sender_info, no_user_msg, phone_number_id=recipient_phone_id)
                        return no_user_msg

        # 4. Block-word screening (5-second RAM cache so normal messages don't scan block_words every time)
        matched_word = None
        if not is_loadtest_sender:
            now_bw = _time_mod.monotonic()
            if _CHAT_BLOCKWORDS_CACHE["words"] is not None and (now_bw - _CHAT_BLOCKWORDS_CACHE["ts"]) < _CHAT_BLOCKWORDS_CACHE_TTL:
                block_words = _CHAT_BLOCKWORDS_CACHE["words"]
            else:
                async with AsyncSessionLocal() as session:
                    stmt_bw = select(BlockWord)
                    res_bw = await session.execute(stmt_bw)
                    block_words = [bw.word.lower() for bw in res_bw.scalars().all()]
                _CHAT_BLOCKWORDS_CACHE["words"] = block_words
                _CHAT_BLOCKWORDS_CACHE["ts"] = now_bw
            text_lower = text.lower()
            for w in block_words:
                if w in text_lower:
                    matched_word = w
                    break

        if matched_word:
            reason = f"Yasaklı Kelime Tespiti: '{matched_word}'"
            await auto_blacklist_sender(channel, sender_info, reason)
            async with AsyncSessionLocal() as session:
                # Close/create closed session
                stmt_sess = select(ChatSession).where(
                    ChatSession.channel == channel,
                    ChatSession.sender_info == sender_info,
                    ChatSession.status == "active"
                )
                res_sess = await session.execute(stmt_sess)
                chat_session = res_sess.scalar_one_or_none()
                if not chat_session:
                    chat_session = ChatSession(
                        id=str(uuid.uuid4()),
                        channel=channel,
                        sender_info=sender_info,
                        status="closed",
                        assigned_agent="ai"
                    )
                    session.add(chat_session)
                else:
                    chat_session.status = "closed"
                    
                db_message = ChatMessage(
                    session_id=chat_session.id,
                    direction="inbound",
                    sender="customer",
                    text=text
                )
                session.add(db_message)
                
                db_reply = ChatMessage(
                    session_id=chat_session.id,
                    direction="outbound",
                    sender="ai",
                    text="Görüşmeniz suistimal tespiti nedeniyle sistem tarafından otomatik olarak sonlandırılmıştır."
                )
                session.add(db_reply)
                await session.commit()
                closed_session_id = chat_session.id
                closed_reply_text = db_reply.text

            # Broadcast updates outside DB session
            await ws_manager.broadcast_omnichannel_event({
                "type": "session_update",
                "session": {
                    "id": closed_session_id,
                    "channel": channel,
                    "sender_info": sender_info,
                    "status": "closed",
                    "assigned_agent": "ai",
                    "last_message_time": datetime.datetime.utcnow().isoformat(),
                    "last_message_text": closed_reply_text
                }
            })
            return closed_reply_text
        
        if is_loadtest_sender:
            # Isolated Load-Test fast path: exercises 100% of PostgreSQL ChatSession + ChatMessage
            # writes and live WebSocket broadcast, releasing DB connection BEFORE WS fanout
            # and without calling external Meta Graph API or paid Gemini LLM tokens.
            lt_reply_text = "[LoadTest] Mesajınız alındı ve kayda geçti."
            async with AsyncSessionLocal() as session:
                stmt = select(ChatSession).where(
                    ChatSession.channel == channel,
                    ChatSession.sender_info == sender_info,
                    ChatSession.status == "active"
                ).order_by(ChatSession.last_message_time.desc()).limit(1)
                chat_session = (await session.execute(stmt)).scalar_one_or_none()
                now_dt = datetime.datetime.utcnow()
                if not chat_session:
                    chat_session = ChatSession(
                        id=str(uuid.uuid4()),
                        channel=channel,
                        sender_info=sender_info,
                        status="active",
                        assigned_agent="ai",
                        last_message_time=now_dt,
                    )
                    session.add(chat_session)
                else:
                    chat_session.last_message_time = now_dt
                session_id = chat_session.id
                db_in = ChatMessage(
                    session_id=session_id,
                    direction="inbound",
                    sender="customer",
                    text=text,
                )
                db_out = ChatMessage(
                    session_id=session_id,
                    direction="outbound",
                    sender="ai",
                    text=lt_reply_text,
                )
                session.add(db_in)
                session.add(db_out)
                await session.commit()
                await session.refresh(db_in)
                await session.refresh(db_out)
                in_id = db_in.id
                in_ts = db_in.timestamp.isoformat()
                out_id = db_out.id
                out_ts = db_out.timestamp.isoformat()
                sess_ts = chat_session.last_message_time.isoformat()

            await ws_manager.broadcast_omnichannel_event({
                "type": "message",
                "message": {
                    "id": in_id,
                    "session_id": session_id,
                    "direction": "inbound",
                    "sender": "customer",
                    "text": text,
                    "timestamp": in_ts,
                },
            })
            await ws_manager.broadcast_omnichannel_event({
                "type": "session_update",
                "session": {
                    "id": session_id,
                    "channel": channel,
                    "sender_info": sender_info,
                    "sender_name": None,
                    "recipient_info": None,
                    "status": "active",
                    "assigned_agent": "ai",
                    "assigned_user": None,
                    "last_message_time": sess_ts,
                    "last_message_text": text,
                    "last_message_direction": "inbound",
                    "last_message_sender": "customer",
                },
            })
            await ws_manager.broadcast_omnichannel_event({
                "type": "message",
                "message": {
                    "id": out_id,
                    "session_id": session_id,
                    "direction": "outbound",
                    "sender": "ai",
                    "text": lt_reply_text,
                    "timestamp": out_ts,
                },
            })
            return lt_reply_text

        async with AsyncSessionLocal() as session:
            # Resolve sender name from Contact directory (5s RAM cache to prevent full-table scan per msg)
            now_mono = _time_mod.monotonic()
            if (now_mono - _CHAT_CONTACTS_CACHE["ts"]) < _CHAT_CONTACTS_CACHE_TTL and _CHAT_CONTACTS_CACHE["contacts"] is not None:
                contacts = _CHAT_CONTACTS_CACHE["contacts"]
            else:
                stmt_contacts = select(Contact)
                res_contacts = await session.execute(stmt_contacts)
                contacts = res_contacts.scalars().all()
                _CHAT_CONTACTS_CACHE["contacts"] = contacts
                _CHAT_CONTACTS_CACHE["ts"] = now_mono
            contact_by_email = {
                str(c.email).strip().lower(): f"{c.first_name or ''} {c.last_name or ''}".strip()
                for c in contacts
                if c.email
            }

            is_email_ch = str(channel or "").strip().lower() in ("mail", "email") or "@" in str(sender_info or "")
            sender_name = None
            if is_email_ch:
                sender_name = contact_by_email.get(str(sender_info or "").strip().lower()) or (
                    str(sender_display_name).strip() if sender_display_name else None
                )
            else:
                sender_name = resolve_contact_name_by_phone(contacts, sender_info) or (
                    str(sender_display_name).strip() if sender_display_name else None
                )

            # 1. Fetch active session or create new one
            if is_email_ch:
                stmt = select(ChatSession).where(
                    func.lower(ChatSession.channel).in_(["email", "mail"]),
                    func.lower(ChatSession.sender_info) == str(sender_info or "").strip().lower(),
                    ChatSession.status == "active"
                ).order_by(ChatSession.last_message_time.desc())
            else:
                clean_sender = re.sub(r"\D", "", str(sender_info))
                sender_conds = [ChatSession.sender_info == sender_info]
                if clean_sender:
                    sender_conds.append(ChatSession.sender_info == clean_sender)
                    sender_conds.append(ChatSession.sender_info == f"+{clean_sender}")
                stmt = select(ChatSession).where(
                    ChatSession.channel == channel,
                    or_(*sender_conds),
                    ChatSession.status == "active"
                ).order_by(ChatSession.last_message_time.desc())
            result = await session.execute(stmt)
            chat_sessions = result.scalars().all()
            
            chat_session = chat_sessions[0] if chat_sessions else None
            
            # Auto-close older duplicate active sessions if any exist
            if chat_sessions and len(chat_sessions) > 1:
                for old_sess in chat_sessions[1:]:
                    old_sess.status = "closed"
                await session.commit()
            
            # Load channel settings & match specific WhatsApp line account if available
            settings_data = load_settings()
            ch_settings = settings_data.get("channels", {})
            whatsapp_accounts = ch_settings.get("whatsapp_accounts", [])

            matched_account = None
            if recipient_phone_id and whatsapp_accounts:
                for acc in whatsapp_accounts:
                    if str(acc.get("phone_number_id", "")).strip() == str(recipient_phone_id).strip():
                        matched_account = acc
                        break

            recipient_label = None
            if matched_account:
                recipient_label = matched_account.get("name", "")
                if matched_account.get("display_phone_number"):
                    recipient_label += f" ({matched_account.get('display_phone_number')})"
                if matched_account.get("phone_number_id"):
                    recipient_label += f" ID:{matched_account.get('phone_number_id')}"
            elif recipient_phone_num:
                recipient_label = recipient_phone_num
                if recipient_phone_id:
                    recipient_label += f" ID:{recipient_phone_id}"
            elif recipient_phone_id:
                recipient_label = f"ID:{recipient_phone_id}"

            is_new = False
            if not chat_session:
                is_new = True
                chat_session = ChatSession(
                    id=str(uuid.uuid4()),
                    channel=channel,
                    sender_info=sender_info,
                    status="active",
                    assigned_agent="ai",
                    recipient_info=recipient_label
                )
                session.add(chat_session)
                await session.commit()
                print(f"[Chat Service] Created new chat session: {chat_session.id} (Recipient: {recipient_label})")
            else:
                chat_session.last_message_time = datetime.datetime.utcnow()
                if recipient_label and not chat_session.recipient_info:
                    chat_session.recipient_info = recipient_label
                await session.commit()
                
            session_id = chat_session.id
            assigned_agent = chat_session.assigned_agent

            # 2. Save the inbound message from customer
            db_message = ChatMessage(
                session_id=session_id,
                direction="inbound",
                sender="customer",
                text=text
            )
            session.add(db_message)
            await session.commit()
            await session.refresh(db_message)

            # 3. Broadcast the inbound message and session updates to WebSocket
            msg_payload = {
                "id": db_message.id,
                "session_id": session_id,
                "direction": db_message.direction,
                "sender": db_message.sender,
                "text": db_message.text,
                "timestamp": db_message.timestamp.isoformat()
            }
            
            await ws_manager.broadcast_omnichannel_event({
                "type": "message",
                "message": msg_payload
            })

            await ws_manager.broadcast_omnichannel_event({
                "type": "session_update",
                "session": {
                    "id": session_id,
                    "channel": channel,
                    "sender_info": sender_info,
                    "sender_name": sender_name,
                    "recipient_info": chat_session.recipient_info,
                    "status": chat_session.status,
                    "assigned_agent": assigned_agent,
                    "assigned_user": chat_session.assigned_user,
                    "last_message_time": chat_session.last_message_time.isoformat(),
                    "last_message_text": text,
                    "last_message_direction": "inbound",
                    "last_message_sender": "customer",
                }
            })

            # Isolated Load-Test shortcut: exercises 100% of DB + WebSocket pipeline
            # without calling external Meta Graph API or consuming paid Gemini LLM tokens.
            if str(sender_info or "").startswith("loadtest-wa-"):
                lt_reply_text = "[LoadTest] Mesajınız alındı ve kayda geçti."
                lt_out = ChatMessage(
                    session_id=session_id,
                    direction="outbound",
                    sender="ai",
                    text=lt_reply_text,
                )
                session.add(lt_out)
                chat_session.last_message_time = datetime.datetime.utcnow()
                await session.commit()
                await session.refresh(lt_out)
                await ws_manager.broadcast_omnichannel_event({
                    "type": "message",
                    "message": {
                        "id": lt_out.id,
                        "session_id": session_id,
                        "direction": "outbound",
                        "sender": "ai",
                        "text": lt_reply_text,
                        "timestamp": lt_out.timestamp.isoformat(),
                    },
                })
                return lt_reply_text

            # If this session is assigned to a human representative, mark them busy on omnichannel
            if str(assigned_agent or "").lower() == "human" and getattr(chat_session, "assigned_user", None):
                try:
                    from backend.services.agent_presence import mark_agent_omnichannel_activity
                    await mark_agent_omnichannel_activity(
                        agent_identifier=str(chat_session.assigned_user),
                        session_id=session_id,
                        channel=channel,
                        sender_info=sender_info,
                        direction="inbound",
                    )
                except Exception as e_om:
                    print(f"[Chat Service Omnichannel Busy Mark Warning]: {e_om}")

            # Check for direct representative takeover request
            text_clean = text.strip().lower()
            if (str(assigned_agent or "ai").lower() == "ai" or not getattr(chat_session, "assigned_user", None)) and (
                text_clean in ["canlı temsilci", "temsilci", "btn_human", "canlı temsilciye bağlan"]
                or "canlı temsilci" in text_clean
            ):
                chat_session.assigned_agent = "human"
                await session.commit()

                acd_res = {}
                try:
                    from backend.services.agent_presence import auto_assign_chat_session_from_queue
                    acd_res = await auto_assign_chat_session_from_queue(
                        session_id=session_id,
                        channel=channel,
                        sender_info=sender_info,
                        matched_account=matched_account,
                    )
                except Exception as e_acd:
                    print(f"[Chat Service ACD Error]: {e_acd}")

                await session.refresh(chat_session)

                if acd_res.get("status") == "assigned" and acd_res.get("assigned_user"):
                    transfer_text = (
                        f"Talebiniz alındı. Sizi {acd_res.get('queue_name') or 'Müşteri Hizmetleri'} birimimizden "
                        f"temsilcimiz {acd_res.get('assigned_user')} ile görüştürüyorum, lütfen bekleyin."
                    )
                else:
                    transfer_text = (
                        "Talebiniz alındı. Sizi canlı müşteri temsilcisi kuyruğumuza aktardım, "
                        "ilk müsait temsilcimiz en kısa sürede sizinle iletişime geçecektir."
                    )
                
                db_reply = ChatMessage(
                    session_id=session_id,
                    direction="outbound",
                    sender="human",
                    text=transfer_text
                )
                session.add(db_reply)
                await session.commit()
                await session.refresh(db_reply)
                
                await ws_manager.broadcast_omnichannel_event({
                    "type": "message",
                    "message": {
                        "id": db_reply.id,
                        "session_id": session_id,
                        "direction": db_reply.direction,
                        "sender": db_reply.sender,
                        "text": db_reply.text,
                        "timestamp": db_reply.timestamp.isoformat()
                    }
                })
                
                await ws_manager.broadcast_omnichannel_event({
                    "type": "session_update",
                    "session": {
                        "id": session_id,
                        "channel": channel,
                        "sender_info": sender_info,
                        "sender_name": sender_name,
                        "recipient_info": chat_session.recipient_info,
                        "status": chat_session.status,
                        "assigned_agent": "human",
                        "assigned_user": chat_session.assigned_user,
                        "last_message_time": chat_session.last_message_time.isoformat(),
                        "last_message_text": transfer_text
                    }
                })
                
                if channel.lower() == "whatsapp":
                    import asyncio
                    from backend.services.whatsapp_service import send_whatsapp_message
                    asyncio.create_task(send_whatsapp_message(sender_info, transfer_text))
                    
                return transfer_text

            # 4. If assigned agent is AI, generate response (respect email_ai_enabled for inbound email)
            if assigned_agent == "ai" and str(channel or "").lower() in ("mail", "email"):
                _em_tid = getattr(chat_session, "tenant_id", None) or tenant_id or "tenant-default"
                _em_t_ch = (settings_db.get("tenant_channels") or {}).get(_em_tid) if isinstance(settings_db.get("tenant_channels"), dict) else None
                _em_ch_cfg = _em_t_ch if isinstance(_em_t_ch, dict) and _em_t_ch else (settings_db.get("channels") or {})
                if not bool(_em_ch_cfg.get("email_ai_enabled", False)):
                    chat_session.assigned_agent = "human"
                    assigned_agent = "human"
                    try:
                        from backend.services.agent_presence import auto_assign_chat_session_from_queue
                        await auto_assign_chat_session_from_queue(
                            session_id=session_id,
                            channel=channel,
                            sender_info=sender_info,
                            target_queue=str(_em_ch_cfg.get("email_target_queue") or _em_ch_cfg.get("omnichannel_target_queue") or ""),
                            matched_account=matched_account,
                        )
                    except Exception:
                        pass
                    await session.commit()
                    await ws_manager.broadcast_omnichannel_event({
                        "type": "session_update",
                        "session": {
                            "id": session_id,
                            "channel": channel,
                            "sender_info": sender_info,
                            "sender_name": sender_name,
                            "recipient_info": chat_session.recipient_info,
                            "status": chat_session.status,
                            "assigned_agent": "human",
                            "assigned_user": chat_session.assigned_user,
                            "last_message_time": chat_session.last_message_time.isoformat(),
                            "last_message_text": text,
                        },
                    })
                    print(f"[Email AI Disabled] Session {session_id} routed to human queue (email_ai_enabled=False).")
                    return None

            if assigned_agent == "ai":
                # Fetch message history for context
                stmt_hist = select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.timestamp.asc())
                hist_res = await session.execute(stmt_hist)
                history = hist_res.scalars().all()
                
                chat_history_str = []
                for h in history:
                    speaker = "Müşteri"
                    if h.sender == "ai":
                        speaker = "Yapay Zeka Temsilcisi"
                    elif h.sender == "human":
                        speaker = "Müşteri Temsilcisi"
                    chat_history_str.append(f"{speaker}: {h.text}")
                    
                history_context = "\n".join(chat_history_str)

                # 4A. Check if an active Omnichannel Chatbot Studio flow is bound to this channel/line
                try:
                    from backend.services.chatbot_service import match_active_chatbot, process_chatbot_turn
                    from backend.main import save_settings as _save_chatbot_settings
                    sess_tid = getattr(chat_session, "tenant_id", None) or tenant_id or "tenant-default"
                    matched_chatbot = match_active_chatbot(
                        settings_db,
                        channel=channel,
                        tenant_id=sess_tid,
                        recipient_phone_id=recipient_phone_id,
                        bot_id_override=recipient_phone_id if str(channel or "").lower() == "webchat" else None,
                    )
                    if matched_chatbot:
                        bot_res = await process_chatbot_turn(
                            bot=matched_chatbot,
                            session_id=session_id,
                            user_text=text,
                            channel=channel,
                            button_value=button_value,
                            history_lines=chat_history_str,
                            settings_db=settings_db,
                            tenant_id=sess_tid,
                            is_new_session=is_new,
                            dry_run=False,
                        )
                        try:
                            _save_chatbot_settings(settings_db)
                        except Exception:
                            pass

                        # Auto-save CRM Contact if form node collected lead data
                        crm_lead = bot_res.get("save_crm_contact")
                        if isinstance(crm_lead, dict) and (crm_lead.get("phone") or crm_lead.get("email")):
                            try:
                                full_n = str(crm_lead.get("full_name") or sender_name or "Chatbot Müşterisi").strip()
                                parts_n = full_n.split(" ", 1)
                                fn = parts_n[0]
                                ln = parts_n[1] if len(parts_n) > 1 else ""
                                lead_phone = str(crm_lead.get("phone") or (sender_info if channel.lower() == "whatsapp" else f"wc-{session_id[:8]}")).strip()
                                lead_email = str(crm_lead.get("email") or "").strip() or None
                                existing_c = await session.execute(
                                    select(Contact).where(Contact.tenant_id == sess_tid, Contact.phone_number == lead_phone)
                                )
                                c_obj = existing_c.scalar_one_or_none()
                                if not c_obj:
                                    c_obj = Contact(
                                        tenant_id=sess_tid,
                                        first_name=fn,
                                        last_name=ln,
                                        phone_number=lead_phone,
                                        email=lead_email,
                                    )
                                    session.add(c_obj)
                                else:
                                    if fn:
                                        c_obj.first_name = fn
                                    if ln:
                                        c_obj.last_name = ln
                                    if lead_email:
                                        c_obj.email = lead_email
                            except Exception as e_crm:
                                print(f"[Chatbot CRM Lead Save Warning]: {e_crm}")

                        bot_reply_text = str(bot_res.get("reply_text") or "").strip()
                        bot_buttons = bot_res.get("buttons") or []

                        if bot_res.get("action") == "transfer":
                            chat_session.assigned_agent = "human"
                            try:
                                from backend.services.agent_presence import auto_assign_chat_session_from_queue
                                await auto_assign_chat_session_from_queue(
                                    session_id=session_id,
                                    channel=channel,
                                    sender_info=sender_info,
                                    matched_account=matched_account,
                                )
                            except Exception as e_tr:
                                print(f"[Chatbot Transfer ACD Warning]: {e_tr}")
                        elif bot_res.get("action") == "close":
                            chat_session.status = "closed"

                        if bot_reply_text:
                            db_bot_reply = ChatMessage(
                                session_id=session_id,
                                direction="outbound",
                                sender="ai",
                                text=bot_reply_text,
                            )
                            session.add(db_bot_reply)
                            chat_session.last_message_time = datetime.datetime.utcnow()
                            await session.commit()
                            await session.refresh(db_bot_reply)
                            await session.refresh(chat_session)

                            await ws_manager.broadcast_omnichannel_event({
                                "type": "message",
                                "message": {
                                    "id": db_bot_reply.id,
                                    "session_id": session_id,
                                    "direction": db_bot_reply.direction,
                                    "sender": db_bot_reply.sender,
                                    "text": db_bot_reply.text,
                                    "timestamp": db_bot_reply.timestamp.isoformat(),
                                },
                            })
                            await ws_manager.broadcast_omnichannel_event({
                                "type": "session_update",
                                "session": {
                                    "id": session_id,
                                    "channel": channel,
                                    "sender_info": sender_info,
                                    "sender_name": sender_name,
                                    "recipient_info": chat_session.recipient_info,
                                    "status": chat_session.status,
                                    "assigned_agent": chat_session.assigned_agent,
                                    "assigned_user": chat_session.assigned_user,
                                    "last_message_time": chat_session.last_message_time.isoformat(),
                                    "last_message_text": bot_reply_text,
                                },
                            })

                            # Dispatch outbound over channel transport
                            import asyncio
                            ch_l = str(channel or "").lower()
                            if ch_l == "whatsapp":
                                from backend.services.whatsapp_service import send_whatsapp_message, send_whatsapp_buttons
                                wa_tok = matched_account.get("access_token") if matched_account else None
                                wa_pid = matched_account.get("phone_number_id") if matched_account else recipient_phone_id
                                if bot_buttons and len(bot_buttons) <= 3:
                                    wa_btns = [{"id": str(b.get("value") or b.get("id"))[:20], "title": str(b.get("label") or "")[:20]} for b in bot_buttons]
                                    asyncio.create_task(send_whatsapp_buttons(sender_info, bot_reply_text, wa_btns, token=wa_tok, phone_number_id=wa_pid))
                                else:
                                    full_wa_txt = bot_reply_text
                                    if bot_buttons:
                                        opts_txt = "\n".join([f"{i + 1}. {b.get('label')}" for i, b in enumerate(bot_buttons)])
                                        full_wa_txt = f"{bot_reply_text}\n\n{opts_txt}"
                                    asyncio.create_task(send_whatsapp_message(sender_info, full_wa_txt, token=wa_tok, phone_number_id=wa_pid))
                            elif ch_l == "telegram":
                                from backend.services.telegram_service import send_telegram_message
                                tg_txt = bot_reply_text
                                if bot_buttons:
                                    tg_txt += "\n\n" + "\n".join([f"{i + 1}. {b.get('label')}" for i, b in enumerate(bot_buttons)])
                                asyncio.create_task(send_telegram_message(sender_info, tg_txt))
                            elif ch_l in ("instagram", "facebook"):
                                from backend.services.meta_service import send_meta_message
                                meta_txt = bot_reply_text
                                if bot_buttons:
                                    meta_txt += "\n\n" + "\n".join([f"{i + 1}. {b.get('label')}" for i, b in enumerate(bot_buttons)])
                                asyncio.create_task(send_meta_message(recipient_id=sender_info, text=meta_txt, channel=ch_l))
                            elif ch_l in ("mail", "email"):
                                from backend.services.email_service import send_email_message
                                asyncio.create_task(send_email_message(sender_info, "Nornia Asistan Yanıtı", bot_reply_text))
                            elif ch_l == "webchat":
                                return {
                                    "reply_text": bot_reply_text,
                                    "buttons": bot_buttons,
                                    "session_id": session_id,
                                }
                        return bot_reply_text
                except Exception as e_cb:
                    print(f"[Chatbot Runtime Fallback to Default Gemini]: {e_cb}")

                # Settings & Persona Configuration
                settings_data = load_settings()
                ch_settings = settings_data.get("channels", {})
                
                if matched_account and matched_account.get("persona"):
                    persona_key = matched_account.get("persona")
                else:
                    persona_key = ch_settings.get("whatsapp_persona", "samimi")
                    
                persona_prompts = {
                    "samimi": "Üslubun çok samimi, yardımsever, sıcakkanlı ve bol emojili olmalı. Müşteriye dostça yaklaşmalı, samimi bir sohbet tonu kullanmalısın.",
                    "satis": "Üslubun ikna edici, enerjik, satış ve randevu almaya odaklı olmalı. Müşteriyi ürün/hizmet detaylarını öğrenmeye, randevu takvimine kayıt yaptırmaya ve teklif almaya teşvik etmelisin.",
                    "destek": "Üslubun son derece sabırlı, sakin, teknik destek ve problem çözme odaklı olmalı. Adım adım açıklayıcı net bilgiler vermeli ve müşteri memnuniyetini ön planda tutmalısın.",
                    "kurumsal": "Üslubun son derece resmi, kurumsal, ciddi ve profesyonel olmalı. Saygılı bir dil ('Siz/Efendim') kullanmalı ve emoji kullanımını asgari düzeyde tutmalısın."
                }
                persona_instruction = persona_prompts.get(persona_key, persona_prompts["samimi"])
                
                # After-hours & Official Holiday Work Hours Check
                after_hours_instruction = ""
                if channel.lower() == "whatsapp" and ch_settings.get("whatsapp_after_hours_enabled", True):
                    try:
                        from backend.main import evaluate_system_work_hours
                        sess_tenant_id = getattr(chat_session, "tenant_id", None) or "tenant-default"
                        wh_eval = evaluate_system_work_hours(settings_data, sess_tenant_id)
                        if wh_eval.get("enabled") and wh_eval.get("is_holiday") and not wh_eval.get("is_open"):
                            hol_name = wh_eval.get("holiday_name") or "Resmi Tatil"
                            after_hours_instruction = (
                                f"\n[RESMİ TATİL & MESAİ DIŞI BİLGİLENDİRMESİ]\n"
                                f"Bugün resmi tatil / özel gün nedeniyle kapalıyız ({hol_name}). "
                                f"Müşteriye yanıt verirken bugün {hol_name} dolayısıyla mesai dışında olduğumuzu, mesajının kayda alındığını ve ilk mesai gününde temsilcilerimizin dönüş yapacağını nazikçe belirt.\n"
                            )
                        elif wh_eval.get("enabled") and not wh_eval.get("is_open"):
                            after_hours_instruction = (
                                f"\n[MESAİ DIŞI BİLGİLENDİRMESİ]\n"
                                f"Şu an mesai saatleri dışındayız ({wh_eval.get('reason')}). "
                                f"Müşteriye yanıt verirken mesai saatleri dışında olduğumuzu, mesajının kayda alındığını ve ilk mesai saatinde temsilcilerimizin de inceleyeceğini nazikçe hatırlat.\n"
                            )
                    except Exception:
                        pass

                    if not after_hours_instruction:
                        turkey_tz = datetime.timezone(datetime.timedelta(hours=3))
                        now_turkey = datetime.datetime.now(turkey_tz)
                        is_weekend = now_turkey.weekday() >= 5
                        
                        start_str = ch_settings.get("whatsapp_work_hours_start", "09:00")
                        end_str = ch_settings.get("whatsapp_work_hours_end", "18:00")
                        
                        try:
                            start_hour, start_min = map(int, start_str.split(":"))
                            end_hour, end_min = map(int, end_str.split(":"))
                            
                            current_time_minutes = now_turkey.hour * 60 + now_turkey.minute
                            start_time_minutes = start_hour * 60 + start_min
                            end_time_minutes = end_hour * 60 + end_min
                            
                            if is_weekend or current_time_minutes < start_time_minutes or current_time_minutes >= end_time_minutes:
                                after_hours_instruction = f"\n[MESAİ DIŞI BİLGİLENDİRMESİ]\nŞu an mesai saatleri dışındayız (Mesai saatlerimiz: {start_str} - {end_str}, Hafta içi). Müşteriye yanıt verirken mesai saatleri dışında olduğumuzu, mesajının kayda alındığını ve ilk mesai gününde temsilcilerimizin de inceleyeceğini nazikçe hatırlat.\n"
                        except Exception as e:
                            print(f"[Chat Service] Work hours parse error: {e}")

                # Gemini client prompt
                prompt = f"""
Sen bir ortak gelen kutusu (Omnichannel) müşteri temsilcisi yapay zeka asistanısın.
Kanallar: WhatsApp, Instagram, Telegram, Facebook ve E-posta.
Şu anki kanal: {channel.upper()}
Müşteri Adresi/Bilgisi: {sender_info}

[PERSONA VE ÜSLUP TALİMATI]
{persona_instruction}
{after_hours_instruction}
Müşterinin gönderdiği tüm geçmiş mesajları ve cevaplarımızı inceleyerek, en son mesajına uygun, nazik, net, yardımsever ve çözüm odaklı bir yanıt oluştur.
Yanıtını kesinlikle Türkçe olarak yaz.

[SOHBET GEÇMİŞİ]
{history_context}

[TALİMATLAR]
- Müşterinin son sorusuna doğrudan cevap ver.
- Temsilci devralması veya karmaşık işlemler gerekirse (örn: iade onaylama, teknik sorun) müşteriye "Sizi bir müşteri temsilcisine aktarıyorum, lütfen bekleyin." diyerek durumu belirt.
- Müşterinin son mesajında küfür, hakaret, tehdit, taciz veya bariz bir dolandırıcılık teşebbüsü (AI Abuse) tespit ederseniz, cevabınızın en başına '[ABUSE_DETECTED: <sebebi>]' ifadesini ekleyin (örn: '[ABUSE_DETECTED: Küfür ve Hakaret'] veya '[ABUSE_DETECTED: Dolandırıcılık Teşebbüsü]'). Bu kod sistem tarafından otomatik engelleme tetiklemek için kullanılacaktır.
- Sadece müşteriye gönderilecek cevap metnini geri döndür. Ekstra açıklama veya önek ekleme.
"""
                queued_media_items = []
                rag_media_library = settings_data.get("rag_media_library", [])

                try:
                    from google.genai import types
                    from backend.services.tool_executor import execute_custom_api, execute_book_appointment, execute_query_knowledge_base
                    
                    client = get_genai_client()
                    
                    # Define base tools
                    active_queues_list = settings_data.get("queues", []) or []
                    queue_desc_items = [
                        f"{q.get('name')} ({q.get('extension')})"
                        for q in active_queues_list
                        if isinstance(q, dict) and q.get("name")
                    ]
                    queues_hint = ", ".join(queue_desc_items) if queue_desc_items else "Varsayılan Çağrı Kuyruğu"

                    base_declarations = [
                        {
                            "name": "transfer_to_human",
                            "description": (
                                "Sohbeti mevcut Çağrı Kuyrukları (PBXQueue) üzerinden en uygun ve müsait canlı müşteri temsilcisine "
                                "otomatik olarak transfer eder. Yapay zeka cevaplayamadığında, karmaşık işlem gerektiğinde veya müşteri "
                                f"canlı temsilci talep ettiğinde çağrılır. Mevcut kuyruklar: {queues_hint}"
                            ),
                            "parameters": {
                                "type": "OBJECT",
                                "properties": {
                                    "target_queue": {
                                        "type": "STRING",
                                        "description": f"Aktarılacak hedef çağrı kuyruğu adı veya numarası (örn: {queues_hint}). Belirtilmezse kanalın varsayılan kuyruğu kullanılır.",
                                        "nullable": True,
                                    },
                                    "target_agent": {
                                        "type": "STRING",
                                        "description": "Müşteri özellikle belirli bir temsilcinin adını veya dahili numarasını istediyse (örn: 'Ahmet', '1001') buraya yazılır.",
                                        "nullable": True,
                                    },
                                },
                            },
                        },
                        {
                            "name": "book_appointment",
                            "description": "Kullanıcı için randevu oluşturur. Tarih (YYYY-MM-DD) ve saat (HH:MM) parametrelerini gerektirir.",
                            "parameters": {
                                "type": "OBJECT",
                                "properties": {
                                    "name": { "type": "STRING", "description": "Müşterinin adı soyadı" },
                                    "phone": { "type": "STRING", "description": "Müşterinin telefon numarası" },
                                    "date": { "type": "STRING", "description": "Randevu tarihi (YYYY-MM-DD formatında)" },
                                    "time": { "type": "STRING", "description": "Randevu saati (HH:MM formatında)" },
                                    "email": { "type": "STRING", "description": "Müşterinin e-posta adresi", "nullable": True }
                                },
                                "required": ["name", "phone", "date", "time"]
                            }
                        },
                        {
                            "name": "query_knowledge_base",
                            "description": "Sistem dökümanlarında veya şirketin bilgi bankasında arama yapar.",
                            "parameters": {
                                "type": "OBJECT",
                                "properties": {
                                    "query": { "type": "STRING", "description": "Aranacak kelime veya soru" }
                                },
                                "required": ["query"]
                            }
                        }
                    ]

                    if rag_media_library:
                        base_declarations.append({
                            "name": "send_media_file",
                            "description": "Müşteriye bilgi bankasındaki paylaşılabilir medya kütüphanesinden PDF katalog, fiyat listesi, broşür, görsel, video veya ses dosyası gönderir.",
                            "parameters": {
                                "type": "OBJECT",
                                "properties": {
                                    "media_id": { "type": "STRING", "description": "Gönderilecek medya dosyasının ID kodu (örn: media_abc123)" }
                                },
                                "required": ["media_id"]
                            }
                        })
                    
                    # Compile dynamic custom APIs
                    custom_declarations = []
                    custom_apis = settings_data.get("custom_apis", [])
                    api_instructions = ""
                    
                    if custom_apis:
                        api_instructions += "\n--- Kullanılabilir Özel CRM ve API Entegrasyonları ---\n"
                        api_instructions += "Müşterinin talebine göre aşağıdaki fonksiyonları/araçları çağırarak sorgu yapabilirsin. Gelen yanıtı müşteriye Türkçe ve doğal bir dille açıkla:\n"
                        
                        for api in custom_apis:
                            if not api.get("is_active", True):
                                continue
                            api_id = api.get("id")
                            api_name = api.get("name", "")
                            api_desc = api.get("description", "")
                            
                            api_instructions += f"- custom_api_{api_id}: {api_desc}\n"
                            
                            properties = {}
                            required_params = []
                            for param in api.get("parameters", []):
                                p_name = param.get("name")
                                p_type = param.get("type", "string").upper()
                                p_desc = param.get("description", "")
                                p_req = param.get("required", False)
                                
                                if p_name:
                                    properties[p_name] = {
                                        "type": p_type if p_type in ["STRING", "NUMBER", "INTEGER", "BOOLEAN"] else "STRING",
                                        "description": p_desc
                                    }
                                    if p_req:
                                        required_params.append(p_name)
                                        
                            custom_declarations.append({
                                "name": f"custom_api_{api_id}",
                                "description": api_desc,
                                "parameters": {
                                    "type": "OBJECT",
                                    "properties": properties,
                                    "required": required_params
                                }
                            })

                    media_instructions = ""
                    if rag_media_library:
                        media_instructions += "\n--- PAYLAŞILABİLİR AI MEDYA VE KATALOG KÜTÜPHANESİ (OTOMATİK DOSYA GÖNDERİMİ) ---\n"
                        media_instructions += "Müşterinin talebi aşağıdaki dosyalardan biriyle eşleşiyorsa (örneğin katalog, fiyat listesi, broşür, görsel, video vb. istediğinde), `send_media_file` fonksiyonunu ilgili `media_id` parametresiyle çağırarak dosyayı müşteriye gönderebilirsin:\n"
                        for m_item in rag_media_library:
                            m_id = m_item.get("id")
                            m_title = m_item.get("title", "")
                            m_type = m_item.get("media_type", "document")
                            m_fname = m_item.get("filename", "")
                            m_desc = m_item.get("description", "")
                            media_instructions += f"- media_id: \"{m_id}\" | Başlık: {m_title} (Tür: {m_type}, Dosya: {m_fname}) | Gönderim Koşulu / Açıklama: {m_desc}\n"
                    
                    # Load Kural & Senaryo Editörü rules
                    rules_instructions = ""
                    try:
                        from backend.services.prompt_manager import get_active_rules_list, build_mandatory_rules_block
                        active_chat_rules = await get_active_rules_list()
                        if active_chat_rules:
                            rules_instructions = "\n" + build_mandatory_rules_block(active_chat_rules)
                    except Exception as r_err:
                        print(f"[Chat Service Rules Warning]: {r_err}")

                    # Add instructions to prompt
                    full_prompt = prompt + rules_instructions + api_instructions + media_instructions
                    
                    tools_config = [
                        {
                            "function_declarations": base_declarations + custom_declarations
                        }
                    ]
                    
                    config = types.GenerateContentConfig(
                        system_instruction=full_prompt,
                        tools=tools_config,
                        temperature=0.2
                    )
                    
                    # Execute tool calling loop
                    user_msg = f"Kanal: {channel.upper()}, Müşteri: {sender_info}\nSon Mesaj: {text}"
                    contents = [
                        types.Content(role="user", parts=[types.Part.from_text(text=user_msg)])
                    ]
                    
                    has_function_calls = True
                    iterations = 0
                    ai_reply_text = ""
                    
                    while has_function_calls and iterations < 4:
                        iterations += 1
                        response = client.models.generate_content(
                            model="gemini-2.5-flash",
                            contents=contents,
                            config=config
                        )
                        
                        if response.function_calls:
                            contents.append(response.candidates[0].content)
                            tool_response_parts = []
                            for call in response.function_calls:
                                call_name = call.name
                                call_args = call.args
                                
                                print(f"[Chat Service] Gemini function call: {call_name} (Args: {call_args})")
                                
                                if call_name.startswith("custom_api_"):
                                    tool_result = await execute_custom_api(call_name, call_args)
                                elif call_name == "book_appointment":
                                    _appt_tid = getattr(chat_session, "tenant_id", None) or tenant_id or "tenant-default"
                                    tool_result = await execute_book_appointment(
                                        None,
                                        name=call_args.get("name"),
                                        phone=call_args.get("phone"),
                                        date=call_args.get("date"),
                                        time=call_args.get("time"),
                                        email=call_args.get("email"),
                                        tenant_id=_appt_tid,
                                        notes=f"Omnichannel ({channel}) randevusu",
                                    )
                                elif call_name == "transfer_to_human":
                                    t_queue = (call_args or {}).get("target_queue") or ""
                                    t_agent = (call_args or {}).get("target_agent") or ""
                                    acd_res = {}
                                    try:
                                        from backend.services.agent_presence import auto_assign_chat_session_from_queue
                                        acd_res = await auto_assign_chat_session_from_queue(
                                            session_id=session_id,
                                            channel=channel,
                                            sender_info=sender_info,
                                            target_queue=str(t_queue),
                                            target_agent=str(t_agent),
                                            matched_account=matched_account,
                                        )
                                    except Exception as e_tr:
                                        print(f"[Chat Service transfer_to_human ACD Error]: {e_tr}")
                                        async with AsyncSessionLocal() as session_write:
                                            sess_obj = await session_write.get(ChatSession, session_id)
                                            if sess_obj:
                                                sess_obj.assigned_agent = "human"
                                                await session_write.commit()
                                    if acd_res.get("status") == "assigned" and acd_res.get("assigned_user"):
                                        tool_result = {
                                            "status": "success",
                                            "assigned_user": acd_res.get("assigned_user"),
                                            "queue_name": acd_res.get("queue_name"),
                                            "message": (
                                                f"Sohbet '{acd_res.get('queue_name')}' kuyruğundan müsait temsilci "
                                                f"'{acd_res.get('assigned_user')}' üzerine başarıyla atandı. "
                                                f"Müşteriye ilgili temsilciye aktarıldığını nazikçe bildir."
                                            ),
                                        }
                                    else:
                                        tool_result = {
                                            "status": "queued",
                                            "queue_name": acd_res.get("queue_name") or "Müşteri Hizmetleri",
                                            "message": (
                                                f"Sohbet '{acd_res.get('queue_name') or 'Müşteri Hizmetleri'}' kuyruğunda sıraya alındı "
                                                f"(şu an tüm temsilciler görüşmede). İlk müsait temsilciye otomatik düşecek. "
                                                f"Müşteriye sıraya alındığını ve ilk müsait temsilcinin dönüş yapacağını nazikçe bildir."
                                            ),
                                        }
                                elif call_name == "query_knowledge_base":
                                    tool_result = await execute_query_knowledge_base(call_args.get("query"))
                                elif call_name == "send_media_file":
                                    req_media_id = call_args.get("media_id", "")
                                    found_media = next((m for m in rag_media_library if m.get("id") == req_media_id), None)
                                    if found_media:
                                        if not any(qm.get("id") == found_media.get("id") for qm in queued_media_items):
                                            queued_media_items.append(found_media)
                                        tool_result = {
                                            "status": "success",
                                            "message": f"'{found_media.get('title')}' ({found_media.get('filename')}) dosyası müşteriye gönderilmek üzere eklendi. Lütfen müşteriye dosyayı paylaştığını belirten kısa ve nazik bir açıklama mesajı yaz."
                                        }
                                    else:
                                        tool_result = {"status": "error", "message": f"Medya dosyası bulunamadı: {req_media_id}"}
                                else:
                                    tool_result = {"status": "error", "message": f"Tanımsız fonksiyon: {call_name}"}
                                    
                                tool_response_parts.append(
                                    types.Part.from_function_response(
                                        name=call_name,
                                        response={"result": tool_result}
                                    )
                                )
                            
                            contents.append(types.Content(role="user", parts=tool_response_parts))
                        else:
                            has_function_calls = False
                            ai_reply_text = (response.text or "").strip()

                    if not ai_reply_text and queued_media_items:
                        ai_reply_text = f"İstemiş olduğunuz {queued_media_items[0].get('title', 'dosyayı')} ekte bilgilerinize sunarım."
                    
                    # Check for AI Abuse detection trigger code
                    if "[ABUSE_DETECTED:" in ai_reply_text:
                        match = re.search(r"\[ABUSE_DETECTED:\s*([^\]]+)\]", ai_reply_text)
                        reason_val = match.group(1) if match else "Yapay Zeka Suistimal Tespiti"
                        
                        await auto_blacklist_sender(channel, sender_info, reason_val)
                        
                        # Update session status to closed
                        chat_session.status = "closed"
                        await session.commit()
                        
                        ai_reply_text = "Görüşmeniz suistimal tespiti nedeniyle sistem tarafından otomatik olarak sonlandırılmıştır."
                        queued_media_items = []
                except Exception as e:
                    print(f"[Chat Service] Gemini error: {e}")
                    ai_reply_text = "Şu anda mesajınızı işlerken geçici bir hata oluştu. Lütfen biraz sonra tekrar deneyin veya temsilcimizin bağlanmasını bekleyin."

                # Build stored text including [MEDIA:...] tags if AI sent any files
                stored_reply_text = ai_reply_text
                for m_item in queued_media_items:
                    m_tag = f"[MEDIA:{m_item.get('media_type', 'document')}|{m_item.get('url', '')}|{m_item.get('filename', 'dosya')}]"
                    if m_tag not in stored_reply_text:
                        stored_reply_text = f"{m_tag}\n{stored_reply_text}" if stored_reply_text else m_tag

                # Save the AI reply
                db_reply = ChatMessage(
                    session_id=session_id,
                    direction="outbound",
                    sender="ai",
                    text=stored_reply_text
                )
                session.add(db_reply)
                
                # Update session last message time
                chat_session.last_message_time = datetime.datetime.utcnow()
                await session.commit()
                await session.refresh(db_reply)

                # Broadcast AI response to WebSocket
                reply_payload = {
                    "id": db_reply.id,
                    "session_id": session_id,
                    "direction": db_reply.direction,
                    "sender": db_reply.sender,
                    "text": db_reply.text,
                    "timestamp": db_reply.timestamp.isoformat()
                }
                
                await ws_manager.broadcast_omnichannel_event({
                    "type": "message",
                    "message": reply_payload
                })

                await ws_manager.broadcast_omnichannel_event({
                    "type": "session_update",
                    "session": {
                        "id": session_id,
                        "channel": channel,
                        "sender_info": sender_info,
                        "sender_name": sender_name,
                        "recipient_info": chat_session.recipient_info,
                        "status": chat_session.status,
                        "assigned_agent": assigned_agent,
                        "assigned_user": chat_session.assigned_user,
                        "last_message_time": chat_session.last_message_time.isoformat(),
                        "last_message_text": stored_reply_text
                    }
                })
                
                # Dispatch to external channel if applicable
                ch_lower = channel.lower()
                if ch_lower == "whatsapp":
                    import asyncio
                    from backend.services.whatsapp_service import send_whatsapp_message, send_whatsapp_buttons, send_whatsapp_media
                    
                    outbound_phone_id = (matched_account.get("phone_number_id") if matched_account else None) or recipient_phone_id
                    outbound_token = (matched_account.get("access_token") if matched_account else None)
                    
                    welcome_menu_enabled = True
                    if matched_account and "welcome_menu_enabled" in matched_account:
                        welcome_menu_enabled = matched_account.get("welcome_menu_enabled")
                    else:
                        welcome_menu_enabled = ch_settings.get("whatsapp_welcome_menu_enabled", True)

                    if queued_media_items:
                        for idx, m_item in enumerate(queued_media_items):
                            caption_to_send = ai_reply_text if idx == 0 else m_item.get("title", "")
                            asyncio.create_task(
                                send_whatsapp_media(
                                    sender_info,
                                    m_item.get("media_type", "document"),
                                    m_item.get("url", ""),
                                    caption=caption_to_send,
                                    filename=m_item.get("filename", "dosya"),
                                    phone_number_id=outbound_phone_id,
                                    token=outbound_token
                                )
                            )
                    elif is_new and welcome_menu_enabled:
                        buttons = [
                            {"id": "btn_info", "title": "Fiyat ve Bilgi"},
                            {"id": "btn_appoint", "title": "Randevu Al"},
                            {"id": "btn_human", "title": "Canlı Temsilci"}
                        ]
                        asyncio.create_task(send_whatsapp_buttons(sender_info, ai_reply_text, buttons, phone_number_id=outbound_phone_id, token=outbound_token))
                    else:
                        asyncio.create_task(send_whatsapp_message(sender_info, ai_reply_text, phone_number_id=outbound_phone_id, token=outbound_token))
                elif ch_lower == "telegram":
                    import asyncio
                    from backend.services.telegram_service import send_telegram_message, send_telegram_media
                    if queued_media_items:
                        for idx, m_item in enumerate(queued_media_items):
                            caption_to_send = ai_reply_text if idx == 0 else m_item.get("title", "")
                            asyncio.create_task(
                                send_telegram_media(
                                    sender_info,
                                    m_item.get("media_type", "document"),
                                    m_item.get("url", ""),
                                    caption=caption_to_send,
                                    filename=m_item.get("filename", "dosya")
                                )
                            )
                    else:
                        asyncio.create_task(send_telegram_message(sender_info, ai_reply_text))
                elif ch_lower in ["instagram", "facebook"]:
                    import asyncio
                    from backend.services.meta_service import send_meta_message
                    asyncio.create_task(send_meta_message(sender_info, ai_reply_text, channel=ch_lower))
                elif ch_lower in ["email", "mail"]:
                    import asyncio
                    from backend.services.email_service import send_email_message, extract_email_reply_subject
                    reply_subject = extract_email_reply_subject([text], default_subject="Nornia Yanıtı")
                    if queued_media_items:
                        first_m = queued_media_items[0]
                        asyncio.create_task(
                            send_email_message(
                                sender_info,
                                reply_subject,
                                ai_reply_text,
                                media_url=first_m.get("url", ""),
                                filename=first_m.get("filename", "dosya")
                            )
                        )
                    else:
                        asyncio.create_task(send_email_message(sender_info, reply_subject, ai_reply_text))

                return stored_reply_text

    except Exception as exc:
        import traceback
        err_msg = f"[Chat Service Critical Error]: {exc}\n{traceback.format_exc()}"
        print(err_msg)
        try:
            from backend.main import add_system_log
            from backend.services.audit_logger import log_event
            add_system_log("CHAT_SERVICE", "ERROR", f"Mesaj İşleme Hatası ({sender_info}): {exc}")
            await log_event(user_id=str(sender_info), action="PROCESS_ERROR", module="WhatsApp", details={"error": str(exc), "trace": traceback.format_exc()[:300]})
        except Exception:
            pass
        return f"Hata: {exc}"

    return None
