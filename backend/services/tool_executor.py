import datetime
import os
import shutil
from sqlalchemy import select
from backend.database.config import AsyncSessionLocal
from backend.database.models import Appointment, Call, Transcript
from backend.services.ami_manager import redirect_call_to_human
from backend.services.rag_service import query_vector_search, get_genai_client

async def execute_book_appointment(call_id: str, name: str, phone: str, date: str, time: str, email: str = None, tenant_id: str = None, notes: str = None) -> dict:
    """Creates a local appointment in the database with proper multi-tenant isolation."""
    try:
        # Parse datetime
        appt_time_str = f"{date} {time}"
        appt_datetime = datetime.datetime.strptime(appt_time_str, "%Y-%m-%d %H:%M")

        async with AsyncSessionLocal() as session:
            resolved_tenant = str(tenant_id or "").strip()
            if not resolved_tenant and call_id:
                try:
                    db_call = await session.get(Call, call_id)
                    if db_call and getattr(db_call, "tenant_id", None):
                        resolved_tenant = str(db_call.tenant_id)
                except Exception:
                    pass
            if not resolved_tenant:
                resolved_tenant = "tenant-default"

            appointment = Appointment(
                tenant_id=resolved_tenant,
                call_id=call_id or None,
                customer_name=name,
                customer_phone=phone,
                customer_email=email,
                appointment_time=appt_datetime,
                status="confirmed",
                notes=notes,
            )
            session.add(appointment)
            await session.commit()

        print(f"[Tool] Randevu Kaydedildi ({resolved_tenant}): {name} - {appt_datetime}")
        return {
            "status": "success",
            "message": f"Randevunuz {date} günü saat {time} için başarıyla oluşturuldu."
        }
    except Exception as e:
        print(f"[Tool] Randevu hatasi: {e}")
        return {
            "status": "error",
            "message": f"Randevu oluşturulurken bir hata oluştu: {str(e)}"
        }

def is_business_hours() -> bool:
    import datetime
    from backend.main import settings_db
    time_schedule = settings_db.get("call_flow", {}).get("time_schedule", {})
    if not time_schedule.get("enabled", True):
        return True
    
    now = datetime.datetime.now()
    day_name = now.strftime("%A").lower()
    if day_name not in time_schedule.get("days", []):
        return False
        
    current_time = now.strftime("%H:%M")
    start = time_schedule.get("start_time", "09:00")
    end = time_schedule.get("end_time", "18:00")
    return start <= current_time <= end

async def generate_call_summary(call_id: str) -> str:
    target_tenant = "tenant-default"
    async with AsyncSessionLocal() as session:
        db_call = await session.get(Call, call_id)
        if db_call and getattr(db_call, "tenant_id", None):
            target_tenant = db_call.tenant_id
        stmt = select(Transcript).where(Transcript.call_id == call_id).order_by(Transcript.timestamp.asc())
        res = await session.execute(stmt)
        lines = res.scalars().all()
    
    if not lines:
        return "Gelen Arama"
        
    chat_history = [f"{l.speaker}: {l.text}" for l in lines]
    history_str = "\n".join(chat_history)
    
    prompt = f"""
Aşağıdaki telefon konuşması geçmişini inceleyerek temsilciye fısıldanacak en fazla 10 kelimelik çok kısa bir özet çıkar. 
Örnek: "Ahmet Yılmaz borç sorgulama ve ödeme hakkında arıyor."

[KONUŞMA GEÇMİŞİ]
{history_str}
"""
    try:
        from backend.services.ai_task_router import generate_routed_text
        res_routed = await generate_routed_text(
            task_id="rag_knowledge_synthesis",
            prompt=prompt,
            tenant_id=target_tenant,
        )
        return (res_routed.get("text") or "Aktarılan Arama").strip()
    except Exception as e:
        print(f"Summary generation error: {e}")
        return "Aktarılan Arama"

