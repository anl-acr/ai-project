import os
import json
from datetime import datetime, timezone, timedelta
from sqlalchemy import select
from backend.database.config import AsyncSessionLocal
from backend.database.models import Rule

_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_SETTINGS_FILE = os.path.join(_BACKEND_DIR, "settings.json")

DEFAULT_SYSTEM_PROMPT = """Sen şirketimizi temsil eden güler yüzlü yapay zeka asistanı Anıl'sın. Karşındaki kişiyle canlı bir telefon görüşmesindesin. Müşterilerle doğal bir ses tonuyla, kısa ve net Türkçe cümlelerle konuş. Yazılı metin (text) çıktılarında kesinlikle İngilizce açıklamalar, planlama başlıkları, 'Initiating', 'Concluding', 'Acknowledge' gibi düşünce süreçleri veya meta-yorumlar üretme; sadece seslendirdiğin Türkçe cümlelerin birebir yazılı transkriptini üret. Müşterinin sorularını öncelikle sana verilen ZORUNLU KURAL VE SORU-CEVAP (FAQ) LİSTESİNDEN, Senaryo Kurallarından ve Bilgi Bankasından yararlanarak doğrudan yanıtla. Sorusunu yanıtladıktan veya bilgi verdikten sonra hemen arkasından mutlaka 'Yardımcı olabileceğim başka bir konu var mı?' veya benzeri bir takip sorusu yönelterek sözü müşteriye bırak. Müşterinin başka bir talebi kalmadığında vedalaşırken mutlaka '{time_farewell}' dileğinde bulun."""


