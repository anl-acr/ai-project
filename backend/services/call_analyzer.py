import os
import re
import json
import asyncio
from typing import Optional
from sqlalchemy import select
from backend.database.config import AsyncSessionLocal
from backend.database.models import Call, Transcript, ChatSession, ChatMessage
from backend.services.rag_service import get_genai_client


def build_fallback_summary_from_turns(turns) -> tuple[str, str]:
    """
    Deterministic Turkish summary and sentiment extractor from transcript turns
    used when Gemini API is unavailable or quota-limited.
    """
    if not turns:
        return ("Herhangi bir konuşma algılanmadı.", "Nötr")

    customer_texts = [
        (t.text or "").strip()
        for t in turns
        if t.speaker == "customer" and (t.text or "").strip()
    ]
    agent_texts = [
        (t.text or "").strip()
        for t in turns
        if t.speaker in ("ai", "agent", "human") and (t.text or "").strip()
    ]

    full_lower = " ".join([(t.text or "") for t in turns]).lower()
    positive_words = ["teşekkür", "sağ olun", "harika", "memnun", "iyi günler", "süper", "tamam", "anladım"]
    negative_words = ["şikayet", "sorun", "kötü", "iptal", "kızgın", "mağdur", "çözülmedi", "olmadı"]

    pos_score = sum(1 for w in positive_words if w in full_lower)
    neg_score = sum(1 for w in negative_words if w in full_lower)
    if neg_score > pos_score:
        sentiment = "Olumsuz"
    elif pos_score > 0:
        sentiment = "Pozitif"
    else:
        sentiment = "Nötr"

    parts = []
    if customer_texts:
        first_req = customer_texts[0]
        if len(first_req) > 140:
            first_req = first_req[:137] + "..."
        parts.append(f"Müşteri görüşmede \"{first_req}\" konusunda talepte bulundu.")
        if len(customer_texts) > 1:
            last_req = customer_texts[-1]
            if last_req != customer_texts[0]:
                if len(last_req) > 120:
                    last_req = last_req[:117] + "..."
                parts.append(f"Devamında \"{last_req}\" ifadesiyle görüşmeyi sürdürdü.")
    else:
        parts.append("Görüşmede müşteri tarafından sesli bir ifade kaydedilmedi.")

    if agent_texts:
        last_resp = agent_texts[-1]
        if len(last_resp) > 150:
            last_resp = last_resp[:147] + "..."
        parts.append(f"Temsilci/Asistan tarafından \"{last_resp}\" şeklinde bilgilendirme yapılarak görüşme tamamlandı.")

    summary = " ".join(parts).strip()
    return (summary or "Görüşme tamamlandı.", sentiment)


async def _generate_with_gemini_fallback(client, prompt: str) -> str:
    models_to_try = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"]
    last_err = None
    for model_name in models_to_try:
        try:
            resp = await asyncio.to_thread(
                client.models.generate_content,
                model=model_name,
                contents=prompt,
            )
            if resp and getattr(resp, "text", None):
                return resp.text.strip()
        except Exception as e:
            last_err = e
            continue
    if last_err:
        raise last_err
    raise RuntimeError("Empty response from Gemini")


def _has_manual_qa_override(db_obj) -> bool:
    """Returns True if a supervisor has manually saved/overridden QA on this call/chat."""
    raw = getattr(db_obj, "qa_report", None)
    if not raw:
        return False
    try:
        parsed = json.loads(raw) if isinstance(raw, str) else raw
        return bool(isinstance(parsed, dict) and parsed.get("manual_override"))
    except Exception:
        return False


def _make_not_evaluable_qa_report(reason: str) -> str:
    return json.dumps(
        {
            "not_evaluable": True,
            "total_score": None,
            "reason": reason,
            "breakdown": [],
            "coaching_report": reason,
        },
        ensure_ascii=False,
    )