async def _synthesize_whisper_summary_wav(call_id: str, summary_text: str) -> str:
    """Synthesizes an 8kHz mono WAV whisper briefing directly on host (no Docker hardcode)."""
    import asyncio
    import edge_tts

    ast_mon_dir = "/var/spool/asterisk/monitor"
    proj_root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
    target_dir = ast_mon_dir if os.path.isdir(ast_mon_dir) and os.access(ast_mon_dir, os.W_OK) else os.path.join(proj_root, "recordings")
    os.makedirs(target_dir, exist_ok=True)
    mp3_path = os.path.join(target_dir, f"summary_{call_id}.mp3")
    wav_path = os.path.join(target_dir, f"summary_{call_id}.wav")

    try:
        communicate = edge_tts.Communicate(summary_text, "tr-TR-AhmetNeural")
        await communicate.save(mp3_path)
        sox_bin = shutil.which("sox")
        ffmpeg_bin = shutil.which("ffmpeg")
        if sox_bin:
            proc = await asyncio.create_subprocess_exec(
                sox_bin, mp3_path, "-r", "8000", "-c", "1", wav_path,
                stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL,
            )
            await proc.wait()
        elif ffmpeg_bin:
            proc = await asyncio.create_subprocess_exec(
                ffmpeg_bin, "-y", "-i", mp3_path, "-ar", "8000", "-ac", "1", "-acodec", "pcm_s16le", wav_path,
                stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL,
            )
            await proc.wait()
        try:
            if os.path.isfile(mp3_path):
                os.remove(mp3_path)
        except Exception:
            pass
    except Exception as e:
        print(f"[Whisper Briefing TTS Warning]: {e}")
    return wav_path


async def warm_transfer_with_whisper_briefing(
    call_id: str,
    target_extension: str,
    is_mobile: bool = False,
) -> bool:
    """
    Warm Transfer with AI-Whispered Briefing:
    Synthesizes a concise AI call summary WAV, dials the target extension or GSM mobile,
    whispers the briefing to the human agent upon answer, and bridges the customer channel.
    """
    from backend.services.ami_manager import active_channels, call_id_to_asterisk_id, get_ami_manager
    from backend.main import add_system_log

    ast_id = call_id_to_asterisk_id.get(call_id, call_id)
    customer_channel = active_channels.get(ast_id)
    if not customer_channel:
        print(f"[Warm Transfer] Customer channel not found for {call_id}")
        return False

    summary_text = await generate_call_summary(call_id)
    print(f"[Warm Transfer] Generated Whisper Summary -> '{summary_text}' (target={target_extension}, mobile={is_mobile})")
    add_system_log("WARM_TRANSFER", "INFO", f"AI Fısıltılı Sıcak Aktarım ({target_extension}): {summary_text}")

    await _synthesize_whisper_summary_wav(call_id, summary_text)

    manager = await get_ami_manager()
    if not manager:
        print("[Warm Transfer] AMI not connected")
        return False

    clean_tgt = str(target_extension or "").strip()
    channel_str = f"PJSIP/Operator_Trunk/sip:{clean_tgt}" if is_mobile else f"Local/{clean_tgt}@queue_agent_ring/n"
    action = {
        "Action": "Originate",
        "Channel": channel_str,
        "Context": "mobile_transfer_context",
        "Exten": "s",
        "Priority": "1",
        "CallerID": f"AI Aktarım <{clean_tgt}>",
        "Variable": f"CALL_UUID={call_id},CUSTOMER_CHANNEL={customer_channel}",
        "Timeout": "25000",
        "Async": "true",
    }
    try:
        await manager.send_action(action)
        print(f"[Warm Transfer] Originated whisper call to {channel_str}")
        return True
    except Exception as e:
        print(f"[Warm Transfer] Originate call error: {e}")
        return False


async def transfer_to_mobile_with_whisper(call_id: str, gsm_number: str) -> bool:
    return await warm_transfer_with_whisper_briefing(call_id, gsm_number, is_mobile=True)

