import asyncio
import datetime
import re
from typing import Any, Dict, Optional

from sqlalchemy import select

from backend.database.config import AsyncSessionLocal
from backend.database.models import QueueSurveyResponse

# Pending post-voice-call WhatsApp surveys keyed by normalized last-10-digits phone
_PENDING_VOICE_WA_SURVEYS: Dict[str, Dict[str, Any]] = {}
_SURVEY_TTL_SEC = 3600  # 60 minutes


def _norm_last10(phone: str) -> str:
    d = re.sub(r"\D", "", str(phone or ""))
    return d[-10:] if len(d) >= 10 else d


def _is_likely_mobile_number(phone: str) -> bool:
    d = re.sub(r"\D", "", str(phone or ""))
    if len(d) < 10:
        return False
    last10 = d[-10:]
    # Turkish GSM starts with 5; allow international >=11 digits not starting with 902/903/904/908
    if last10.startswith("5"):
        return True
    if len(d) >= 11 and not d.startswith(("902", "903", "904", "908", "02", "03", "04", "08")):
        return True
    return False


def _cleanup_expired_pending() -> None:
    now_ts = datetime.datetime.utcnow().timestamp()
    for k, v in list(_PENDING_VOICE_WA_SURVEYS.items()):
        if now_ts - float(v.get("created_ts") or 0) > _SURVEY_TTL_SEC:
            _PENDING_VOICE_WA_SURVEYS.pop(k, None)


async def schedule_post_call_whatsapp_survey(
    call_id: str,
    queue_cfg: dict,
    caller_number: str,
    agent_ext: str = "",
    agent_name: str = "",
    tenant_id: str = "tenant-default",
    opt_in_decision: Optional[str] = None,
) -> None:
    """
    Dispatches an automated post-voice-call satisfaction/NPS survey via WhatsApp
    when a queue has `survey_enabled=True` and `survey_channel` in ('whatsapp', 'both').
    In 'both' (hybrid) mode, waits briefly to verify the caller did not already complete DTMF.
    """
    try:
        if not queue_cfg or not bool(queue_cfg.get("survey_enabled")):
            return
        survey_channel = str(queue_cfg.get("survey_channel") or "dtmf").strip().lower()
        if survey_channel not in ("whatsapp", "both"):
            return
        if opt_in_decision == "skip":
            return
        if bool(queue_cfg.get("survey_optin_enabled")) and opt_in_decision != "join":
            if not bool(queue_cfg.get("survey_optin_default_join", False)):
                return

        caller_clean = str(caller_number or "").strip()
        if not _is_likely_mobile_number(caller_clean):
            return
        phone_key = _norm_last10(caller_clean)
        if not phone_key:
            return

        # Wait so caller hangs up cleanly (and in hybrid 'both' mode, give DTMF survey time to finish)
        wait_sec = 22.0 if survey_channel == "both" else 6.0
        await asyncio.sleep(wait_sec)

        # Check if a completed survey already exists for this call_id (e.g. via DTMF)
        async with AsyncSessionLocal() as session:
            stmt_chk = select(QueueSurveyResponse).where(
                QueueSurveyResponse.call_id == str(call_id),
                QueueSurveyResponse.status == "completed",
            )
            res_chk = await session.execute(stmt_chk)
            if res_chk.scalars().first() is not None:
                return

        scale = str(queue_cfg.get("survey_scale") or "1-5").strip()
        q_name = str(queue_cfg.get("name") or f"Kuyruk {queue_cfg.get('extension') or ''}").strip()
        q_ext = str(queue_cfg.get("extension") or "").strip()
        custom_msg = str(queue_cfg.get("survey_whatsapp_message") or "").strip()
        thank_you_text = str(
            queue_cfg.get("survey_thank_you_text")
            or "Değerlendirmeniz için teşekkür eder, iyi günler dileriz."
        ).strip()

        if scale in ("0-10", "1-10"):
            min_s = 0 if scale == "0-10" else 1
            max_s = 10
            body_text = custom_msg or (
                f"Merhaba, *{q_name}* görüşmemizi değerlendirmek ister misiniz?\n\n"
                f"Hizmetimizi yakınlarınıza tavsiye etme olasılığınızı *{min_s} ile {max_s}* arasında bir rakam yazarak paylaşabilirsiniz "
                f"({min_s}: Hiç tavsiye etmem, {max_s}: Kesinlikle tavsiye ederim)."
            )
        elif scale == "1-2":
            min_s, max_s = 1, 2
            body_text = custom_msg or (
                f"Merhaba, *{q_name}* görüşmemizden memnun kaldınız mı?\n\n"
                f"Lütfen *1* (Hayır) veya *2* (Evet) yazarak yanıtlayınız."
            )
        else:
            min_s, max_s = 1, 5
            body_text = custom_msg or (
                f"Merhaba, *{q_name}* görüşmemizi değerlendirmek ister misiniz?\n\n"
                f"Memnuniyet puanınızı *1 ile 5* arasında bir rakam yazarak paylaşabilirsiniz "
                f"(1: Çok Kötü • 5: Çok İyi)."
            )

        from backend.services.whatsapp_service import send_whatsapp_message, send_whatsapp_buttons

        def _wa_sent_ok(resp: Any) -> bool:
            if isinstance(resp, dict):
                return str(resp.get("status") or "").lower() in ("sent", "success", "ok")
            return bool(resp)

        sent_ok = False
        # For 1-2 or 1-5 scale we can send interactive quick-reply buttons (Meta supports up to 3 buttons cleanly)
        if scale == "1-2":
            res_btn = await send_whatsapp_buttons(
                caller_clean,
                body_text,
                [
                    {"id": "VOICE_SURVEY_2", "title": "Evet, Memnunum (2)"},
                    {"id": "VOICE_SURVEY_1", "title": "Hayır (1)"},
                ],
            )
            sent_ok = _wa_sent_ok(res_btn)
        elif scale == "1-5":
            res_btn = await send_whatsapp_buttons(
                caller_clean,
                body_text,
                [
                    {"id": "VOICE_SURVEY_5", "title": "5 - Çok İyi"},
                    {"id": "VOICE_SURVEY_3", "title": "3 - Orta"},
                    {"id": "VOICE_SURVEY_1", "title": "1 - Kötü"},
                ],
            )
            sent_ok = _wa_sent_ok(res_btn)

        if not sent_ok:
            sent_ok = _wa_sent_ok(await send_whatsapp_message(caller_clean, body_text))

        if sent_ok:
            _cleanup_expired_pending()
            _PENDING_VOICE_WA_SURVEYS[phone_key] = {
                "call_id": str(call_id),
                "tenant_id": str(tenant_id or "tenant-default"),
                "queue_extension": q_ext,
                "queue_name": q_name,
                "agent_extension": str(agent_ext or ""),
                "agent_name": str(agent_name or "Temsilci"),
                "caller_number": caller_clean,
                "survey_scale": scale,
                "min_score": min_s,
                "max_score": max_s,
                "low_threshold": int(queue_cfg.get("survey_low_score_threshold") or (6 if max_s == 10 else 2)),
                "thank_you_text": thank_you_text,
                "created_ts": datetime.datetime.utcnow().timestamp(),
            }
            print(f"[VoiceWhatsAppSurvey] Dispatched {scale} survey to {caller_clean} for call {call_id} (Queue {q_ext})")
    except Exception as exc:
        print(f"[VoiceWhatsAppSurvey Schedule Warning]: {exc}")