def evaluate_qa_eligibility(db_call, turns) -> tuple[bool, str, dict]:
    """
    Determines whether a call contains a genuine two-way conversation suitable for AI QA scoring.
    Prevents empty/waiting/test/IVR-abandoned/one-sided calls from receiving inflated QA scores.
    Returns (is_eligible, reason_if_not_eligible, stats_dict).
    """
    safe_turns = [t for t in (turns or []) if (getattr(t, "text", None) or "").strip()]
    customer_texts = [
        (t.text or "").strip()
        for t in safe_turns
        if getattr(t, "speaker", None) == "customer"
    ]
    agent_texts = [
        (t.text or "").strip()
        for t in safe_turns
        if getattr(t, "speaker", None) in ("ai", "agent", "human")
    ]

    def _word_count(texts: list[str]) -> int:
        words = []
        for txt in texts:
            words.extend(re.findall(r"[A-Za-zÇĞİÖŞÜçğıöşü0-9]+", txt))
        return len(words)

    cust_words = _word_count(customer_texts)
    agent_words = _word_count(agent_texts)
    total_words = cust_words + agent_words
    total_chars = sum(len(x) for x in customer_texts) + sum(len(x) for x in agent_texts)

    talk_sec = 0
    if db_call is not None:
        try:
            talk_sec = int(getattr(db_call, "talk_duration", None) or 0)
        except Exception:
            talk_sec = 0
        if talk_sec <= 0 and getattr(db_call, "answered_at", None) and getattr(db_call, "end_time", None):
            try:
                talk_sec = max(0, int((db_call.end_time - db_call.answered_at).total_seconds()))
            except Exception:
                talk_sec = 0

    stats = {
        "turn_count": len(safe_turns),
        "customer_turns": len(customer_texts),
        "agent_turns": len(agent_texts),
        "customer_words": cust_words,
        "agent_words": agent_words,
        "total_words": total_words,
        "talk_sec": talk_sec,
    }

    if db_call is not None:
        status_low = str(getattr(db_call, "status", "") or "").strip().lower()
        hs_low = str(getattr(db_call, "hangup_source", "") or "").strip().lower()
        if status_low in ("missed", "no_answer", "busy", "failed", "cancelled", "voicemail", "abandoned") and talk_sec <= 0:
            return (False, "Çağrı yanıtlanmadığı veya cevapsız/başarısız sonlandığı için kalite puanlaması yapılmadı.", stats)
        if "ivr_abandon" in hs_low or "ivr:abandon" in hs_low or hs_low.startswith("voicemail:"):
            return (False, "Çağrı IVR/sesli posta aşamasında sonlandığı için kalite puanlaması yapılmadı.", stats)

    if not safe_turns:
        return (False, "Çağrıda konuşma metni (transkript) tespit edilmediği için kalite puanlaması yapılmadı.", stats)

    if len(customer_texts) == 0 and len(agent_texts) > 0:
        return (False, "Müşteri tarafında herhangi bir konuşma tespit edilmediği (tek taraflı/boşta bekleyen çağrı) için kalite puanlaması yapılmadı.", stats)

    if len(agent_texts) == 0 and len(customer_texts) > 0:
        return (False, "Temsilci/AI tarafında herhangi bir yanıt tespit edilmediği için kalite puanlaması yapılmadı.", stats)

    if len(safe_turns) < 2 or total_words < 6 or total_chars < 25:
        return (False, "Görüşme çok kısa veya yetersiz konuşma içeriğine sahip olduğu için kalite puanlaması yapılmadı.", stats)

    if talk_sec > 0 and talk_sec < 5 and total_words < 10:
        return (False, f"Görüşme süresi çok kısa ({talk_sec} sn) olduğu için kalite puanlaması yapılmadı.", stats)

    return (True, "", stats)


async def _fetch_active_qa_rules_for_tenant(session, target_tenant: str):
    from backend.database.models import QAQuestion
    stmt_qa = select(QAQuestion).where(QAQuestion.is_active == True).order_by(QAQuestion.id.asc())
    if target_tenant in ("tenant-default", "default", "", None):
        stmt_qa = stmt_qa.where(
            (QAQuestion.tenant_id == "tenant-default")
            | (QAQuestion.tenant_id == "default")
            | (QAQuestion.tenant_id.is_(None))
        )
    else:
        stmt_qa = stmt_qa.where(QAQuestion.tenant_id == target_tenant)
    res_qa = await session.execute(stmt_qa)
    return list(res_qa.scalars().all())