async def execute_transfer_to_human(call_id: str) -> dict:
    """Triggers AMI redirection to human queue."""
    print(f"[Tool] Temsilciye aktarım tetiklendi (call_id: {call_id})")
    
    # Load settings to get active AI agent's transfer target
    transfer_target = "200"
    try:
        from backend.main import settings_db
        agents = settings_db.get("ai_agents", [])
        for agent in agents:
            if agent.get("status") == "active" and agent.get("transfer_target"):
                transfer_target = agent.get("transfer_target")
                break
    except Exception as e:
        print(f"[Tool] Error reading transfer target from settings: {e}")
        
    from backend.services.agent_presence import is_agent_available
    if not is_agent_available():
        print(f"[Tool] Aktarım sırasında müsait temsilci yok. Mobil aktarım kontrol ediliyor...")
        from backend.main import settings_db
        target_user = None
        for u in settings_db.get("users", []):
            if u.get("extension") == transfer_target:
                target_user = u
                break
                
        if target_user and target_user.get("mobile_transfer_enabled") and target_user.get("gsm_number"):
            if is_business_hours():
                # Update call status in database
                async with AsyncSessionLocal() as session:
                    db_call = await session.get(Call, call_id)
                    if db_call:
                        db_call.status = "transferred"
                        await session.commit()
                
                success = await transfer_to_mobile_with_whisper(call_id, target_user.get("gsm_number"))
                if success:
                    return {
                        "status": "success", 
                        "message": f"Temsilci çevrimdışı. Çağrı akıllı mobil yönlendirme ile {target_user.get('gsm_number')} numarasına aktarılıyor."
                    }
        
        return {
            "status": "error",
            "message": "Aktarım başlatılamadı. Şu an tüm müşteri temsilcilerimiz mola durumunda veya çevrimdışı."
        }
        
    # Update call status in database
    async with AsyncSessionLocal() as session:
        db_call = await session.get(Call, call_id)
        if db_call:
            db_call.status = "transferred"
            await session.commit()
            
    # Trigger AMI
    from backend.services.ami_manager import redirect_call_to_human
    success = await redirect_call_to_human(call_id, extension=transfer_target)
    if success:
        return {"status": "success", "message": f"Aktarım başarıyla başlatıldı ({transfer_target})."}
    else:
        return {"status": "error", "message": "Aktarım başlatılamadı. Temsilciler şu an meşgul olabilir."}

async def execute_query_knowledge_base(query: str) -> dict:
    """Executes semantic search on PostgreSQL pgvector database and checks active FAQ rules."""
    print(f"[Tool] Bilgi bankası ve Kural Editörü aranıyor: '{query}'")
    search_results = await query_vector_search(query)
    faq_matches = []
    try:
        from backend.services.prompt_manager import get_active_rules_list
        active_rules = await get_active_rules_list()
        for r in active_rules:
            if r.get("rule_type") == "faq" and r.get("trigger_keyword") and r.get("response_text"):
                faq_matches.append(f"[Kural & Soru-Cevap: {r['trigger_keyword']}] -> {r['response_text']}")
    except Exception as e:
        print(f"[Tool FAQ Lookup Warning]: {e}")

    combined = search_results if isinstance(search_results, list) else ([search_results] if search_results else [])
    if faq_matches:
        combined = faq_matches + combined
    return {
        "status": "success",
        "results": combined
    }

def load_settings():
    import json
    import os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "settings.json")
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[Settings] Error loading settings in tool_executor: {e}")
    return {}

