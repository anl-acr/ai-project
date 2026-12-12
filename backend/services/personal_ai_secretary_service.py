"""
Personal AI Secretary (Kişisel AI Sekreter — Not Al & İlet) Service.

When a subscriber forwards unanswered / busy / always calls to `ai_assistant`:
1. Asterisk invokes GET /api/calls/register_personal_ai_secretary and hands the call to AudioSocket.
2. AudioSocket builds a subscriber-aware virtual AI agent (name, department, active profile, custom greeting)
   and collects the caller's name, message/note, urgency, and callback preference within a strict max duration cap.
3. On call completion, this service summarizes the note, persists it to Call + personal_ai_notes store
   (for Notification Center & personal history), and delivers it via Email and/or WhatsApp (with automatic
   Email fallback if WhatsApp Meta 24h window rejects free-form delivery).
"""

from __future__ import annotations

import datetime
import html as _html
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple

DEFAULT_AI_SECRETARY_CONFIG: Dict[str, Any] = {
    "notify_email": True,
    "notify_whatsapp": False,
    "notify_panel": True,
    "email_address": "",
    "whatsapp_number": "",
    "custom_greeting": "",
    "include_internal": True,
    "include_external": True,
    "max_duration_sec": 60,
}

# In-memory registry of active Personal AI Secretary sessions keyed by call_id
_PENDING_PERSONAL_AI_SESSIONS: Dict[str, Dict[str, Any]] = {}


def normalize_ai_secretary_config(raw: Any) -> Dict[str, Any]:
    cfg = raw
    if isinstance(cfg, str):
        try:
            cfg = json.loads(cfg)
        except Exception:
            cfg = {}
    if not isinstance(cfg, dict):
        cfg = {}
    try:
        max_dur = int(cfg.get("max_duration_sec") or 60)
    except Exception:
        max_dur = 60
    max_dur = max(20, min(180, max_dur))
    return {
        "notify_email": bool(cfg.get("notify_email", True)),
        "notify_whatsapp": bool(cfg.get("notify_whatsapp", False)),
        "notify_panel": bool(cfg.get("notify_panel", True)),
        "email_address": str(cfg.get("email_address") or "").strip(),
        "whatsapp_number": str(cfg.get("whatsapp_number") or "").strip(),
        "custom_greeting": str(cfg.get("custom_greeting") or "").strip()[:300],
        "include_internal": bool(cfg.get("include_internal", True)),
        "include_external": bool(cfg.get("include_external", True)),
        "max_duration_sec": max_dur,
    }


def _prune_stale_sessions(ttl_sec: int = 900) -> None:
    now_ts = datetime.datetime.utcnow().timestamp()
    stale = [
        k for k, v in _PENDING_PERSONAL_AI_SESSIONS.items()
        if now_ts - float(v.get("created_ts") or 0) > ttl_sec
    ]
    for k in stale:
        _PENDING_PERSONAL_AI_SESSIONS.pop(k, None)


def register_personal_ai_session(call_id: str, session_ctx: Dict[str, Any]) -> None:
    _prune_stale_sessions()
    cid = str(call_id or "").strip()
    if not cid:
        return
    payload = dict(session_ctx or {})
    payload["call_id"] = cid
    payload["created_ts"] = datetime.datetime.utcnow().timestamp()
    _PENDING_PERSONAL_AI_SESSIONS[cid] = payload


def get_personal_ai_session(call_id: str) -> Optional[Dict[str, Any]]:
    _prune_stale_sessions()
    cid = str(call_id or "").strip()
    if not cid:
        return None
    return _PENDING_PERSONAL_AI_SESSIONS.get(cid)


def pop_personal_ai_session(call_id: str) -> Optional[Dict[str, Any]]:
    _prune_stale_sessions()
    cid = str(call_id or "").strip()
    if not cid:
        return None
    return _PENDING_PERSONAL_AI_SESSIONS.pop(cid, None)


def should_trigger_ai_secretary_for_caller(ai_sec_cfg: Dict[str, Any], caller_num: str) -> bool:
    cfg = normalize_ai_secretary_config(ai_sec_cfg)
    c_digits = re.sub(r"\D", "", str(caller_num or ""))
    is_internal = bool(c_digits) and len(c_digits) <= 6
    if is_internal and not cfg["include_internal"]:
        return False
    if (not is_internal) and not cfg["include_external"]:
        return False
    return True