def _normalize_qa_result(qa_data: dict, qa_rules: list) -> tuple[int, dict]:
    """
    Deterministically validates LLM breakdown against active QA rules and recomputes
    total_score = max(0, min(100, 100 - sum(applied_penalties))) so the LLM cannot
    hallucinate an inflated total_score inconsistent with rule violations.
    """
    raw_breakdown = qa_data.get("breakdown") if isinstance(qa_data, dict) else []
    if not isinstance(raw_breakdown, list):
        raw_breakdown = []

    by_id = {}
    for item in raw_breakdown:
        if isinstance(item, dict) and item.get("rule_id") is not None:
            by_id[str(item.get("rule_id"))] = item

    normalized_breakdown = []
    total_deduction = 0

    for idx, rule in enumerate(qa_rules):
        rule_max = max(1, int(getattr(rule, "max_score", None) or 10))
        matched = by_id.get(str(rule.id))
        if matched is None and idx < len(raw_breakdown) and isinstance(raw_breakdown[idx], dict):
            matched = raw_breakdown[idx]

        if matched is None:
            # Rule was omitted by LLM — do not assume compliance without evidence
            satisfied = False
            applied_penalty = rule_max
            reason = "Transkriptte bu kuralın sağlandığına dair net bir kanıt bulunamadı."
        else:
            raw_sat = matched.get("satisfied")
            if isinstance(raw_sat, str):
                satisfied = raw_sat.strip().lower() in ("true", "evet", "yes", "1", "uyumlu")
            else:
                satisfied = bool(raw_sat)

            try:
                llm_pen = int(round(float(matched.get("penalty", 0) or 0)))
            except Exception:
                llm_pen = 0

            if satisfied:
                applied_penalty = 0
            else:
                # If failed, enforce a meaningful deduction within [1, rule_max]
                applied_penalty = max(1, min(rule_max, llm_pen if llm_pen > 0 else rule_max))

            reason = str(matched.get("reason") or "").strip()
            if not satisfied and not reason:
                reason = "Transkriptte bu kalite kriterinin karşılandığına dair yeterli kanıt görülmedi."

        total_deduction += applied_penalty
        normalized_breakdown.append(
            {
                "rule_id": rule.id,
                "question": rule.question,
                "max_score": rule_max,
                "penalty": rule_max,
                "applied_penalty": applied_penalty,
                "satisfied": satisfied,
                "reason": reason,
            }
        )

    computed_score = max(0, min(100, int(round(100 - total_deduction))))
    coaching = str((qa_data or {}).get("coaching_report") or "").strip()
    if not coaching:
        if computed_score >= 85:
            coaching = "Görüşme genel olarak kalite standartlarına uygun şekilde tamamlanmıştır."
        else:
            coaching = "Eksik kalan kalite adımlarının görüşme akışında eksiksiz uygulanması önerilir."

    normalized_payload = {
        "not_evaluable": False,
        "total_score": computed_score,
        "breakdown": normalized_breakdown,
        "coaching_report": coaching,
    }
    return computed_score, normalized_payload