async def execute_custom_api(name: str, args: dict) -> dict:
    """Executes a low-code user-defined custom API (CRM/Webhook) dynamically."""
    import httpx
    
    api_id = name.replace("custom_api_", "")
    settings = load_settings()
    custom_apis = settings.get("custom_apis", [])
    
    # Find matching API definition
    api_def = None
    for api in custom_apis:
        if api.get("id") == api_id:
            api_def = api
            break
            
    if not api_def:
        print(f"[Custom API] API definition for {api_id} not found in settings.")
        return {
            "status": "error",
            "message": f"API tanımı bulunamadı: {api_id}"
        }
        
    url = api_def.get("url", "")
    method = api_def.get("method", "GET").upper()
    headers_config = api_def.get("headers", [])
    params_config = api_def.get("parameters", [])
    
    # Compile headers
    headers = {"Content-Type": "application/json"}
    for h in headers_config:
        k = h.get("name")
        v = h.get("value")
        if k and v:
            headers[k] = v
            
    # Prepare placeholders replacements in URL (path parameters) and build queries/body
    query_params = {}
    body_data = {}
    
    for param in params_config:
        p_name = param.get("name")
        p_loc = param.get("location", "query").lower()
        
        # Get parameter value from Gemini args
        val = args.get(p_name)
        if val is None:
            continue
            
        if p_loc == "path":
            placeholder = f"{{{p_name}}}"
            if placeholder in url:
                url = url.replace(placeholder, str(val))
            else:
                url = url.replace(p_name, str(val))
        elif p_loc == "query":
            query_params[p_name] = val
        elif p_loc == "body":
            body_data[p_name] = val
            
    print(f"[Custom API] Executing dynamic call: {method} {url}")
    
    try:
        from backend.services.auth_service import validate_outbound_url
        ok_u, err_u = validate_outbound_url(url, allow_private=True)
        if not ok_u:
            return {"status": "error", "message": f"Güvenlik politikası: {err_u}"}
        verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
        async with httpx.AsyncClient(verify=verify_tls, timeout=10.0) as client:
            if method == "GET":
                response = await client.get(url, headers=headers, params=query_params)
            elif method == "POST":
                response = await client.post(url, headers=headers, params=query_params, json=body_data)
            elif method == "PUT":
                response = await client.put(url, headers=headers, params=query_params, json=body_data)
            elif method == "DELETE":
                response = await client.delete(url, headers=headers, params=query_params)
            else:
                response = await client.request(method, url, headers=headers, params=query_params, json=body_data if method in ["PATCH"] else None)
                
            status_code = response.status_code
            print(f"[Custom API] Dynamic call response status={status_code}")
            
            try:
                response_json = response.json()
                return {
                    "status": "success",
                    "http_status": status_code,
                    "data": response_json
                }
            except Exception:
                return {
                    "status": "success",
                    "http_status": status_code,
                    "data": response.text
                }
    except Exception as e:
        print(f"[Custom API] Call failed with exception: {e}")
        return {
            "status": "error",
            "message": f"API çağrısı sırasında sistem hatası oluştu: {str(e)}"
        }