async def try_handle_voice_whatsapp_survey_reply(
    channel: str,
    sender_info: str,
    text: str,
) -> bool:
    """
    Intercepts inbound WhatsApp replies matching an active post-voice-call survey.
    Saves a QueueSurveyResponse row with channel='whatsapp' and replies with thank-you text.
    """
    if str(channel or "").strip().lower() != "whatsapp":
        return False

    _cleanup_expired_pending()
    phone_key = _norm_last10(sender_info)
    pending = _PENDING_VOICE_WA_SURVEYS.get(phone_key)
    if not pending:
        return False

    raw_txt = str(text or "").strip()
    if not raw_txt:
        return False

    min_s = int(pending.get("min_score", 1))
    max_s = int(pending.get("max_score", 5))

    parsed_score: Optional[int] = None
    m_btn = re.match(r"^VOICE_SURVEY_(\d{1,2})$", raw_txt.upper())
    if m_btn:
        parsed_score = int(m_btn.group(1))
    else:
        # Match standalone number or leading digit like "5 - Çok İyi", "10", "0"
        m_num = re.match(r"^\s*(\d{1,2})(?:\s*[-/.,!⭐★]|\s|$)", raw_txt)
        if m_num:
            cand = int(m_num.group(1))
            if min_s <= cand <= max_s:
                parsed_score = cand

    if parsed_score is None or not (min_s <= parsed_score <= max_s):
        return False

    _PENDING_VOICE_WA_SURVEYS.pop(phone_key, None)

    try:
        async with AsyncSessionLocal() as session:
            row = QueueSurveyResponse(
                tenant_id=pending.get("tenant_id") or "tenant-default",
                call_id=pending.get("call_id"),
                queue_extension=pending.get("queue_extension"),
                queue_name=pending.get("queue_name"),
                agent_extension=pending.get("agent_extension"),
                agent_name=pending.get("agent_name"),
                caller_number=pending.get("caller_number") or sender_info,
                score=parsed_score,
                max_score=max_s,
                channel="whatsapp",
                survey_scale=pending.get("survey_scale") or "1-5",
                status="completed",
                question_answers=[
                    {
                        "question": "Genel Memnuniyet / NPS (WhatsApp)",
                        "score": parsed_score,
                        "max_score": max_s,
                    }
                ],
                timestamp=datetime.datetime.utcnow(),
            )
            session.add(row)
            await session.commit()
    except Exception as db_err:
        print(f"[VoiceWhatsAppSurvey DB Save Warning]: {db_err}")

    try:
        from backend.services.whatsapp_service import send_whatsapp_message
        ty_msg = str(pending.get("thank_you_text") or "Değerlendirmeniz için teşekkür eder, iyi günler dileriz.")
        await send_whatsapp_message(sender_info, f"✅ Puanınız ({parsed_score}/{max_s}) kaydedildi. {ty_msg}")
    except Exception as wa_err:
        print(f"[VoiceWhatsAppSurvey ThankYou Warning]: {wa_err}")

    return True