def _profile_status_sentence(full_name: str, active_profile: str, reason: str) -> str:
    prof = str(active_profile or "available").strip().lower()
    rsn = str(reason or "").strip().upper()
    if prof == "meeting":
        return f"{full_name} şu anda toplantıda olduğu için çağrınıza yanıt veremiyor."
    if prof == "away":
        return f"{full_name} şu anda ofis dışında olduğu için çağrınıza yanıt veremiyor."
    if rsn == "BUSY":
        return f"{full_name} şu anda başka bir görüşmede olduğu için çağrınıza yanıt veremiyor."
    return f"{full_name} şu anda çağrınıza yanıt veremiyor."


def build_personal_ai_agent_and_prompt(session_ctx: Dict[str, Any]) -> Tuple[Dict[str, Any], str]:
    """
    Constructs a virtual AI Agent configuration and focused Turkish prompt tailored to the target subscriber.
    """
    ext = str(session_ctx.get("extension") or "").strip()
    full_name = str(session_ctx.get("full_name") or f"Dahili {ext}").strip()
    department = str(session_ctx.get("department") or "").strip()
    active_profile = str(session_ctx.get("active_profile") or "available").strip()
    reason = str(session_ctx.get("reason") or "NOANSWER").strip()
    caller_name = str(session_ctx.get("caller_name") or "").strip()
    caller_num = str(session_ctx.get("caller_number") or "").strip()
    tenant_id = str(session_ctx.get("tenant_id") or "tenant-default").strip() or "tenant-default"
    cfg = normalize_ai_secretary_config(session_ctx.get("ai_secretary"))

    status_sentence = _profile_status_sentence(full_name, active_profile, reason)
    custom_greeting = cfg.get("custom_greeting") or ""

    if custom_greeting:
        opening_greeting = (
            f"Merhaba, {full_name} şu anda çağrınıza yanıt veremiyor. "
            f"{custom_greeting} İletmek istediğiniz bir not varsa alabilirim, kendisine hemen ileteceğim."
        )
    else:
        opening_greeting = (
            f"Merhaba, {status_sentence} "
            f"İletmek istediğiniz bir not varsa alabilirim, kendisine hemen ileteceğim."
        )

    dept_line = f" (Departman: {department})" if department else ""
    caller_hint = (
        f"Arayan numara rehberde '{caller_name}' ({caller_num}) olarak kayıtlı; adını tekrar sormana gerek yok, hitap edebilirsin."
        if caller_name
        else f"Arayan numara: {caller_num or 'Bilinmiyor'}. Arayan kişi adını söylemediyse kibarca adını soyadını sor."
    )

    system_prompt = (
        f"Sen {full_name}{dept_line} adına gelen çağrıları karşılayan nazik, profesyonel ve kısa konuşan Kişisel Yapay Zeka Asistanısın.\n"
        f"DURUM: {status_sentence}\n"
        + (f"ÖZEL BİLGİ NOTU: {custom_greeting}\n" if custom_greeting else "")
        + f"ARAYAN BİLGİSİ: {caller_hint}\n\n"
        "GÖREV VE KURALLAR (KESİNLİKLE UY):\n"
        f"1. İlk cümlende mutlaka şu karşılama ile başla: \"{opening_greeting}\"\n"
        "2. Müşteriyi konuştur ve şu 3 bilgiyi mümkün olan en kısa ve doğal sohbetle (en fazla 2-3 kısa turda) topla:\n"
        "   - Arayanın adı/soyadı (rehberde yoksa ve henüz söylemediyse)\n"
        "   - İletmek istediği not / konu özeti\n"
        "   - Acil olup olmadığı veya özel bir geri dönüş saati isteyip istemediği (zaten anlattıysa gereksiz tekrar sorma)\n"
        "3. Arayan kişi not bırakmak istemediğini söylerse ('gerek yok', 'sonra ararım', 'kapat') hemen kibarca veda edip '[ACTION: HANGUP]' yaz.\n"
        "4. Notu aldığında 1 kısa cümleyle teyit et (örn: 'Notunuzu aldım, hemen iletiyorum. İyi günler dilerim.') ve cümlenin sonuna '[ACTION: HANGUP]' ekle.\n"
        "5. KESİNLİKLE başka bir dahiliye veya kişiye transfer yapma ('[ACTION: TRANSFER]' etiketini ASLA kullanma).\n"
        "6. KESİNLİKLE uzun sohbetlere girme, şirket ürünleri hakkında tahmin yürütme; tek görevin notu doğru ve eksiksiz alıp iletmektir.\n"
        "7. Kişinin ismini söylerken cinsiyet tahmini yapma, doğrudan adını veya 'kendisine' ifadesini kullan.\n"
    )

    virtual_agent = {
        "id": f"personal-ai-secretary-{ext}",
        "name": f"AI Sekreter ({full_name})",
        "tenant_id": tenant_id,
        "llm_provider": "google",
        "tts_provider": "google",
        "model": "models/gemini-2.5-flash-native-audio-latest",
        "voice": "Aoede",
        "temperature": 0.45,
        "max_tokens": 2048,
        "greeting_prompt": opening_greeting,
        "system_instruction": system_prompt,
        "use_rag_kb": False,
        "barge_in_enabled": True,
        "barge_in_threshold": 250,
        "bg_noise_enabled": False,
        "auto_emotion_transfer": False,
        "silence_reminder_enabled": True,
        "silence_timeout_sec": 7,
        "max_silence_retries": 1,
        "max_call_duration_sec": cfg["max_duration_sec"],
        "block_transfer_after_hours": False,
        "is_personal_ai_secretary": True,
        "personal_ai_max_duration_sec": cfg["max_duration_sec"],
        "scenario_flow": {},
    }
    return virtual_agent, system_prompt