def _clean_llm_email_text(raw) -> str:
    """
    Cleans LLM-produced email body/subject strings:
      - Decodes URL-encoded newlines (%0A, %0D%0A, %0D) and common punctuation/UTF-8 escapes
        while preserving legitimate Turkish percentage expressions like '%20 indirim' or '%100'.
      - Converts literal escaped '\\r\\n', '\\n', '\\t' and HTML '<br>' tags into real newlines.
      - Unescapes HTML entities and strips extra blank lines / trailing spaces.
    """
    import re
    import html as _html
    import urllib.parse

    if raw is None:
        return ""
    s = str(raw)
    if not s.strip():
        return ""

    # 1. Decode multi-byte UTF-8 percent-encoded sequences (e.g. %C3%B6 -> ö, %C4%B1 -> ı)
    s = re.sub(
        r"(?:%[C-Fc-f][0-9A-Fa-f](?:%[8-Bb-b][0-9A-Fa-f]){1,3})+",
        lambda m: urllib.parse.unquote(m.group(0)),
        s,
    )

    # 2. Decode URL-encoded control/newline & punctuation escapes without breaking '%20 indirim'
    s = re.sub(r"%0[Dd]%0[Aa]|%0[Aa]|%0[Dd]", "\n", s)
    s = re.sub(r"%09", " ", s)
    _url_punct = {
        "%2c": ",",
        "%3a": ":",
        "%3b": ";",
        "%40": "@",
        "%2f": "/",
        "%2b": "+",
        "%26": "&",
        "%3d": "=",
        "%3f": "?",
        "%28": "(",
        "%29": ")",
    }
    s = re.sub(
        r"%(?:2[CcFfBb689]|3[AaBbDdFf]|40)",
        lambda m: _url_punct.get(m.group(0).lower(), m.group(0)),
        s,
    )
    # Only decode %20 when surrounded by letters/punctuation (typical URL-encoded text, not '%20 indirim')
    s = re.sub(r"(?<=[A-Za-zÇĞİÖŞÜçğıöşü0-9,:;.!?])%20(?=[A-Za-zÇĞİÖŞÜçğıöşü0-9])", " ", s)

    # 3. Convert literal backslash-escaped newlines/tabs & HTML <br> tags
    s = s.replace("\\r\\n", "\n").replace("\\n", "\n").replace("\\r", "\n").replace("\\t", " ")
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.IGNORECASE)
    s = _html.unescape(s)

    # 4. Normalize line endings & whitespace
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    cleaned_lines = [re.sub(r"[ \t]{2,}", " ", ln).strip() for ln in s.split("\n")]
    s = "\n".join(cleaned_lines)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