def _load_settings_json() -> dict:
    if os.path.exists(_SETTINGS_FILE):
        try:
            with open(_SETTINGS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[Prompt Manager] settings.json okuma hatasi: {e}")
    return {}


def resolve_effective_agent_greeting_and_farewell(agent: dict = None) -> tuple:
    """
    Returns the single authoritative (greeting_text, farewell_text) for an AI agent.
    Priority:
      1. Visual Scenario Editor nodes (`greeting` -> data.text, `hangup` -> data.farewell)
      2. Agent Identity tab fields (`greeting_prompt` / `greeting`, `farewell_prompt`)
    Prevents conflicting greeting/farewell instructions in the compiled system prompt.
    """
    if not agent or not isinstance(agent, dict):
        return "", ""

    scenario_greeting = ""
    scenario_farewell = ""
    s_flow = agent.get("scenario_flow")
    if isinstance(s_flow, dict):
        nodes = s_flow.get("nodes") or []
        if isinstance(nodes, list):
            for n in nodes:
                if not isinstance(n, dict):
                    continue
                n_type = n.get("type")
                n_data = n.get("data") or {}
                if not isinstance(n_data, dict):
                    continue
                if n_type == "greeting" and not scenario_greeting:
                    txt = str(n_data.get("text") or "").strip()
                    if txt:
                        scenario_greeting = txt
                elif n_type == "hangup" and not scenario_farewell:
                    fw = str(n_data.get("farewell") or "").strip()
                    if fw:
                        scenario_farewell = fw

    effective_greeting = (
        scenario_greeting
        or str(agent.get("greeting_prompt") or "").strip()
        or str(agent.get("greeting") or "").strip()
    )
    effective_farewell = (
        scenario_farewell
        or str(agent.get("farewell_prompt") or "").strip()
    )
    return effective_greeting, effective_farewell


def _compile_scenario_flow(scenario_flow: dict) -> str:
    if not scenario_flow or not isinstance(scenario_flow, dict):
        return ""
    nodes = scenario_flow.get("nodes", [])
    if not nodes:
        return ""
    compiled_parts = ["=== AI TEMSİLCİ SENARYO VE DAVRANIŞ AKIŞ KURALLARI ==="]
    greeting_nodes = [n for n in nodes if n.get("type") == "greeting"]
    if greeting_nodes:
        g_text = greeting_nodes[0].get("data", {}).get("text", "")
        if g_text:
            compiled_parts.append(f"• KARŞILAMA VE AÇILIŞ: Görüşme başladığında doğrudan şu cümle ile başla: '{g_text}'")
    dialogue_nodes = [n for n in nodes if n.get("type") == "dialogue"]
    if dialogue_nodes:
        compiled_parts.append("\n• KONUŞMA REHBERİ VE CEVAP ŞABLONLARI:")
        for idx, dn in enumerate(dialogue_nodes, 1):
            title = dn.get("title", f"Adım {idx}")
            script = dn.get("data", {}).get("script", "")
            if script:
                compiled_parts.append(f"  - [{title}]: {script}")
    intent_nodes = [n for n in nodes if n.get("type") == "intent_branch"]
    if intent_nodes:
        conns_list = scenario_flow.get("connections", []) or []
        node_by_id = {str(n.get("id")): n for n in nodes if isinstance(n, dict) and n.get("id")}
        compiled_parts.append("\n• MÜŞTERİ NİYETİNE GÖRE DALLANMA VE YÖNLENDİRME:")
        for in_node in intent_nodes:
            in_id = str(in_node.get("id") or "")
            intents = in_node.get("data", {}).get("intents", [])
            for idx_i, intent in enumerate(intents):
                lbl = intent.get("label", "")
                if not lbl:
                    continue
                p_key = intent.get("key") or f"intent_{idx_i}"
                matched_conn = next(
                    (c for c in conns_list if str(c.get("fromNode")) == in_id and str(c.get("fromPort") or "") == str(p_key)),
                    None,
                )
                target_nd = node_by_id.get(str(matched_conn.get("toNode"))) if matched_conn else None
                if target_nd:
                    t_title = target_nd.get("title") or target_nd.get("type")
                    t_type = target_nd.get("type")
                    if t_type == "transfer":
                        t_num = (target_nd.get("data") or {}).get("target") or "200"
                        compiled_parts.append(f"  - Eğer '{lbl}': [{t_title}] adımına geç ve çağrıyı '{t_num}' hedefine aktar ('[ACTION: TRANSFER:{t_num}]').")
                    elif t_type == "hangup":
                        compiled_parts.append(f"  - Eğer '{lbl}': [{t_title}] adımına geç, vedalaş ve çağrıyı sonlandır ('[ACTION: HANGUP]').")
                    else:
                        compiled_parts.append(f"  - Eğer '{lbl}': [{t_title}] adımına geç ve ilgili yönergeyi uygula.")
                else:
                    compiled_parts.append(f"  - Eğer {lbl}: Bu senaryo adımına uygun rehberliği takip et.")
    dir_nodes = [n for n in nodes if n.get("type") == "directory_lookup"]
    _fb_type_labels = {
        "extension": "Dahili",
        "queue": "ACD Kuyruk",
        "ring_group": "Çalma Grubu",
        "ai_agent": "AI Temsilci",
        "ivr": "IVR / Çağrı Akışı",
        "custom": "Harici / GSM",
        "hangup": "Çağrıyı Sonlandır",
    }
    for dn in dir_nodes:
        dd = dn.get("data", {}) or {}
        inc_users = dd.get("include_users", True) is not False
        inc_queues = dd.get("include_queues", True) is not False
        inc_rgs = dd.get("include_ring_groups", True) is not False
        inc_ais = dd.get("include_ai_agents", True) is not False
        scope_names = []
        if inc_users:
            scope_names.append("personel/dahili")
        if inc_queues:
            scope_names.append("kuyruk/birim")
        if inc_rgs:
            scope_names.append("çalma grubu")
        if inc_ais:
            scope_names.append("diğer AI temsilciler")
        scope_str = ", ".join(scope_names) if scope_names else "personel/dahili"

        announcement = str(dd.get("announcement") or "Sizi aradığınız kişi veya birime yönlendiriyorum, lütfen hatta kalınız.").strip()
        try:
            max_retries = max(1, min(5, int(dd.get("max_retries") or 3)))
        except Exception:
            max_retries = 3
        not_found_msg = str(
            dd.get("not_found_message")
            or "Üzgünüm, belirttiğiniz kişi veya birimi sistem rehberimizde bulamadım. İsmi veya birim adını tekrar paylaşabilir misiniz?"
        ).strip()
        fb_type = str(dd.get("fallback_type") or "extension").strip().lower()
        fb_target = str(dd.get("fallback_target") or ("1000" if fb_type == "extension" else "")).strip()
        fb_name = str(dd.get("fallback_name") or fb_target or "Varsayılan Hedef").strip()
        fb_label = _fb_type_labels.get(fb_type, "Dahili")
        fb_ann = str(
            dd.get("fallback_announcement")
            or (
                "Aradığınız kişi veya birimi rehberde bulamadım, iyi günler dilerim."
                if fb_type == "hangup"
                else "Aradığınız kişi veya birimi rehberde bulamadım, sizi ilgili birimimize aktarıyorum."
            )
        ).strip()
        compiled_parts.append(f"\n• İSİMLE AKILLI REHBER TRANSFERİ (AKTİF — KAPSAM: {scope_str.upper()}):")
        compiled_parts.append(f"  - Arayan kişi belirli bir {scope_str} adını söylediğinde (ör. 'Anıl Acar', 'Muhasebe', 'Teknik Destek'):")
        compiled_parts.append("    1. YALNIZCA Sistem Rehberindeki gerçek kayıtlarla eşleştir (listede olmayan kişi, birim veya AI temsilciyi kesinlikle uydurma).")
        compiled_parts.append(
            f"    2. Hedef rehberde TEK KAYIT olarak BULUNURSA: Eğer senaryoda aktarma öncesi KVKK/onay veya başka bir soru zorunluluğu varsa ÖNCE o soruyu sor ve müşterinin yanıtını bekle (o turda transfer etiketi YAZMA). "
            f"Tüm ön onaylar tamamsa müşteriye YALNIZCA TEK VE KISA BİR CÜMLE ile '{announcement}' (birim/kuyruk/AI için birim adını belirterek) de ve hemen şu eylemi tetikle: "
            f"Dahili/Kuyruk/Çalma Grubu için '[ACTION: TRANSFER:<HEDEF_NO>]' (örn: '[ACTION: TRANSFER:1000]' veya '[ACTION: TRANSFER:600]'); "
            f"AI Temsilci için '[ACTION: TRANSFER_AI:<AI_ID>]' (örn: '[ACTION: TRANSFER_AI:agent-support]'). "
            f"Aynı yanıtta 'hemen yönlendiriyorum... sizi ... yönlendiriyorum' şeklinde iki kez aktarma cümlesi KESİNLİKLE KURMA!"
        )
        compiled_parts.append("    2b. ADAŞ / AYNI İSİMDE BİRDEN FAZLA KAYIT VARSA: Rehberde aynı isim/soyisimde birden fazla kişi varsa (ör. iki farklı 'Anıl Acar') KESİNLİKLE tahmini birine aktarma yapma ve o turda '[ACTION: TRANSFER]' YAZMA! Departman, lokasyon veya dahili numarası farkını belirterek hangisiyle görüşmek istediğini kibarca sor; müşteri seçimini yaptıktan SONRAKİ turda doğru hedefe aktar.")
        compiled_parts.append(f"    3. Aranan kişi veya birim rehberde BULUNAMAZSA (KRİTİK KURAL — DOĞRUDAN YEDEK HEDEFE AKTARMA!):")
        compiled_parts.append(f"       - Arayana toplam {max_retries} kez deneme hakkı tanı. İlk başarısızlıkta KESİNLİKLE yedek hedefe aktarma yapma ve [ACTION: TRANSFER] / [ACTION: TRANSFER_AI] / [ACTION: HANGUP] etiketi KULLANMA.")
        compiled_parts.append(f"       - 1. ile {max(1, max_retries - 1)}. başarısız denemeler arasında kaydı bulamadığını açıkça belirt: '{not_found_msg}' ve kişi veya birim adını tekrar sor.")
        compiled_parts.append("       - Arayan yeni bir isim veya birim söylediğinde tekrar rehberden kontrol et; bulunursa hemen o hedefe aktar.")
        if fb_type == "hangup":
            compiled_parts.append(f"       - YALNIZCA art arda {max_retries} kez aranan hedef rehberde bulunamadığında: '{fb_ann}' diyerek vedalaş ve çağrıyı sonlandır ('[ACTION: HANGUP]').")
        elif fb_type == "ivr":
            compiled_parts.append(f"       - YALNIZCA art arda {max_retries} kez aranan hedef rehberde bulunamadığında: '{fb_ann}' de ve çağrıyı varsayılan IVR / Çağrı Akışı hedefine ({fb_name}) yönlendir ('[ACTION: TRANSFER_IVR:{fb_target}]').")
        elif fb_type == "ai_agent":
            compiled_parts.append(f"       - YALNIZCA art arda {max_retries} kez aranan hedef rehberde bulunamadığında: '{fb_ann}' de ve çağrıyı varsayılan AI Temsilci hedefine ({fb_name}) aktar ('[ACTION: TRANSFER_AI:{fb_target}]').")
        else:
            compiled_parts.append(f"       - YALNIZCA art arda {max_retries} kez aranan hedef rehberde bulunamadığında: '{fb_ann}' de ve çağrıyı varsayılan {fb_label} hedefine ({fb_name}) aktar ('[ACTION: TRANSFER:{fb_target}]').")
    kvkk_nodes = [n for n in nodes if n.get("type") == "kvkk"]
    for kn in kvkk_nodes:
        c_text = kn.get("data", {}).get("consent_text", "")
        if c_text:
            compiled_parts.append(
                f"\n• KVKK & KİŞİSEL VERİ ONAYI (BEKLEME ZORUNLULUĞU): İşlem veya transfer öncesinde müşteriye açıkça sor: '{c_text}' "
                f"ve SÖZÜ MÜŞTERİYE BIRAKARAK YANITINI BEKLE. Bu soruyu sorduğun konuşma turunda KESİNLİKLE '[ACTION: TRANSFER:...]', "
                f"'[ACTION: TRANSFER_IVR:...]' veya '[ACTION: HANGUP]' etiketi YAZMA ve aktarma yapma! "
                f"Müşteri 'Evet / Onaylıyorum / Kabul ediyorum' şeklinde sözlü onay verdikten SONRAKİ konuşma turunda aktarma veya sonraki adıma geç. "
                f"Müşteri onay vermezse işlemi/aktarmayı başlatma."
            )
    form_nodes = [n for n in nodes if n.get("type") == "form_capture"]
    for fn in form_nodes:
        fields = fn.get("data", {}).get("fields", [])
        if fields:
            fields_str = ", ".join([str(f) for f in fields])
            compiled_parts.append(
                f"\n• BİLGİ TOPLAMA VE FORM DOLDURMA: Müşteriden sırasıyla şu bilgileri kibarca tek tek iste, teyit et ve eksiksiz kaydet: {fields_str}."
            )
    email_nodes = [n for n in nodes if n.get("type") == "send_email"]
    for en in email_nodes:
        ed = en.get("data", {}) or {}
        to_em = str(ed.get("to_email") or "").strip()
        ann = str(ed.get("announcement") or "Bilgilerinizi ilgili ekibimize e-posta ile ilettim, en kısa sürede size dönüş yapılacaktır.").strip()
        compiled_parts.append(
            f"\n• E-POSTA GÖNDERİMİ (SESSİZ ARKA PLAN ARACI): Müşteriden gerekli tüm bilgileri topladıktan sonra "
            f"e-posta içeriğini, topladığın bilgileri veya alıcı e-posta adresini müşteriye KESİNLİKLE TEKRAR OKUMA. "
            f"Müşteriye yalnızca şu kısa cümleyi söyle: '{ann}' ve aynı yanıtın en sonuna sessizce şu etiketi ekle: "
            f'[ACTION: TOOL_CALL name="eposta_gonder"] '
            f"(Sistem görüşme dökümündeki tüm bilgileri arka planda otomatik derleyip '{to_em or 'ilgili ekibe'}' adresine e-posta olarak gönderecektir)."
        )
    transfer_nodes = [n for n in nodes if n.get("type") == "transfer"]
    for tn in transfer_nodes:
        target = tn.get("data", {}).get("target", "200")
        announcement = tn.get("data", {}).get("announcement", "Aktarılıyor...")
        compiled_parts.append(f"\n• ARAMA TRANSFERİ: Müşteri temsilciye bağlanmak istediğinde veya çözülemeyen bir konuda önce '{announcement}' de ve hemen '[ACTION: TRANSFER:{target}]' tetikle. Transfer Hedefi: {target}")
    hangup_nodes = [n for n in nodes if n.get("type") == "hangup"]
    for hn in hangup_nodes:
        farewell = hn.get("data", {}).get("farewell", "İyi günler dileriz.")
        compiled_parts.append(f"\n• ÇAĞRI KAPATMA: Görüşme tamamlandığında '{farewell}' de ve hemen '[ACTION: HANGUP]' tetikle.")
    return "\n".join(compiled_parts)


async def get_active_rules_list(tenant_id: str = "tenant-default") -> list:
    """
    Fetches active rules from both PostgreSQL Rule table and settings.json fallback,
    strictly isolated by `tenant_id`, returning a deduplicated list of dicts.
    """
    collected = []
    seen_keys = set()
    tid_s = str(tenant_id or "tenant-default").strip() or "tenant-default"
    is_def_tid = tid_s in ("tenant-default", "default")

    # 1. Fetch from PostgreSQL / SQLite database
    try:
        async with AsyncSessionLocal() as session:
            stmt = select(Rule).where(Rule.is_active == True)
            if tid_s not in ("all", "global"):
                if is_def_tid:
                    stmt = stmt.where((Rule.tenant_id.in_(["tenant-default", "default"])) | (Rule.tenant_id.is_(None)))
                else:
                    stmt = stmt.where(Rule.tenant_id == tid_s)
            stmt = stmt.order_by(Rule.id.asc())
            result = await session.execute(stmt)
            db_rules = result.scalars().all()
            for r in db_rules:
                item = {
                    "id": r.id,
                    "rule_type": (r.rule_type or "faq").strip(),
                    "trigger_keyword": (r.trigger_keyword or "").strip(),
                    "response_text": (r.response_text or "").strip(),
                    "action_to_trigger": (r.action_to_trigger or "").strip(),
                    "is_active": bool(r.is_active) if r.is_active is not None else True
                }
                dedup_key = (item["rule_type"], item["trigger_keyword"].lower(), item["response_text"].lower(), item["action_to_trigger"])
                if dedup_key not in seen_keys:
                    seen_keys.add(dedup_key)
                    collected.append(item)
    except Exception as e:
        print(f"[Prompt Manager] DB Rule okuma hatasi: {e}")

    # 2. Merge any active rules from settings.json fallback (tenant-isolated)
    try:
        s_data = _load_settings_json()
        for sr in s_data.get("rules", []):
            if not isinstance(sr, dict) or not sr.get("is_active", True):
                continue
            sr_tid = str(sr.get("tenant_id") or "tenant-default").strip()
            if tid_s not in ("all", "global"):
                if is_def_tid and sr_tid not in ("tenant-default", "default", ""):
                    continue
                if not is_def_tid and sr_tid != tid_s:
                    continue
            item = {
                "id": sr.get("id"),
                "rule_type": (sr.get("rule_type") or "faq").strip(),
                "trigger_keyword": (sr.get("trigger_keyword") or "").strip(),
                "response_text": (sr.get("response_text") or "").strip(),
                "action_to_trigger": (sr.get("action_to_trigger") or "").strip(),
                "is_active": True
            }
            dedup_key = (item["rule_type"], item["trigger_keyword"].lower(), item["response_text"].lower(), item["action_to_trigger"])
            if dedup_key not in seen_keys:
                seen_keys.add(dedup_key)
                collected.append(item)
    except Exception as e:
        print(f"[Prompt Manager] settings.json Rule okuma hatasi: {e}")

    return collected


def build_mandatory_rules_block(rules: list, agent: dict = None) -> str:
    """
    Formats visual scenario instructions and Rule Editor rules (FAQ, Prompt, Routing)
    into a high-priority instruction block that overrides generic 'bilmiyorum' responses.
    """
    blocks = []

    # 1. Agent Scenario Flow (from Visual Scenario Editor)
    if agent and isinstance(agent, dict):
        s_flow = agent.get("scenario_flow")
        scenario_inst = ""
        if isinstance(s_flow, dict) and s_flow.get("nodes"):
            scenario_inst = _compile_scenario_flow(s_flow)
        if not scenario_inst:
            scenario_inst = (agent.get("compiled_scenario_instruction") or "").strip()
        if scenario_inst:
            blocks.append(f"\n{scenario_inst}\n")

    # 2. Rules from Kural & Senaryo Editörü
    if rules:
        faqs = []
        routings = []
        custom_prompts = []

        for rule in rules:
            r_type = rule.get("rule_type")
            kw = rule.get("trigger_keyword", "")
            resp = rule.get("response_text", "")
            act = rule.get("action_to_trigger", "")

            if r_type == "prompt" and resp:
                custom_prompts.append(f"• {resp}")
            elif r_type == "faq" and kw and resp:
                faqs.append(f"• [Soru / Anahtar Kelime / Konu]: \"{kw}\"\n  -> [VERİLECEK KESİN CEVAP]: {resp}")
            elif r_type == "routing" and kw and act:
                if act == "transfer_to_human":
                    routings.append(
                        f"• Müşteri \"{kw}\" konusundan bahsettiğinde veya bu talebi ilettiğinde: "
                        f"Müşteriye kibarca canlı müşteri temsilcisine aktardığını söyle ve yanıtının sonuna '[ACTION: TRANSFER]' ekle."
                    )
                elif act == "book_appointment":
                    routings.append(
                        f"• Müşteri \"{kw}\" konusundan bahsettiğinde: "
                        f"Müşteriden Ad Soyad, Telefon, Tarih ve Saat bilgilerini isteyerek randevu kaydı oluştur "
                        f"('[ACTION: TOOL_CALL name=\"randevu_olustur\" date=\"YYYY-MM-DD\" time=\"HH:MM\" customer_name=\"...\"]')."
                    )
                else:
                    routings.append(f"• Konu: \"{kw}\" -> Aksiyon: {act}")

        if custom_prompts:
            blocks.append(
                "\n=== YÖNETİCİ TARAFINDAN TANIMLANAN ZORUNLU KARAKTER, DAVRANIŞ VE SENARYO KURALLARI ===\n"
                "Aşağıdaki talimatlar Kural ve Senaryo Editörü üzerinden tanımlanmıştır. Bu kurallara harfiyen uymak ZORUNDASIN:\n"
                + "\n".join(custom_prompts) + "\n"
            )

        if faqs:
            blocks.append(
                "\n=== ZORUNLU SORU-CEVAP (FAQ) VE KESİN BİLGİ KURAL TABANI (EN YÜKSEK ÖNCELİK) ===\n"
                "ÇOK ÖNEMLİ KESİN TALİMAT: Müşteri aşağıdaki anahtar kelimeleri, soruları, konuları veya bunlarla aynı/benzer anlama gelen ifadeleri sorduğunda "
                "KESİNLİKLE 'bilmiyorum', 'bu konuda bilgim yok' veya 'sistemde göremiyorum' DEME! "
                "Doğrudan aşağıda ilgili sorunun karşısında yer alan [VERİLECEK KESİN CEVAP] bilgisini esas alarak Türkçe, doğal ve net bir şekilde yanıtla:\n\n"
                + "\n\n".join(faqs) + "\n"
            )

        if routings:
            blocks.append(
                "\n=== ZORUNLU ÖZEL YÖNLENDİRME VE AKSİYON KURALLARI ===\n"
                + "\n".join(routings) + "\n"
            )

    return "\n".join(blocks)


async def compile_system_prompt(agent: dict = None) -> str:
    """
    Fetches active rules, FAQ, and scenario flow from the database and settings,
    and compiles them into a single system instruction string.
    """
    # Türkiye saatine göre dinamik vedalaşma mesajı belirleme (UTC+3)
    tz_turkey = timezone(timedelta(hours=3))
    now_tr = datetime.now(timezone.utc).astimezone(tz_turkey)
    hour = now_tr.hour

    if 5 <= hour < 12:
        time_farewell = "iyi günler dilerim"
    elif 12 <= hour < 18:
        time_farewell = "iyi günler dilerim"
    elif 18 <= hour < 22:
        time_farewell = "iyi akşamlar dilerim"
    else:
        time_farewell = "iyi geceler dilerim"

    effective_greeting, effective_farewell = resolve_effective_agent_greeting_and_farewell(agent)

    if agent and agent.get("system_instruction"):
        base_prompt = agent["system_instruction"]
        role_title = agent.get("role_title", "")
        if role_title:
            base_prompt = f"[TEMSİLCİ UNVANI / GÖREVİ: {role_title}]\n" + base_prompt

        if effective_greeting:
            base_prompt += f"\n\nÖNEMLİ: Müşteri telefonu açıp ilk sinyali/sesi ('Merhaba' vb.) gönderdiğinde, İLK CÜMLE OLARAK tam olarak şu şekilde yanıt ver: '{effective_greeting}'"

        if effective_farewell:
            base_prompt += f"\n\n[KAPANIŞ VE VEDALAŞMA CÜMLESİ]: Görüşme tamamlandığında ve vedalaşırken şu kapanış ifadesini kullan: '{effective_farewell}'"

        tone = agent.get("tone", "normal")
        tone_map = {
            "normal": "Kibar, profesyonel, net ve yardımsever bir konuşma üslubu kullan.",
            "calm": "Çok sakin, sabırlı, yavaş tempoda, yapıcı ve rahatlatıcı bir konuşma üslubu kullan.",
            "attractive": "Enerjik, neşeli, çekici, canlı ve samimi bir konuşma üslubu kullan.",
            "firm": "Ciddi, net, kararlı, kısa ve sonuç odaklı bir üslup kullan."
        }
        tone_instruction = tone_map.get(tone, tone_map["normal"])
        base_prompt += f"\n\n[KONUŞMA ÜSLUBU VE TONU]: {tone_instruction}"

        speaking_rate = float(agent.get("speaking_rate", 1.0) or 1.0)
        if speaking_rate < 0.92:
            base_prompt += "\n[KONUŞMA HIZI]: Normalden daha yavaş, tane tane ve anlaşılır bir tempoda konuş."
        elif speaking_rate > 1.08:
            base_prompt += "\n[KONUŞMA HIZI]: Dinamik, seri ve akıcı bir tempoda konuş."
    else:
        base_prompt = DEFAULT_SYSTEM_PROMPT.replace("{time_farewell}", time_farewell)
        if effective_greeting:
            base_prompt += f"\n\nÖNEMLİ: Müşteri telefonu açıp ilk sinyali/sesi ('Merhaba' vb.) gönderdiğinde, İLK CÜMLE OLARAK tam olarak şu şekilde yanıt ver: '{effective_greeting}'"
        if effective_farewell:
            base_prompt += f"\n\n[KAPANIŞ VE VEDALAŞMA CÜMLESİ]: Görüşme tamamlandığında ve vedalaşırken şu kapanış ifadesini kullan: '{effective_farewell}'"

    prompt = base_prompt

    # Human Conversational Realism & Verbal Fillers (Configurable per Agent)
    human_fillers_enabled = True if not agent else agent.get("human_fillers_enabled", True)
    backchannel_enabled = True if not agent else agent.get("backchannel_enabled", True)
    allow_directory_transfer = True if not agent else agent.get("allow_directory_transfer", True)

    if human_fillers_enabled:
        human_realism_prompt = """

[DOĞAL İNSAN KONUŞMA VE GERÇEKÇİLİK KURALLARI]:
- Yapay zeka gibi kusursuz, soğuk veya kalıplaşmış yanıtlar verme. Tıpkı canlı bir insan müşteri temsilcisi gibi doğal konuş.
- Cümle başlarında ve geçişlerde insanlara özgü doğal ifadeler kullan (Örnekler: 'Tabii, hemen bilgi vereyim...', 'Memnuniyetle paylaşayım...', 'Şöyle ki...').
- Müşteri bir soru sorduğunda cevabı geciktirmeden, aynı konuşma turu içinde net ve eksiksiz olarak ver.
- Duraksamak istediğin veya nefes alacağın yerlere '...' (üç nokta) koy. Bu sayede ses motoru gerçekçi insan nefes arası verecektir.
"""
        prompt += human_realism_prompt

    if backchannel_enabled:
        prompt += "\n[AKTİF DİNLEME VE ONAYLAMA (BACKCHANNELING)]: Müşterinin söylediklerini dikkatle dinlediğini hissettirmek için yanıtlarına doğal onaylama ifadeleriyle ('Anlıyorum', 'Tabii ki', 'Çok haklısınız', 'Memnuniyetle') başla.\n"

    try:
        eff_tid = str((agent or {}).get("tenant_id") or "tenant-default").strip() or "tenant-default"
        is_def_tid = eff_tid in ("tenant-default", "default")
        active_rules = await get_active_rules_list(tenant_id=eff_tid)
        rules_block = build_mandatory_rules_block(active_rules, agent)
        if rules_block:
            prompt += "\n" + rules_block
            print(f"[Prompt Manager] {len(active_rules)} aktif kural ve senaryo talimatı sisteme işlendi (tenant={eff_tid}).")

        # Inject active system users directory strictly scoped to this tenant (with department & location for duplicate-name disambiguation)
        if allow_directory_transfer:
            try:
                s_data_all = _load_settings_json()
                try:
                    from backend.main import settings_db as _live_sdb
                    if isinstance(_live_sdb, dict) and _live_sdb:
                        s_data_all = _live_sdb
                except Exception:
                    pass
                dept_map = {
                    str(d.get("id")).strip(): str(d.get("name")).strip()
                    for d in (s_data_all.get("departments") or [])
                    if isinstance(d, dict) and d.get("id") and d.get("name")
                }
                loc_map = {
                    str(lc.get("id")).strip(): str(lc.get("name")).strip()
                    for lc in (s_data_all.get("locations") or [])
                    if isinstance(lc, dict) and lc.get("id") and lc.get("name")
                }

                # Resolve directory_lookup scope flags (default all enabled for full smart directory)
                has_dir_node = False
                dir_node_data = {}
                current_agent_id = ""
                if isinstance(agent, dict):
                    current_agent_id = str(agent.get("id") or "").strip()
                    _sf_d = agent.get("scenario_flow") or {}
                    for _dn_it in (_sf_d.get("nodes") or []):
                        if isinstance(_dn_it, dict) and _dn_it.get("type") == "directory_lookup":
                            has_dir_node = True
                            dir_node_data = _dn_it.get("data") or {}
                            break

                inc_users = dir_node_data.get("include_users", True) is not False
                inc_queues = dir_node_data.get("include_queues", True) is not False
                inc_rgs = dir_node_data.get("include_ring_groups", True) is not False
                inc_ais = dir_node_data.get("include_ai_agents", True) is not False

                def _tid_ok(rec_tid: str) -> bool:
                    rt = str(rec_tid or "tenant-default").strip()
                    if eff_tid in ("all", "global"):
                        return True
                    if is_def_tid:
                        return rt in ("tenant-default", "default", "")
                    return rt == eff_tid

                user_list = []
                if inc_users:
                    try:
                        from backend.database.models import SystemUser
                        async with AsyncSessionLocal() as session:
                            stmt = select(SystemUser).where(SystemUser.is_active == True)
                            if eff_tid not in ("all", "global"):
                                if is_def_tid:
                                    stmt = stmt.where((SystemUser.tenant_id.in_(["tenant-default", "default"])) | (SystemUser.tenant_id.is_(None)))
                                else:
                                    stmt = stmt.where(SystemUser.tenant_id == eff_tid)
                            res = await session.execute(stmt)
                            db_users = res.scalars().all()
                            if db_users:
                                for u in db_users:
                                    ext_s = str(getattr(u, "extension", "") or "").strip()
                                    fn_s = str(getattr(u, "full_name", "") or "").strip()
                                    if fn_s and ext_s and any(ch.isdigit() for ch in ext_s):
                                        d_id = str(getattr(u, "department_id", "") or "").strip()
                                        l_id = str(getattr(u, "location_id", "") or "").strip()
                                        user_list.append({
                                            "full_name": fn_s,
                                            "extension": ext_s,
                                            "role": u.role,
                                            "department": dept_map.get(d_id, ""),
                                            "location": loc_map.get(l_id, ""),
                                        })
                    except Exception:
                        pass

                    if not user_list:
                        for u in s_data_all.get("users", []):
                            if not u.get("is_active", True):
                                continue
                            if not _tid_ok(u.get("tenant_id")):
                                continue
                            ext_s = str(u.get("extension") or "").strip()
                            fn_s = str(u.get("full_name") or u.get("name") or "").strip()
                            if fn_s and ext_s and any(ch.isdigit() for ch in ext_s):
                                d_id = str(u.get("department_id") or "").strip()
                                l_id = str(u.get("location_id") or "").strip()
                                user_list.append({
                                    "full_name": fn_s,
                                    "extension": ext_s,
                                    "role": u.get("role"),
                                    "department": str(u.get("department_name") or dept_map.get(d_id, "") or "").strip(),
                                    "location": str(u.get("location_name") or loc_map.get(l_id, "") or "").strip(),
                                })

                # Load ACD Queues (tenant-isolated)
                queue_list = []
                if inc_queues:
                    seen_q_exts = set()
                    try:
                        from backend.database.models import PBXQueue
                        async with AsyncSessionLocal() as session:
                            q_stmt = select(PBXQueue)
                            if eff_tid not in ("all", "global"):
                                if is_def_tid:
                                    q_stmt = q_stmt.where((PBXQueue.tenant_id.in_(["tenant-default", "default"])) | (PBXQueue.tenant_id.is_(None)))
                                else:
                                    q_stmt = q_stmt.where(PBXQueue.tenant_id == eff_tid)
                            q_res = await session.execute(q_stmt)
                            for q_obj in q_res.scalars().all():
                                q_ext = str(getattr(q_obj, "extension", "") or "").strip()
                                q_name = str(getattr(q_obj, "name", "") or "").strip()
                                if q_name and q_ext and q_ext not in seen_q_exts:
                                    seen_q_exts.add(q_ext)
                                    queue_list.append({
                                        "name": q_name,
                                        "extension": q_ext,
                                        "strategy": str(getattr(q_obj, "strategy", "") or "").strip(),
                                    })
                    except Exception:
                        pass
                    for q_raw in (s_data_all.get("pbx_queues") or s_data_all.get("queues") or []):
                        if not isinstance(q_raw, dict) or q_raw.get("is_active") is False:
                            continue
                        if not _tid_ok(q_raw.get("tenant_id")):
                            continue
                        q_ext = str(q_raw.get("extension") or "").strip()
                        q_name = str(q_raw.get("name") or "").strip()
                        if q_name and q_ext and q_ext not in seen_q_exts:
                            seen_q_exts.add(q_ext)
                            queue_list.append({
                                "name": q_name,
                                "extension": q_ext,
                                "strategy": str(q_raw.get("strategy") or "").strip(),
                            })

                # Load Ring Groups (tenant-isolated)
                rg_list = []
                if inc_rgs:
                    seen_rg_exts = set()
                    for rg_raw in (s_data_all.get("ring_groups") or []):
                        if not isinstance(rg_raw, dict) or rg_raw.get("enabled") is False or rg_raw.get("is_active") is False:
                            continue
                        if not _tid_ok(rg_raw.get("tenant_id")):
                            continue
                        rg_ext = str(rg_raw.get("extension") or "").strip()
                        rg_name = str(rg_raw.get("name") or "").strip()
                        if rg_name and rg_ext and rg_ext not in seen_rg_exts:
                            seen_rg_exts.add(rg_ext)
                            rg_list.append({
                                "name": rg_name,
                                "extension": rg_ext,
                                "description": str(rg_raw.get("description") or "").strip(),
                            })

                # Load Peer AI Agents (tenant-isolated, strictly excluding self to prevent loops)
                ai_list = []
                if inc_ais:
                    seen_ai_ids = set()
                    for ag_raw in (s_data_all.get("ai_agents") or []):
                        if not isinstance(ag_raw, dict) or ag_raw.get("is_active") is False:
                            continue
                        if not _tid_ok(ag_raw.get("tenant_id")):
                            continue
                        ag_id = str(ag_raw.get("id") or "").strip()
                        ag_name = str(ag_raw.get("name") or "").strip()
                        if not ag_id or not ag_name or ag_id == current_agent_id or ag_id in seen_ai_ids:
                            continue
                        seen_ai_ids.add(ag_id)
                        ag_role = str(ag_raw.get("role") or ag_raw.get("description") or "").strip()[:120]
                        ai_list.append({
                            "id": ag_id,
                            "name": ag_name,
                            "role": ag_role,
                        })

                if user_list or queue_list or rg_list or ai_list:
                    name_groups = {}
                    for u in user_list:
                        k_nm = " ".join(str(u.get("full_name") or "").lower().split())
                        name_groups.setdefault(k_nm, []).append(u)

                    dir_prompt = "\n\n--- SİSTEM DAHİLİ, BİRİM VE AI TEMSİLCİ REHBERİ (İSİMLE TRANSFER) ---\n"
                    dir_prompt += "Arayan kişi bir personelin adını/soyadını veya bir departman/kuyruk/çalma grubu/AI temsilci birimini söylediğinde aşağıdaki rehberden doğru hedefi bul:\n\n"

                    if user_list:
                        dir_prompt += "PERSONEL / DAHİLİLER (Aktarım etiketi: [ACTION: TRANSFER:<DAHILI_NO>]):\n"
                        for u in user_list:
                            fname = u.get("full_name")
                            ext = u.get("extension")
                            role = u.get("role", "temsilci")
                            dept = u.get("department") or ""
                            loc = u.get("location") or ""
                            meta_parts = []
                            if dept:
                                meta_parts.append(f"Departman: {dept}")
                            if loc:
                                meta_parts.append(f"Lokasyon: {loc}")
                            if role:
                                meta_parts.append(f"Görev: {role}")
                            k_nm = " ".join(str(fname or "").lower().split())
                            dup_tag = " [AYNI İSİMDE BİRDEN FAZLA KİŞİ]" if len(name_groups.get(k_nm, [])) > 1 else ""
                            if fname and ext:
                                dir_prompt += f"• {fname} -> Dahili: {ext} ({', '.join(meta_parts)}){dup_tag}\n"

                    if queue_list:
                        dir_prompt += "\nACD KUYRUKLARI / DEPARTMAN BİRİMLERİ (Aktarım etiketi: [ACTION: TRANSFER:<KUYRUK_NO>]):\n"
                        for q_it in queue_list:
                            dir_prompt += f"• [Kuyruk] {q_it['name']} -> Hedef: {q_it['extension']}\n"

                    if rg_list:
                        dir_prompt += "\nÇALMA GRUPLARI / EKİPLER (Aktarım etiketi: [ACTION: TRANSFER:<GRUP_NO>]):\n"
                        for rg_it in rg_list:
                            desc_part = f" ({rg_it['description']})" if rg_it.get("description") else ""
                            dir_prompt += f"• [Çalma Grubu] {rg_it['name']} -> Hedef: {rg_it['extension']}{desc_part}\n"

                    if ai_list:
                        dir_prompt += "\nDİĞER AI TEMSİLCİLER / UZMAN ASİSTANLAR (Aktarım etiketi: [ACTION: TRANSFER_AI:<AI_ID>]):\n"
                        for ai_it in ai_list:
                            role_part = f" ({ai_it['role']})" if ai_it.get("role") else ""
                            dir_prompt += f"• [AI Temsilci] {ai_it['name']} -> AI_ID: {ai_it['id']}{role_part}\n"

                    # Pre-compute exact differentiating attribute for duplicate-name groups so AI asks ONCE with the right question
                    dup_guidance_lines = []
                    for k_nm, grp in name_groups.items():
                        if len(grp) < 2:
                            continue
                        disp_nm = grp[0].get("full_name") or k_nm
                        depts = [str(x.get("department") or "").strip() for x in grp]
                        locs = [str(x.get("location") or "").strip() for x in grp]
                        non_empty_depts = [d for d in depts if d]
                        non_empty_locs = [l for l in locs if l]
                        if len(non_empty_depts) == len(grp) and len({d.lower() for d in non_empty_depts}) == len(grp):
                            opts = " / ".join(f"{x.get('department')} (Dahili {x.get('extension')})" for x in grp)
                            dup_guidance_lines.append(
                                f"- '{disp_nm}' adında {len(grp)} kişi var ({opts}). Departmanları FARKLI olduğu için doğrudan departman seçeneklerini sor."
                            )
                        elif len(non_empty_locs) == len(grp) and len({l.lower() for l in non_empty_locs}) == len(grp):
                            opts = " / ".join(f"{x.get('location')} (Dahili {x.get('extension')})" for x in grp)
                            dup_guidance_lines.append(
                                f"- '{disp_nm}' adında {len(grp)} kişi var ({opts}). Lokasyonları FARKLI olduğu için doğrudan lokasyon seçeneklerini sor."
                            )
                        elif len({(d.lower(), l.lower()) for d, l in zip(depts, locs) if d or l}) == len(grp):
                            opts = " / ".join(
                                f"{' - '.join(p for p in [x.get('department'), x.get('location')] if p)} (Dahili {x.get('extension')})"
                                for x in grp
                            )
                            dup_guidance_lines.append(
                                f"- '{disp_nm}' adında {len(grp)} kişi var ({opts}). İlk soruda doğrudan departman/lokasyon kombinasyonunu sor."
                            )
                        else:
                            same_dept_lbl = non_empty_depts[0] if (non_empty_depts and len({d.lower() for d in non_empty_depts}) == 1) else ""
                            ext_list_str = ", ".join(f"Dahili {x.get('extension')}" for x in grp)
                            dept_ctx = f" ({same_dept_lbl} departmanında)" if same_dept_lbl else ""
                            dup_guidance_lines.append(
                                f"- ⚠️ '{disp_nm}' adında AYNI departmanda/bilgide {len(grp)} kişi var{dept_ctx}: {ext_list_str}. "
                                f"Bu kişiler için KESİNLİKLE 'hangi departman?' diye SORMA (ikisi de aynı departmanda olduğu için boşa zaman kaybı olur)! "
                                f"İlk seferde TEK SORUDA doğrudan dahili numaralarını söyleyerek hangisini istediğini sor (Örn: \"{same_dept_lbl + ' departmanında ' if same_dept_lbl else ''}iki farklı {disp_nm} görünüyor: {ext_list_str}. Hangisine ulaşmak istiyorsunuz?\")."
                            )
                    if dup_guidance_lines:
                        dir_prompt += "\nADAŞ / AYNI İSİM AYRIŞTIRMA KURALLARI (TEK SORUDA NETLEŞTİR):\n" + "\n".join(dup_guidance_lines) + "\n"

                    dir_prompt += "\nTALİMAT:\n"
                    if has_dir_node:
                        dir_prompt += (
                            "1. Kişi, kuyruk, çalma grubu veya AI temsilci listede TEK KAYIT olarak VARSA: Yukarıdaki senaryo anonsunu YALNIZCA TEK VE KISA BİR CÜMLE ile söyle ve sonuna "
                            "Dahili/Kuyruk/Çalma Grubu için '[ACTION: TRANSFER:<HEDEF_NO>]', AI Temsilci için '[ACTION: TRANSFER_AI:<AI_ID>]' ekle. "
                            "Aynı yanıt içinde iki kez 'yönlendiriyorum / aktarıyorum' cümlesi KESİNLİKLE KURMA.\n"
                        )
                    else:
                        dir_prompt += (
                            "1. Kişi, kuyruk, çalma grubu veya AI temsilci listede TEK KAYIT olarak VARSA: Ön onay/KVKK sorusu varsa önce onu sorup yanıt bekle. "
                            "Onay gerekmiyorsa veya alındıysa YALNIZCA TEK VE KISA BİR CÜMLE ile 'Sizi [Hedef Adı] birimine/kişisine aktarıyorum, lütfen hatta kalınız.' de ve sonuna "
                            "Dahili/Kuyruk/Çalma Grubu için '[ACTION: TRANSFER:<HEDEF_NO>]', AI Temsilci için '[ACTION: TRANSFER_AI:<AI_ID>]' ekle.\n"
                        )
                    dir_prompt += "2. AYNI İSİMDE BİRDEN FAZLA KİŞİ VARSA (veya sadece ad söylenip birden fazla kişi eşleşiyorsa): KESİNLİKLE tahmini birine aktarma yapma ve o turda '[ACTION: TRANSFER]' YAZMA! Yukarıdaki ADAŞ AYRIŞTIRMA kuralına göre gerçekten farklı olan bilgiyi TEK SORUDA sor; müşteri seçtikten SONRAKİ turda işlem yap.\n"
                    dir_prompt += "3. Aranan kişi veya birim listede YOKSA: Kesinlikle uydurma hedefe veya hemen yedek hedefe bağlama! Önce bulamadığını söyleyip senaryodaki deneme hakkı kuralına göre tekrar sor; ancak deneme hakkı dolduğunda varsayılan hedefe yönlendir.\n"
                    prompt += dir_prompt
            except Exception as u_err:
                print(f"[Prompt Manager] Dahili rehber yükleme hatası: {u_err}")

    except Exception as e:
        print(f"[Prompt Manager] Kural derleme hatasi: {e}. Varsayilan prompt kullaniliyor.")

    return prompt.strip()