def _extract_note_heuristic(
    user_text: str,
    ai_text: str,
    caller_name: str = "",
    caller_number: str = "",
) -> Dict[str, Any]:
    u_clean = " ".join(str(user_text or "").split()).strip()
    low_u = u_clean.lower()

    urgency = "normal"
    if any(k in low_u for k in ("acil", "hemen", "kritik", "çok önemli", "cok onemli", "arıza", "ariza", "iptal", "mağdur", "magdur", "kaza")):
        urgency = "acil"

    callback_pref = "En kısa sürede"
    m_time = re.search(r"(\d{1,2}[:.]\d{2}|öğleden sonra|ogleden sonra|yarın|yarin|akşam|aksam|sabah)", low_u)
    if m_time:
        callback_pref = m_time.group(0)

    detected_name = caller_name
    if not detected_name:
        m_nm = re.search(r"(?:ben|adım|adim|ismim)\s+([A-ZÇĞİÖŞÜa-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜa-zçğıöşü]+)?)", u_clean, re.IGNORECASE)
        if m_nm:
            cand = m_nm.group(1).strip()
            if cand.lower() not in ("not", "bir", "acil", "mesaj", "bırakmak", "birakmak", "arıyorum", "ariyorum"):
                detected_name = cand

    has_note = len(u_clean) >= 6 and not all(
        w in ("alo", "evet", "hayır", "hayir", "tamam", "gerek", "yok", "sağol", "sagol", "teşekkürler", "tesekkurler", "iyi", "günler", "gunler")
        for w in re.findall(r"[a-zçğıöşü]+", low_u)
    )

    if not u_clean:
        summary = "Arayan kişi sesli not bırakmadan çağrıyı sonlandırdı."
    elif not has_note:
        summary = f"Arayan not bırakmak istemedi (\"{u_clean[:160]}\")."
    else:
        summary = u_clean[:360]

    return {
        "caller_name": detected_name or caller_number or "Bilinmeyen Arayan",
        "caller_number": caller_number or "",
        "summary": summary,
        "urgency": urgency,
        "callback_preference": callback_pref,
        "has_note": has_note,
        "raw_customer_text": u_clean[:1200],
        "raw_ai_text": " ".join(str(ai_text or "").split()).strip()[:1200],
    }


async def extract_structured_personal_note(
    user_text: str,
    ai_text: str,
    caller_name: str = "",
    caller_number: str = "",
) -> Dict[str, Any]:
    """Extracts a clean structured note via Gemini API with deterministic heuristic fallback."""
    fallback = _extract_note_heuristic(user_text, ai_text, caller_name, caller_number)
    if not fallback["has_note"] or len(fallback["raw_customer_text"]) < 10:
        return fallback

    try:
        from backend.main import settings_db
        api_key = (
            os.environ.get("GEMINI_API_KEY")
            or (settings_db.get("ai_providers", {}) or {}).get("gemini_api_key")
            or settings_db.get("gemini_api_key")
            or ""
        )
        if not api_key:
            return fallback

        import httpx
        prompt = (
            "Aşağıdaki telefon görüşmesi transkriptinden arayan kişinin bıraktığı notu JSON olarak çıkar.\n"
            "SADECE geçerli JSON döndür:\n"
            '{"caller_name": "...", "summary": "1-2 kısa ve net Türkçe cümleyle arayanın ilettiği not", "urgency": "acil veya normal", "callback_preference": "geri dönüş saati/isteği veya En kısa sürede"}\n\n'
            f"Arayan Numara: {caller_number}\n"
            f"Rehber Adı: {caller_name or '-'}\n"
            f"Arayan Konuşmaları: {fallback['raw_customer_text']}\n"
            f"AI Sekreter Konuşmaları: {fallback['raw_ai_text']}\n"
        )
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                txt = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                parsed = json.loads(txt)
                if isinstance(parsed, dict) and str(parsed.get("summary") or "").strip():
                    urg = str(parsed.get("urgency") or fallback["urgency"]).strip().lower()
                    return {
                        **fallback,
                        "caller_name": str(parsed.get("caller_name") or fallback["caller_name"]).strip(),
                        "summary": str(parsed.get("summary") or fallback["summary"]).strip()[:500],
                        "urgency": "acil" if "acil" in urg else "normal",
                        "callback_preference": str(parsed.get("callback_preference") or fallback["callback_preference"]).strip()[:140],
                    }
    except Exception as e_ext:
        print(f"[Personal AI Secretary Summary Fallback]: {e_ext}")

    return fallback