def _build_strict_qa_prompt(transcript_text: str, qa_rules: list, context_label: str = "TELEFON KONUŞMASI", stats: Optional[dict] = None) -> str:
    rules_list_str = "\n".join(
        [f"- Kural ID {r.id}: {r.question} (Maksimum Ceza Puanı: {r.max_score})" for r in qa_rules]
    )
    meta_block = ""
    if stats:
        meta_block = (
            f"\n[GÖRÜŞME İSTATİSTİKLERİ]\n"
            f"- Toplam Konuşma Turu: {stats.get('turn_count', 0)} (Müşteri: {stats.get('customer_turns', 0)}, Temsilci/AI: {stats.get('agent_turns', 0)})\n"
            f"- Kelime Sayısı: Müşteri={stats.get('customer_words', 0)}, Temsilci/AI={stats.get('agent_words', 0)}\n"
            f"- Konuşma Süresi: {stats.get('talk_sec', 0)} saniye\n"
        )
    return f"""Sen sıkı ve kanıt temelli çalışan kıdemli bir çağrı merkezi Kalite Güvence (QA) denetçisisin.
Aşağıdaki {context_label} transkriptini belirtilen kalite kurallarına göre OBJEKTİF ve KANIT TEMELLİ olarak değerlendir:

[{context_label} TRANSKRİPTİ]
{transcript_text}
{meta_block}
[DEĞERLENDİRME KURALLARI]
{rules_list_str}

KESİN DEĞERLENDİRME İLKELERİ (BU KURALLARA HARFİYEN UY):
1. KANIT YOKSA BAŞARILI SAYMA: Transkriptte temsilcinin/AI'ın ilgili adımı uyguladığına dair AÇIK ve SOMUT kanıt yoksa (örneğin KVKK metni/onayı hiç geçmediyse, kapanışta başka bir talebi olup olmadığı hiç sorulmadıysa, müşterinin talebine yanıt verilmediyse veya temsilci tepkisiz kaldıysa) o kuralı MUTLAKA "satisfied": false olarak işaretle ve tam ceza puanını kes.
2. "satisfied" ALANININ ANLAMI: Soru kökü olumsuz sorulmuş olsa bile (ör. "Temsilci müşterinin sözünü kesti mi?"), "satisfied": true HER ZAMAN "temsilci kalite standardını sağladı / hata yapmadı (0 ceza)" anlamına gelir; "satisfied": false ise HER ZAMAN "ihlal / eksiklik var (ceza kesilir)" anlamına gelir.
3. BOŞ/YARIM/TEPKİSİZ GÖRÜŞME: Görüşme yarım kalmışsa, müşterinin sorusu/isteği yanıtsız kalmışsa veya somut çözüm/yönlendirme üretilmemişse ilgili çözüm ve iletişim kurallarından ceza kes; kesinlikle cömert veya yüksek puan verme.
4. MATEMATİK TUTARLILIĞI: Her kural için "satisfied": true ise "penalty": 0; "satisfied": false ise "penalty" 1 ile o kuralın Maksimum Ceza Puanı arasında olmalıdır. "total_score" değeri KESİNLİKLE (100 - kesilen ceza puanlarının toplamı) olmalıdır.
5. TÜM KURALLARI DÖNDÜR: Yukarıdaki listedeki HER Kural ID için breakdown dizisinde mutlaka bir kayıt döndür ve "reason" alanına transkriptten somut gerekçe yaz.

Yanıtını kesinlikle şu JSON formatında ver:
{{
  "total_score": 65,
  "breakdown": [
    {{
      "rule_id": 1,
      "question": "kural sorusu",
      "satisfied": false,
      "penalty": 15,
      "reason": "Transkriptte KVKK aydınlatma veya onay ifadesi yer almadı."
    }}
  ],
  "coaching_report": "Temsilci için transkripte dayalı, somut ve yapıcı koçluk raporu (2-3 cümle)."
}}
"""


def _extract_json_dict(raw_text: str) -> dict:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    elif cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]
    cleaned = cleaned.strip()
    try:
        return json.loads(cleaned)
    except Exception:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            return json.loads(match.group(0))
        raise


async def analyze_chat_session(session_id: str):
    """
    Analyzes a completed or closed chat session's transcripts using Gemini API
    to evaluate representative performance against QA rules.
    """
    print(f"[QA Analyzer] Analyzing chat_session id={session_id}")
    async with AsyncSessionLocal() as session:
        stmt = select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.timestamp.asc())
        result = await session.execute(stmt)
        messages = result.scalars().all()
        
        if not messages:
            print(f"[QA Analyzer] No messages found for chat session={session_id}")
            return
            
        chat_history = []
        for msg in messages:
            speaker = "Müşteri"
            if msg.sender == "ai":
                speaker = "Yapay Zeka Temsilcisi"
            elif msg.sender == "human":
                speaker = "Müşteri Temsilcisi"
            chat_history.append(f"{speaker}: {msg.text}")
            
        transcript_text = "\n".join(chat_history)
        
        db_session = await session.get(ChatSession, session_id)
        if db_session and _has_manual_qa_override(db_session):
            print(f"[QA Analyzer] Skipping chat session {session_id} (manual supervisor override exists)")
            return

        target_tenant = (getattr(db_session, "tenant_id", None) or "tenant-default") if db_session else "tenant-default"

        cust_msgs = [(m.text or "").strip() for m in messages if m.sender not in ("ai", "human", "agent") and (m.text or "").strip()]
        agent_msgs = [(m.text or "").strip() for m in messages if m.sender in ("ai", "human", "agent") and (m.text or "").strip()]
        if not cust_msgs or not agent_msgs:
            if db_session:
                db_session.qa_score = None
                db_session.qa_report = _make_not_evaluable_qa_report(
                    "Sohbette karşılıklı mesajlaşma bulunmadığı için kalite puanlaması yapılmadı."
                )
                await session.commit()
            return

        qa_rules = await _fetch_active_qa_rules_for_tenant(session, target_tenant)

        qa_score = None
        qa_report_str = _make_not_evaluable_qa_report("Kalite değerlendirmesi için aktif kural bulunamadı.")

        if qa_rules:
            qa_prompt = _build_strict_qa_prompt(transcript_text, qa_rules, context_label="SOHBET")
            try:
                from backend.services.ai_task_router import generate_routed_text
                routed_res = await generate_routed_text(
                    task_id="chat_qa_scoring",
                    prompt=qa_prompt,
                    json_mode=True,
                    tenant_id=target_tenant,
                )
                qa_text = routed_res.get("text", "")
                qa_data = _extract_json_dict(qa_text)
                qa_score, normalized_qa = _normalize_qa_result(qa_data, qa_rules)
                qa_report_str = json.dumps(normalized_qa, ensure_ascii=False)
            except Exception as e:
                print(f"[QA Analyzer] Chat QA evaluation failed: {e}")
                qa_score = None
                qa_report_str = _make_not_evaluable_qa_report("AI kalite değerlendirmesi teknik bir hata nedeniyle tamamlanamadı.")

        if db_session:
            db_session.qa_score = qa_score
            db_session.qa_report = qa_report_str
            await session.commit()
            print(f"[QA Analyzer] Successfully updated chat session {session_id} -> QA Score = {qa_score}")