async def _extract_email_summary_from_transcript(call_id: str, ai_agent: dict = None) -> str:
    """
    Silently extracts structured customer form fields from the live call's PostgreSQL
    Transcript rows so Gemini Live never has to speak/read the email body aloud.
    """
    try:
        from sqlalchemy import select
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Transcript

        if not call_id:
            return ""

        async with AsyncSessionLocal() as session:
            res = await session.execute(
                select(Transcript)
                .where(Transcript.call_id == str(call_id))
                .order_by(Transcript.id.asc())
            )
            rows = res.scalars().all()

        if not rows:
            return ""

        convo_lines = []
        for r in rows:
            sp = "Müşteri" if str(r.speaker or "").lower() in ("user", "customer", "caller", "müşteri") else "AI Temsilci"
            txt = str(r.text or "").strip()
            if txt:
                convo_lines.append(f"{sp}: {txt}")
        if not convo_lines:
            return ""

        convo_text = "\n".join(convo_lines[-40:])

        # Gather requested fields & body instructions from scenario_flow
        fields_list = []
        body_inst = ""
        if isinstance(ai_agent, dict):
            sf = ai_agent.get("scenario_flow") or {}
            for nd in (sf.get("nodes") or []):
                if not isinstance(nd, dict):
                    continue
                nd_d = nd.get("data") or {}
                if nd.get("type") == "form_capture":
                    flds = nd_d.get("fields") or []
                    if isinstance(flds, list):
                        fields_list.extend([str(f).strip() for f in flds if str(f).strip()])
                elif nd.get("type") == "send_email" and not body_inst:
                    body_inst = str(nd_d.get("body_instructions") or "").strip()

        fields_hint = ", ".join(fields_list) if fields_list else "Ad Soyad, Firma Adı, Telefon Numarası, E-Posta Adresi, Talep Özeti"
        extract_prompt = (
            "Aşağıdaki canlı telefon görüşmesi dökümünden müşterinin verdiği bilgileri ayıkla ve "
            "temiz, sade, profesyonel Türkçe metin olarak alt alta yaz.\n"
            f"Öncelikli alanlar: {fields_hint}\n"
            + (f"Ek not: {body_inst}\n" if body_inst else "")
            + "Kurallar:\n"
            "- Sadece 'Alan Adı: Değer' formatında alt alta satırlar yaz (Markdown **, #, kod bloğu, %0A veya giriş/kapanış cümlesi kullanma).\n"
            "- Müşterinin belirtmediği alanları 'Belirtilmedi' yaz veya atla, asla bilgi uydurma.\n\n"
            f"GÖRÜŞME DÖKÜMÜ:\n{convo_text}"
        )

        # Resolve Gemini / OpenAI / Groq API key from settings.json or env
        st = load_settings()
        ai_keys = st.get("ai_providers") or st.get("api_keys") or {}
        gemini_key = str(
            ai_keys.get("google_api_key")
            or ai_keys.get("gemini_api_key")
            or st.get("google_api_key")
            or os.getenv("GEMINI_API_KEY")
            or os.getenv("GOOGLE_API_KEY")
            or ""
        ).strip()
        openai_key = str(
            ai_keys.get("openai_api_key")
            or st.get("openai_api_key")
            or os.getenv("OPENAI_API_KEY")
            or ""
        ).strip()

        import httpx
        if gemini_key:
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}"
                async with httpx.AsyncClient(timeout=8.0) as client:
                    resp = await client.post(
                        url,
                        json={
                            "contents": [{"parts": [{"text": extract_prompt}]}],
                            "generationConfig": {"temperature": 0.1, "maxOutputTokens": 500},
                        },
                    )
                    if resp.status_code == 200:
                        j = resp.json()
                        cand_txt = (
                            (j.get("candidates") or [{}])[0]
                            .get("content", {})
                            .get("parts", [{}])[0]
                            .get("text", "")
                        )
                        if cand_txt and cand_txt.strip():
                            return _clean_llm_email_text(cand_txt)
            except Exception as _ge:
                print(f"[Email Transcript Extract] Gemini fallback: {_ge}")

        if openai_key:
            try:
                async with httpx.AsyncClient(timeout=8.0) as client:
                    resp = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {openai_key}"},
                        json={
                            "model": "gpt-4o-mini",
                            "temperature": 0.1,
                            "messages": [{"role": "user", "content": extract_prompt}],
                        },
                    )
                    if resp.status_code == 200:
                        j = resp.json()
                        cand_txt = (j.get("choices") or [{}])[0].get("message", {}).get("content", "")
                        if cand_txt and cand_txt.strip():
                            return _clean_llm_email_text(cand_txt)
            except Exception as _oe:
                print(f"[Email Transcript Extract] OpenAI fallback: {_oe}")

        # Deterministic clean fallback: customer utterances from transcript
        cust_lines = [ln for ln in convo_lines if ln.startswith("Müşteri:")]
        return "\n".join(cust_lines[-12:] if cust_lines else convo_lines[-12:])
    except Exception as _ex:
        print(f"[Email Transcript Extract Error]: {_ex}")
        return ""