async def finalize_and_deliver_personal_ai_note(
    call_id: str,
    session_ctx: Dict[str, Any],
    user_text: str,
    ai_text: str,
) -> Dict[str, Any]:
    """
    Summarizes the caller's message, updates PostgreSQL Call & Notification Center store,
    and dispatches notifications to the subscriber via Email and/or WhatsApp.
    """
    ext = str(session_ctx.get("extension") or "").strip()
    full_name = str(session_ctx.get("full_name") or f"Dahili {ext}").strip()
    tenant_id = str(session_ctx.get("tenant_id") or "tenant-default").strip() or "tenant-default"
    caller_num = str(session_ctx.get("caller_number") or "").strip()
    caller_name = str(session_ctx.get("caller_name") or "").strip()
    cfg = normalize_ai_secretary_config(session_ctx.get("ai_secretary"))

    note = await extract_structured_personal_note(
        user_text=user_text,
        ai_text=ai_text,
        caller_name=caller_name,
        caller_number=caller_num,
    )
    now_utc = datetime.datetime.utcnow()
    now_tr_str = (now_utc + datetime.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M")

    note_record = {
        "id": f"ai-note-{call_id}",
        "call_id": call_id,
        "tenant_id": tenant_id,
        "target_extension": ext,
        "target_name": full_name,
        "caller_number": caller_num,
        "caller_name": note["caller_name"],
        "summary": note["summary"],
        "urgency": note["urgency"],
        "callback_preference": note["callback_preference"],
        "has_note": note["has_note"],
        "raw_customer_text": note["raw_customer_text"],
        "created_at": now_utc.isoformat(),
        "created_at_tr": now_tr_str,
        "delivered_via": [],
    }

    # 1. Persist onto PostgreSQL Call row & personal_ai_notes notification store
    try:
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Call, SystemSetting
        from sqlalchemy.orm.attributes import flag_modified

        async with AsyncSessionLocal() as db:
            db_call = await db.get(Call, call_id)
            if db_call:
                db_call.callee_number = ext or db_call.callee_number
                db_call.agent_name = f"AI Sekreter ({full_name})"
                db_call.hangup_source = f"personal_ai_note:{ext}"
                db_call.summary = f"[AI Sekreter Notu] {note['summary']}"
                td = dict(db_call.transfer_details) if isinstance(db_call.transfer_details, dict) else {}
                td["personal_ai_note"] = note_record
                db_call.transfer_details = td
                try:
                    flag_modified(db_call, "transfer_details")
                except Exception:
                    pass

            if cfg["notify_panel"]:
                t_key = "default" if tenant_id in ("tenant-default", "default", "") else tenant_id
                store_key = f"personal_ai_notes::{t_key}"
                row_s = await db.get(SystemSetting, store_key)
                existing_notes: List[Dict[str, Any]] = []
                if row_s and row_s.value:
                    try:
                        parsed_n = json.loads(row_s.value)
                        if isinstance(parsed_n, list):
                            existing_notes = parsed_n
                    except Exception:
                        existing_notes = []
                existing_notes = [n for n in existing_notes if n.get("call_id") != call_id]
                existing_notes.insert(0, note_record)
                existing_notes = existing_notes[:300]
                if row_s:
                    row_s.value = json.dumps(existing_notes, ensure_ascii=False)
                else:
                    db.add(SystemSetting(key=store_key, value=json.dumps(existing_notes, ensure_ascii=False)))
                note_record["delivered_via"].append("panel")

            await db.commit()
    except Exception as db_err:
        print(f"[Personal AI Secretary DB Save Warning]: {db_err}")

    # 2. Deliver via WhatsApp (if enabled)
    wa_sent = False
    wa_target = cfg["whatsapp_number"] or str(session_ctx.get("gsm_number") or "").strip()
    if cfg["notify_whatsapp"] and wa_target:
        try:
            from backend.services.whatsapp_service import send_whatsapp_message
            urg_emoji = "🚨 ACİL" if note["urgency"] == "acil" else "📌 Normal"
            wa_body = (
                f"🤖 *Kişisel AI Sekreter Notu*\n"
                f"━━━━━━━━━━━━━━━━━━\n"
                f"👤 *Arayan:* {note['caller_name']} ({caller_num or '-'})\n"
                f"⚡ *Öncelik:* {urg_emoji}\n"
                f"📝 *Not:* {note['summary']}\n"
                f"📞 *Geri Arama:* {note['callback_preference']}\n"
                f"🕒 *Tarih:* {now_tr_str}"
            )
            wa_res = await send_whatsapp_message(to_phone=wa_target, text=wa_body)
            if isinstance(wa_res, dict) and wa_res.get("status") == "success":
                wa_sent = True
                note_record["delivered_via"].append("whatsapp")
                print(f"[Personal AI Secretary] WhatsApp notu gönderildi -> {wa_target} (Dahili {ext})")
            else:
                print(f"[Personal AI Secretary] WhatsApp gönderilemedi ({wa_res}) -> E-posta fallback kontrol edilecek.")
        except Exception as wa_err:
            print(f"[Personal AI Secretary WhatsApp Warning]: {wa_err}")

    # 3. Deliver via Email (if enabled OR automatic fallback when WhatsApp failed)
    email_target = cfg["email_address"] or str(session_ctx.get("email") or "").strip()
    should_send_email = bool(email_target) and (cfg["notify_email"] or (cfg["notify_whatsapp"] and not wa_sent))
    if should_send_email:
        try:
            from backend.services.email_service import send_email_message
            urg_badge = (
                '<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#fee2e2;color:#b91c1c;font-weight:700;font-size:12px;">ACİL</span>'
                if note["urgency"] == "acil"
                else '<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-weight:700;font-size:12px;">Normal</span>'
            )
            subj_prefix = "[ACİL] " if note["urgency"] == "acil" else ""
            subject = f"{subj_prefix}AI Sekreter Notu — {note['caller_name']} ({caller_num or 'Bilinmeyen'})"
            body_text = (
                f"Kişisel AI Sekreter Notu ({full_name} / Dahili {ext})\n"
                f"Tarih: {now_tr_str}\n"
                f"Arayan: {note['caller_name']} ({caller_num})\n"
                f"Öncelik: {note['urgency'].upper()}\n"
                f"Not Özeti: {note['summary']}\n"
                f"Geri Arama Tercihi: {note['callback_preference']}\n"
            )
            html_body = f"""
            <div style="font-family:Inter,Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:16px;border:1px solid #e2e8f0;">
              <h2 style="margin:0 0 6px;color:#0f172a;font-size:18px;">Kişisel AI Sekreter Notu</h2>
              <p style="margin:0 0 18px;color:#64748b;font-size:12px;">{_html.escape(full_name)} (Dahili {_html.escape(ext)}) • {_html.escape(now_tr_str)}</p>
              <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:14px;">
                <p style="margin:0 0 8px;font-size:13px;color:#334155;"><strong>Arayan:</strong> {_html.escape(note['caller_name'])} ({_html.escape(caller_num or '-')})</p>
                <p style="margin:0 0 10px;font-size:13px;color:#334155;"><strong>Öncelik:</strong> {urg_badge}</p>
                <p style="margin:0 0 10px;font-size:14px;color:#0f172a;line-height:1.5;background:#f1f5f9;padding:12px;border-radius:8px;">{_html.escape(note['summary'])}</p>
                <p style="margin:0;font-size:12px;color:#475569;"><strong>Geri Arama Tercihi:</strong> {_html.escape(note['callback_preference'])}</p>
              </div>
              <p style="margin:0;color:#94a3b8;font-size:11px;">Bu bildirim Nornia Kişisel AI Sekreter tarafından otomatik oluşturulmuştur.</p>
            </div>
            """
            em_res = await send_email_message(
                to_email=email_target,
                subject=subject,
                body_text=body_text,
                html_body=html_body,
            )
            if isinstance(em_res, dict) and em_res.get("status") == "success":
                note_record["delivered_via"].append("email")
                print(f"[Personal AI Secretary] E-posta notu gönderildi -> {email_target} (Dahili {ext})")
            else:
                print(f"[Personal AI Secretary Email Warning]: {em_res}")
        except Exception as em_err:
            print(f"[Personal AI Secretary Email Exception]: {em_err}")

    return note_record