async def analyze_call(call_id: str) -> dict:
    """
    Analyzes a call's transcripts using Gemini API to generate a brief summary 
    and extract the customer's sentiment (Duygu Durumu).
    Updates the database with the results and returns the summary payload.
    """
    print(f"[Call Analyzer] Analyzing call_id={call_id}")
    async with AsyncSessionLocal() as session:
        db_call = await session.get(Call, call_id)

        # 0. Analyze customer acoustic loudness / shouting from customer WAV channel (_rx/_tx)
        acoustic_metrics = None
        try:
            from backend.services.acoustic_shout_service import (
                analyze_completed_call_acoustics,
                format_timestamp_mmss,
            )
            acoustic_metrics = await analyze_completed_call_acoustics(call_id, db_call=db_call)
            if db_call and isinstance(acoustic_metrics, dict):
                db_call.acoustic_metrics = acoustic_metrics
        except Exception as ac_ex:
            print(f"[Call Analyzer] Acoustic analysis warning ({call_id}): {ac_ex}")

        shout_detected = bool(isinstance(acoustic_metrics, dict) and acoustic_metrics.get("shout_detected"))

        # 1. Fetch transcripts (and auto-transcribe from .wav recording if not yet transcribed)
        stmt = select(Transcript).where(Transcript.call_id == call_id).order_by(Transcript.timestamp.asc())
        result = await session.execute(stmt)
        turns = list(result.scalars().all())
        if not turns:
            try:
                from backend.main import _auto_transcribe_call_recording
                turns = await _auto_transcribe_call_recording(call_id, session)
            except Exception as tr_ex:
                print(f"[Call Analyzer] Auto-transcribe before analyze warning ({call_id}): {tr_ex}")
        
        if not turns:
            print(f"[Call Analyzer] No transcripts found for call_id={call_id}")
            if db_call:
                if shout_detected:
                    s_cnt = int(acoustic_metrics.get("shout_count") or 1)
                    s_sec = int(acoustic_metrics.get("shout_seconds") or 1)
                    db_call.summary = f"Akustik ses analizinde müşterinin görüşme boyunca {s_cnt} kez (toplam {s_sec} sn) yüksek sesle bağırdığı tespit edildi."
                    db_call.sentiment = "Öfkeli"
                else:
                    db_call.summary = "Herhangi bir konuşma algılanmadı."
                    db_call.sentiment = "Nötr"
                if not _has_manual_qa_override(db_call):
                    db_call.qa_score = None
                    db_call.qa_report = _make_not_evaluable_qa_report(
                        "Çağrıda konuşma metni (transkript) tespit edilmediği için kalite puanlaması yapılmadı."
                    )
                await session.commit()
                return {
                    "id": call_id,
                    "summary": db_call.summary,
                    "sentiment": db_call.sentiment,
                    "qa_score": db_call.qa_score,
                    "qa_report": db_call.qa_report,
                    "acoustic_metrics": db_call.acoustic_metrics,
                }
            return {"id": call_id, "summary": "Herhangi bir konuşma algılanmadı.", "sentiment": "Öfkeli" if shout_detected else "Nötr", "qa_score": None, "qa_report": None}
            
        # 2. Build conversation history
        chat_history = []
        for turn in turns:
            speaker_label = "Müşteri"
            if turn.speaker in ["ai", "agent"]:
                speaker_label = "Yapay Zeka Temsilcisi"
            elif turn.speaker == "human":
                speaker_label = "Müşteri Temsilcisi"
            chat_history.append(f"{speaker_label}: {turn.text}")
            
        transcript_text = "\n".join(chat_history)
        fallback_summary, fallback_sentiment = build_fallback_summary_from_turns(turns)
        if shout_detected:
            fallback_sentiment = "Öfkeli"
        
        target_tenant = (getattr(db_call, "tenant_id", None) or "tenant-default") if db_call else "tenant-default"

        acoustic_prompt_block = ""
        if shout_detected and isinstance(acoustic_metrics, dict):
            ts_list = [format_timestamp_mmss(t) for t in (acoustic_metrics.get("timestamps") or [])[:8]]
            ts_str = ", ".join(ts_list) if ts_list else "-"
            acoustic_prompt_block = (
                f"\n[AKUSTİK SES ŞİDDETİ ANALİZİ - SADECE MÜŞTERİ KANALI]\n"
                f"- Müşteri bağırma tespiti: EVET ({acoustic_metrics.get('shout_count', 1)} kez, toplam {acoustic_metrics.get('shout_seconds', 0)} saniye)\n"
                f"- Normal konuşma tabanı: {acoustic_metrics.get('baseline_dbfs', -26)} dBFS | Maksimum tepe: {acoustic_metrics.get('peak_dbfs', 0)} dBFS (Tabana göre +{acoustic_metrics.get('max_delta_db', 0)} dB artış)\n"
                f"- Akustik stres skoru: {acoustic_metrics.get('stress_score', 0)}/100 | Zaman damgaları: {ts_str}\n"
                f"- ÖNEMLİ: Müşteri kelimelerinde küfür olmasa bile açıkça bağırarak konuştuğu için duygu durumunu \"Öfkeli\" veya \"Olumsuz\" olarak değerlendir ve özette ses yükseltme/bağırma yaşandığını kısaca belirt.\n"
            )

        # 3. Call Routed AI Provider (Local Ollama / Cloud AI)
        try:
            from backend.services.ai_task_router import generate_routed_text
            prompt = f"""
Aşağıdaki telefon görüşmesi transkriptini analiz et:

[GÖRÜŞME TRANSKRİPTİ]
{transcript_text}
{acoustic_prompt_block}
Senden iki şey istiyorum:
1. Görüşmenin anlaşılır ve net bir özetini çıkar (2-3 cümle, Türkçe).
2. Müşterinin duygu durumunu şu kategorilerden biri olarak belirle: "Pozitif", "Nötr", "Olumsuz", "Öfkeli", "Memnun".

Yanıtını kesinlikle şu JSON formatında ver:
{{
  "summary": "özet metni buraya",
  "sentiment": "kategori"
}}
"""
            routed_sum = await generate_routed_text(
                task_id="call_summary_sentiment",
                prompt=prompt,
                json_mode=True,
                tenant_id=target_tenant,
            )
            resp_text = routed_sum.get("text", "")
            data = _extract_json_dict(resp_text)
            summary_val = (data.get("summary") or "").strip() or fallback_summary
            sentiment_val = (data.get("sentiment") or "").strip() or fallback_sentiment
            if shout_detected and sentiment_val in ("Pozitif", "Memnun", "Nötr"):
                sentiment_val = "Öfkeli"
            
            # Fetch Active QA Rules for this tenant & check call eligibility
            manual_override = _has_manual_qa_override(db_call) if db_call else False
            qa_eligible, qa_ineligible_reason, qa_stats = evaluate_qa_eligibility(db_call, turns)

            qa_score = db_call.qa_score if (db_call and manual_override) else None
            qa_report_str = db_call.qa_report if (db_call and manual_override) else None

            if not manual_override:
                if not qa_eligible:
                    print(f"[Call Analyzer] Skipping QA scoring for call_id={call_id}: {qa_ineligible_reason} (stats={qa_stats})")
                    qa_score = None
                    qa_report_str = _make_not_evaluable_qa_report(qa_ineligible_reason)
                else:
                    qa_rules = await _fetch_active_qa_rules_for_tenant(session, target_tenant)
                    if not qa_rules:
                        qa_score = None
                        qa_report_str = _make_not_evaluable_qa_report("Kalite değerlendirmesi için aktif kural bulunamadı.")
                    else:
                        qa_prompt = _build_strict_qa_prompt(
                            transcript_text,
                            qa_rules,
                            context_label="TELEFON GÖRÜŞMESİ",
                            stats=qa_stats,
                        )
                        try:
                            routed_qa = await generate_routed_text(
                                task_id="call_qa_scoring",
                                prompt=qa_prompt,
                                json_mode=True,
                                tenant_id=target_tenant,
                            )
                            qa_text = routed_qa.get("text", "")
                            qa_data = _extract_json_dict(qa_text)
                            qa_score, normalized_qa = _normalize_qa_result(qa_data, qa_rules)
                            qa_report_str = json.dumps(normalized_qa, ensure_ascii=False)
                        except Exception as ex_qa:
                            print(f"[Call Analyzer] QA Evaluation failed: {ex_qa}")
                            qa_score = None
                            qa_report_str = _make_not_evaluable_qa_report(
                                "AI kalite değerlendirmesi teknik bir hata nedeniyle tamamlanamadı."
                            )

            # 4. Save to db
            if db_call:
                db_call.summary = summary_val
                db_call.sentiment = sentiment_val
                if not manual_override:
                    db_call.qa_score = qa_score
                    db_call.qa_report = qa_report_str
                if isinstance(acoustic_metrics, dict):
                    db_call.acoustic_metrics = acoustic_metrics
                await session.commit()
                print(f"[Call Analyzer] Successfully updated call_id={call_id} -> sentiment={sentiment_val}, qa_score={db_call.qa_score}, shout={shout_detected}")
                try:
                    from backend.services.qa_triage_service import enqueue_call_for_qa_funnel
                    await enqueue_call_for_qa_funnel(call_id, tenant_id=target_tenant, force_ai=False)
                except Exception as ex_qt:
                    print(f"[Call Analyzer] QA Funnel enqueue warning: {ex_qt}")
                return {
                    "id": call_id,
                    "summary": db_call.summary,
                    "sentiment": db_call.sentiment,
                    "qa_score": db_call.qa_score,
                    "qa_report": db_call.qa_report,
                    "acoustic_metrics": db_call.acoustic_metrics,
                }
            return {"id": call_id, "summary": summary_val, "sentiment": sentiment_val, "qa_score": qa_score, "qa_report": qa_report_str, "acoustic_metrics": acoustic_metrics}
        except Exception as e:
            print(f"[Call Analyzer] Error analyzing call {call_id} with Gemini, using transcript fallback: {e}")
            db_call = await session.get(Call, call_id)
            if db_call:
                db_call.summary = fallback_summary
                if shout_detected or not db_call.sentiment:
                    db_call.sentiment = fallback_sentiment
                if isinstance(acoustic_metrics, dict):
                    db_call.acoustic_metrics = acoustic_metrics
                if not _has_manual_qa_override(db_call) and db_call.qa_score is None:
                    qa_eligible, qa_ineligible_reason, _ = evaluate_qa_eligibility(db_call, turns)
                    db_call.qa_score = None
                    db_call.qa_report = _make_not_evaluable_qa_report(
                        qa_ineligible_reason
                        if not qa_eligible
                        else "AI analiz servisi yanıt vermediği için otomatik kalite puanlaması yapılamadı."
                    )
                await session.commit()
                try:
                    from backend.services.qa_triage_service import enqueue_call_for_qa_funnel
                    await enqueue_call_for_qa_funnel(call_id, tenant_id=getattr(db_call, "tenant_id", None), force_ai=False)
                except Exception:
                    pass
                return {
                    "id": call_id,
                    "summary": db_call.summary,
                    "sentiment": db_call.sentiment,
                    "qa_score": db_call.qa_score,
                    "qa_report": db_call.qa_report,
                    "acoustic_metrics": db_call.acoustic_metrics,
                }
            return {"id": call_id, "summary": fallback_summary, "sentiment": fallback_sentiment, "qa_score": None, "qa_report": None, "acoustic_metrics": acoustic_metrics}