async def execute_send_email(
    call_id: str,
    to_email: str = "",
    subject: str = "",
    body: str = "",
    cc_emails: str = "",
    ai_agent: dict = None,
    extra_args: dict = None,
) -> dict:
    """Sends a formatted email containing collected AI voice call form details via configured SMTP."""
    try:
        from datetime import datetime, timedelta
        from sqlalchemy import select
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Call
        from backend.services.email_service import send_email_message

        # Resolve fallback defaults from the AI agent's send_email scenario node if LLM omitted any param
        node_to, node_cc, node_subj = "", "", ""
        if isinstance(ai_agent, dict):
            sf = ai_agent.get("scenario_flow") or {}
            for nd in (sf.get("nodes") or []):
                if isinstance(nd, dict) and nd.get("type") == "send_email":
                    nd_data = nd.get("data") or {}
                    node_to = str(nd_data.get("to_email") or "").strip()
                    node_cc = str(nd_data.get("cc_emails") or "").strip()
                    node_subj = str(nd_data.get("subject") or "").strip()
                    if node_to:
                        break

        final_to = _clean_llm_email_text(to_email).replace("\n", " ").strip() or node_to
        final_cc = _clean_llm_email_text(cc_emails).replace("\n", " ").strip() or node_cc
        agent_label = str((ai_agent or {}).get("name") or "AI Sesli Asistan").strip()
        final_subject = _clean_llm_email_text(subject).replace("\n", " ").strip() or node_subj or f"{agent_label} — Yeni Müşteri Talebi"

        if not final_to:
            return {"status": "error", "message": "Alıcı e-posta adresi tanımlı değil."}

        caller_num = ""
        try:
            if call_id:
                async with AsyncSessionLocal() as session:
                    res = await session.execute(select(Call).where(Call.call_id == str(call_id)))
                    call_row = res.scalars().first()
                    if call_row and call_row.caller_number:
                        caller_num = str(call_row.caller_number).strip()
        except Exception:
            pass

        now_tr = (datetime.utcnow() + timedelta(hours=3)).strftime("%d.%m.%Y %H:%M")
        lines = [
            f"AI Temsilci: {agent_label}",
            f"Tarih / Saat: {now_tr}",
        ]
        if caller_num:
            lines.append(f"Arayan Numara: {caller_num}")
        if call_id:
            lines.append(f"Çağrı Kodu: {call_id}")
        lines.append("")

        body_str = _clean_llm_email_text(body)
        if not body_str or body_str.lower() in ("auto", "otomatik"):
            body_str = await _extract_email_summary_from_transcript(call_id, ai_agent=ai_agent)
        if body_str:
            lines.append("Toplanan Bilgiler ve Talep Özeti:")
            lines.append(body_str)

        if isinstance(extra_args, dict):
            skip_keys = {"name", "to", "to_email", "alici", "email_to", "cc", "cc_emails", "subject", "konu", "body", "icerik", "message", "mesaj"}
            extras = [(k, _clean_llm_email_text(v)) for k, v in extra_args.items() if k not in skip_keys and str(v or "").strip()]
            if extras:
                lines.append("")
                lines.append("Ek Alanlar:")
                for k, v in extras:
                    lines.append(f"- {k}: {v}")

        full_body = "\n".join(lines).strip()
        res = await send_email_message(
            to_email=final_to,
            subject=final_subject,
            body_text=full_body,
            cc_emails=final_cc or None,
            email_subtitle="AI Sesli Asistan Bildirimi",
            email_title=final_subject,
            footer_note="Nornia AI Sesli Asistan tarafından görüşme sırasında otomatik gönderilmiştir.",
        )
        if res.get("status") == "success":
            return {"status": "success", "message": f"E-posta başarıyla {final_to} adresine gönderildi."}
        return {"status": "error", "message": res.get("message") or "E-posta gönderilemedi."}
    except Exception as e:
        print(f"[Tool Executor] Send email failed: {e}")
        return {"status": "error", "message": f"E-posta gönderim hatası: {e}"}


async def handle_tool_call(name: str, args: dict, call_id: str) -> dict:
    """Router to execute the correct tool based on function name."""
    if name.startswith("custom_api_"):
        return await execute_custom_api(name, args)
    elif name in ("eposta_gonder", "send_email", "mail_gonder"):
        return await execute_send_email(
            call_id=call_id,
            to_email=args.get("to") or args.get("to_email") or args.get("alici") or "",
            subject=args.get("subject") or args.get("konu") or "",
            body=args.get("body") or args.get("icerik") or args.get("message") or args.get("mesaj") or "",
            cc_emails=args.get("cc") or args.get("cc_emails") or "",
            extra_args=args,
        )
    elif name == "book_appointment":
        return await execute_book_appointment(
            call_id,
            name=args.get("name"),
            phone=args.get("phone"),
            date=args.get("date"),
            time=args.get("time"),
            email=args.get("email")
        )
    elif name == "transfer_to_human":
        return await execute_transfer_to_human(call_id)
    elif name == "query_knowledge_base":
        return await execute_query_knowledge_base(args.get("query"))
    elif name == "hangup_call":
        return {"status": "success", "message": "Görüşme sonlandırılıyor."}
    else:
        return {"status": "error", "message": f"Tanımsız fonksiyon: {name}"}
