import copy
import datetime
import json
import re
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

import httpx


# In-memory per-session chatbot execution state (keyed by session_id)
# Structure: {
#   "bot_id": str,
#   "current_node_id": Optional[str],
#   "awaiting_node_id": Optional[str],
#   "variables": dict,
#   "fallback_count": int,
#   "started_at": float,
#   "updated_at": float,
#   "completed": bool,
#   "csat_submitted": bool,
# }
_SESSION_FLOW_STATES: Dict[str, Dict[str, Any]] = {}


def _now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"


def _make_node_id(prefix: str = "node") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def _default_web_widget(brand_name: str = "Nornia Asistan") -> Dict[str, Any]:
    return {
        "enabled": True,
        "brand_name": brand_name,
        "subtitle": "Genellikle saniyeler içinde yanıt verir",
        "primary_color": "#4f46e5",
        "position": "right",
        "welcome_bubble": "Merhaba! Size nasıl yardımcı olabilirim?",
        "placeholder": "Mesajınızı yazın...",
        "allowed_domains": [],
    }


def _default_stats() -> Dict[str, Any]:
    return {
        "total_sessions": 0,
        "bot_resolved": 0,
        "handed_off": 0,
        "forms_collected": 0,
        "csat_sum": 0,
        "csat_count": 0,
        "total_turns": 0,
        "button_clicks": {},
        "channel_counts": {},
    }


def get_chatbot_templates() -> List[Dict[str, Any]]:
    """
    Ready-made turnkey enterprise chatbot templates so non-technical users
    can deploy a full Omnichannel Chatbot in 1 click.
    """
    return [
        {
            "template_id": "corporate_support_appointment",
            "name": "Kurumsal Müşteri Hizmetleri & Randevu Botu",
            "category": "Genel Kurumsal",
            "badge": "En Popüler",
            "description": "Müşterileri karşılar, butonlu menü sunar, soruları AI Bilgi Bankası (RAG) ile yanıtlar, randevu/geri arama formu toplar ve gerektiğinde canlı temsilciye aktarır.",
            "persona": "kurumsal",
            "channels": ["whatsapp", "webchat", "instagram", "telegram"],
            "nodes": [
                {
                    "id": "n_welcome",
                    "type": "greeting",
                    "title": "Karşılama Mesajı",
                    "text": "Merhaba! 👋 Kurumsal Dijital Asistanınıza hoş geldiniz. Size hızlıca yardımcı olabilmem için aşağıdaki seçeneklerden birini seçebilir veya sorunuzu yazabilirsiniz.",
                    "next_node_id": "n_main_menu",
                },
                {
                    "id": "n_main_menu",
                    "type": "menu",
                    "title": "Ana Menü",
                    "prompt": "Hangi konuda destek almak istersiniz?",
                    "options": [
                        {"id": "opt_info", "label": "Bilgi & Fiyat Al", "value": "bilgi", "keywords": ["fiyat", "bilgi", "hizmet", "ürün", "detay"], "next_node_id": "n_ai_rag"},
                        {"id": "opt_appt", "label": "Randevu / Geri Arama", "value": "randevu", "keywords": ["randevu", "arama", "görüşme", "teklif"], "next_node_id": "n_kvkk"},
                        {"id": "opt_agent", "label": "Canlı Temsilci", "value": "temsilci", "keywords": ["temsilci", "operatör", "insan", "canlı", "yetkili"], "next_node_id": "n_transfer"},
                    ],
                },
                {
                    "id": "n_ai_rag",
                    "type": "ai_rag",
                    "title": "AI Bilgi Bankası Yanıtı",
                    "system_prompt": "Şirket bilgi bankasındaki dökümanları kullanarak müşterinin fiyat, ürün ve hizmet sorularını net, kibar ve Türkçe yanıtla. Randevu isterse randevu alabileceğini belirt.",
                    "use_rag": True,
                    "handoff_keywords": ["temsilci", "canlı destek", "yetkili", "şikayet"],
                    "next_node_id": "n_csat",
                },
                {
                    "id": "n_kvkk",
                    "type": "kvkk",
                    "title": "KVKK İletişim Onayı",
                    "prompt": "Size dönüş yapabilmemiz için iletişim bilgilerinizin KVKK kapsamında işlenmesini onaylıyor musunuz?",
                    "approve_label": "Evet, Onaylıyorum",
                    "decline_label": "Hayır, Vazgeç",
                    "on_approve_node_id": "n_form_name",
                    "on_decline_node_id": "n_main_menu",
                },
                {
                    "id": "n_form_name",
                    "type": "collect_input",
                    "title": "Ad Soyad Toplama",
                    "prompt": "Harika! Öncelikle adınızı ve soyadınızı öğrenebilir miyim?",
                    "field_key": "full_name",
                    "validation": "text",
                    "save_to_crm": True,
                    "next_node_id": "n_form_phone",
                },
                {
                    "id": "n_form_phone",
                    "type": "collect_input",
                    "title": "Telefon Numarası Toplama",
                    "prompt": "Teşekkürler {{full_name}}! Size ulaşabileceğimiz telefon numaranızı yazar mısınız?",
                    "field_key": "phone",
                    "validation": "phone",
                    "save_to_crm": True,
                    "next_node_id": "n_form_done",
                },
                {
                    "id": "n_form_done",
                    "type": "message",
                    "title": "Kayıt Onayı",
                    "text": "✅ Talebiniz alındı {{full_name}}! Müşteri temsilcimiz {{phone}} numarasından en kısa sürede sizinle iletişime geçecektir.",
                    "next_node_id": "n_csat",
                },
                {
                    "id": "n_transfer",
                    "type": "transfer",
                    "title": "Canlı Temsilciye Aktarım",
                    "target_queue": "Müşteri Hizmetleri",
                    "transfer_message": "Sizi hemen müsait bir müşteri temsilcimize aktarıyorum, lütfen hatta kalın. 🎧",
                    "include_ai_summary": True,
                },
                {
                    "id": "n_csat",
                    "type": "csat",
                    "title": "Memnuniyet Anketi (CSAT)",
                    "prompt": "Aldığınız dijital asistan desteğini 1 ile 5 arasında nasıl puanlarsınız?",
                    "thank_you_message": "Değerli puanınız için çok teşekkür ederiz! 🌟 Başka bir sorunuz olursa her zaman yazabilirsiniz.",
                },
            ],
        },
        {
            "template_id": "ecommerce_order_assistant",
            "name": "E-Ticaret & Sipariş Takip Asistanı",
            "category": "E-Ticaret",
            "badge": "Hızlı Kurulum",
            "description": "Sipariş numarası alır, kargo/iade sorularını AI Bilgi Bankası ile yanıtlar, gerekirse destek kuyruğuna özetle aktarır.",
            "persona": "samimi",
            "channels": ["whatsapp", "webchat", "instagram"],
            "nodes": [
                {
                    "id": "ec_welcome",
                    "type": "greeting",
                    "title": "Mağaza Karşılama",
                    "text": "Merhaba! 🛍️ 7/24 Sipariş ve Alışveriş Asistanına hoş geldiniz.",
                    "next_node_id": "ec_menu",
                },
                {
                    "id": "ec_menu",
                    "type": "menu",
                    "title": "Alışveriş Menüsü",
                    "prompt": "Nasıl yardımcı olabilirim?",
                    "options": [
                        {"id": "ec_track", "label": "Sipariş & Kargo Takibi", "value": "siparis", "keywords": ["sipariş", "kargo", "nerede", "takip"], "next_node_id": "ec_order_no"},
                        {"id": "ec_return", "label": "İade & Değişim Bilgisi", "value": "iade", "keywords": ["iade", "değişim", "iptal", "garanti"], "next_node_id": "ec_ai"},
                        {"id": "ec_human", "label": "Canlı Destek", "value": "canli", "keywords": ["temsilci", "canlı", "destek", "operatör"], "next_node_id": "ec_transfer"},
                    ],
                },
                {
                    "id": "ec_order_no",
                    "type": "collect_input",
                    "title": "Sipariş Numarası Al",
                    "prompt": "Siparişinizin durumunu kontrol edebilmem için sipariş numaranızı yazar mısınız? (Örn: 104825)",
                    "field_key": "order_no",
                    "validation": "text",
                    "save_to_crm": False,
                    "next_node_id": "ec_order_reply",
                },
                {
                    "id": "ec_order_reply",
                    "type": "message",
                    "title": "Sipariş Sorgu Yanıtı",
                    "text": "📦 #{{order_no}} numaralı siparişiniz kontrol listemize alındı. Detaylı kargo güncellemesi veya değişiklik için ekibimiz anında yardımcı olabilir.",
                    "next_node_id": "ec_csat",
                },
                {
                    "id": "ec_ai",
                    "type": "ai_rag",
                    "title": "AI İade & Ürün Asistanı",
                    "system_prompt": "E-ticaret mağazasının iade, değişim, kargo ve ürün sorularını bilgi bankasına göre sıcak, net ve çözüm odaklı yanıtla.",
                    "use_rag": True,
                    "handoff_keywords": ["temsilci", "iptal et", "şikayet"],
                    "next_node_id": "ec_csat",
                },
                {
                    "id": "ec_transfer",
                    "type": "transfer",
                    "title": "Destek Ekibine Aktarım",
                    "target_queue": "E-Ticaret Destek",
                    "transfer_message": "Sizi canlı destek temsilcimize bağlıyorum. Sohbet geçmişiniz ekibimize iletildi. 🙌",
                    "include_ai_summary": True,
                },
                {
                    "id": "ec_csat",
                    "type": "csat",
                    "title": "Deneyim Puanlama",
                    "prompt": "Hizmetimizden memnun kaldınız mı? 1 (Düşük) - 5 (Mükemmel) arası puanlayabilirsiniz.",
                    "thank_you_message": "Geri bildiriminiz için teşekkürler! Keyifli alışverişler dileriz. ✨",
                },
            ],
        },
        {
            "template_id": "sales_lead_capture",
            "name": "Satış & Teklif Toplama Botu (Lead Gen)",
            "category": "Satış & CRM",
            "badge": "CRM Entegreli",
            "description": "Potansiyel müşterileri karşılar, ad/telefon/e-posta/ihtiyaç toplayıp otomatik Rehber'e kaydeder ve satış ekibine aktarır.",
            "persona": "satis",
            "channels": ["webchat", "whatsapp", "facebook", "instagram"],
            "nodes": [
                {
                    "id": "sl_welcome",
                    "type": "greeting",
                    "title": "Satış Karşılama",
                    "text": "Merhaba! 🚀 Çözümlerimiz hakkında bilgi almak veya size özel fiyat teklifi oluşturmak için buradayım.",
                    "next_node_id": "sl_menu",
                },
                {
                    "id": "sl_menu",
                    "type": "menu",
                    "title": "Satış Seçenekleri",
                    "prompt": "Nasıl başlamak istersiniz?",
                    "options": [
                        {"id": "sl_quote", "label": "Hemen Teklif Al", "value": "teklif", "keywords": ["teklif", "fiyat", "satın", "paket", "demo"], "next_node_id": "sl_name"},
                        {"id": "sl_info", "label": "Ürünleri İncele (AI)", "value": "urun", "keywords": ["ürün", "özellik", "nasıl", "bilgi"], "next_node_id": "sl_ai"},
                        {"id": "sl_call", "label": "Satış Temsilcisi", "value": "satis", "keywords": ["temsilci", "görüşmek", "ara"], "next_node_id": "sl_transfer"},
                    ],
                },
                {
                    "id": "sl_name",
                    "type": "collect_input",
                    "title": "Müşteri Ad Soyad",
                    "prompt": "Size hitap edebilmem için adınız ve soyadınız nedir?",
                    "field_key": "full_name",
                    "validation": "text",
                    "save_to_crm": True,
                    "next_node_id": "sl_phone",
                },
                {
                    "id": "sl_phone",
                    "type": "collect_input",
                    "title": "Telefon Numarası",
                    "prompt": "Teşekkürler {{full_name}}, iletişim telefon numaranızı paylaşabilir misiniz?",
                    "field_key": "phone",
                    "validation": "phone",
                    "save_to_crm": True,
                    "next_node_id": "sl_email",
                },
                {
                    "id": "sl_email",
                    "type": "collect_input",
                    "title": "E-Posta Adresi",
                    "prompt": "Teklif PDF'ini gönderebilmemiz için e-posta adresinizi yazar mısınız?",
                    "field_key": "email",
                    "validation": "email",
                    "save_to_crm": True,
                    "next_node_id": "sl_confirm",
                },
                {
                    "id": "sl_confirm",
                    "type": "message",
                    "title": "Teklif Talebi Onayı",
                    "text": "🎉 Harika {{full_name}}! Bilgileriniz CRM sistemimize kaydedildi. Satış danışmanımız {{email}} adresinize teklifinizi iletip {{phone}} üzerinden sizinle iletişime geçecek.",
                    "next_node_id": "sl_csat",
                },
                {
                    "id": "sl_ai",
                    "type": "ai_rag",
                    "title": "AI Satış Danışmanı",
                    "system_prompt": "İkna edici, enerjik ve profesyonel bir satış danışmanı gibi ürün avantajlarını anlat ve müşteriyi demo veya teklif almaya yönlendir.",
                    "use_rag": True,
                    "handoff_keywords": ["temsilci", "satış ekibi", "ara"],
                    "next_node_id": "sl_csat",
                },
                {
                    "id": "sl_transfer",
                    "type": "transfer",
                    "title": "Satış Kuyruğuna Aktarım",
                    "target_queue": "Satış",
                    "transfer_message": "Sizi hemen satış danışmanımıza aktarıyorum, birkaç saniye içinde yanıt alacaksınız.",
                    "include_ai_summary": True,
                },
                {
                    "id": "sl_csat",
                    "type": "csat",
                    "title": "Memnuniyet Puanı",
                    "prompt": "Görüşmemizi 1-5 arasında puanlar mısınız?",
                    "thank_you_message": "Teşekkür ederiz! Harika bir gün dileriz.",
                },
            ],
        },
        {
            "template_id": "technical_helpdesk_247",
            "name": "7/24 Teknik Destek & Arıza Kayıt Botu",
            "category": "Teknik Destek",
            "badge": "Mesai Kontrollü",
            "description": "Mesai saati kontrolü yapar, önce AI Bilgi Bankası ile hızlı çözüm sunar, çözülmezse arıza kaydı alıp destek ekibine aktarır.",
            "persona": "destek",
            "channels": ["whatsapp", "telegram", "webchat", "email"],
            "nodes": [
                {
                    "id": "td_cond",
                    "type": "condition",
                    "title": "Mesai Saati Kontrolü",
                    "condition_type": "work_hours",
                    "condition_value": "open",
                    "true_node_id": "td_welcome",
                    "false_node_id": "td_after_hours",
                },
                {
                    "id": "td_welcome",
                    "type": "greeting",
                    "title": "Teknik Destek Karşılama",
                    "text": "Merhaba! 🛠️ Teknik Destek Asistanına hoş geldiniz. Sorununuzu hızlıca çözmek için buradayım.",
                    "next_node_id": "td_menu",
                },
                {
                    "id": "td_after_hours",
                    "type": "message",
                    "title": "Mesai Dışı Bilgilendirme",
                    "text": "🌙 Şu anda mesai saatleri dışındayız. Ancak yapay zeka destek asistanımızla 7/24 çözüm arayabilir veya acil arıza kaydı bırakabilirsiniz.",
                    "next_node_id": "td_menu",
                },
                {
                    "id": "td_menu",
                    "type": "menu",
                    "title": "Destek Kategorisi",
                    "prompt": "Yaşadığınız konuyu seçin:",
                    "options": [
                        {"id": "td_kb", "label": "Hızlı Çözüm Ara (AI)", "value": "cozum", "keywords": ["hata", "çalışmıyor", "kurulum", "şifre", "bağlantı"], "next_node_id": "td_ai"},
                        {"id": "td_ticket", "label": "Arıza Kaydı Bırak", "value": "ariza", "keywords": ["arıza", "kayıt", "ticket", "sorun"], "next_node_id": "td_note"},
                        {"id": "td_agent", "label": "Teknik Uzmana Bağlan", "value": "uzman", "keywords": ["uzman", "temsilci", "canlı"], "next_node_id": "td_transfer"},
                    ],
                },
                {
                    "id": "td_ai",
                    "type": "ai_rag",
                    "title": "AI Teknik Destek Motoru",
                    "system_prompt": "Sabırlı, adım adım teknik destek uzmanı gibi bilgi bankasından çözüm öner. Çözülmezse arıza kaydı veya canlı uzmana aktarım öner.",
                    "use_rag": True,
                    "handoff_keywords": ["çözülmedi", "uzman", "temsilci", "canlı"],
                    "next_node_id": "td_csat",
                },
                {
                    "id": "td_note",
                    "type": "collect_input",
                    "title": "Arıza Açıklaması",
                    "prompt": "Yaşadığınız sorunu ve varsa müşteri/abone kodunuzu kısaca yazar mısınız?",
                    "field_key": "issue_summary",
                    "validation": "text",
                    "save_to_crm": False,
                    "next_node_id": "td_transfer",
                },
                {
                    "id": "td_transfer",
                    "type": "transfer",
                    "title": "Teknik Destek Kuyruğu",
                    "target_queue": "Teknik Destek",
                    "transfer_message": "Destek kaydınız oluşturuldu ve teknik uzmanımıza aktarıldı. En kısa sürede yanıt verilecektir. 🔧",
                    "include_ai_summary": True,
                },
                {
                    "id": "td_csat",
                    "type": "csat",
                    "title": "Destek Değerlendirmesi",
                    "prompt": "Teknik destek deneyiminizi 1-5 arasında puanlar mısınız?",
                    "thank_you_message": "Teşekkür ederiz! Sorunsuz çalışmalar dileriz.",
                },
            ],
        },
    ]


def create_chatbot_from_template(
    template_id: str,
    tenant_id: str = "tenant-default",
    custom_name: Optional[str] = None,
) -> Dict[str, Any]:
    templates = get_chatbot_templates()
    tpl = next((t for t in templates if t["template_id"] == template_id), None)
    if not tpl:
        tpl = templates[0]
    bot_id = f"bot-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    name = (custom_name or tpl["name"]).strip()
    return {
        "id": bot_id,
        "tenant_id": tenant_id or "tenant-default",
        "name": name,
        "description": tpl["description"],
        "template_id": tpl["template_id"],
        "enabled": True,
        "is_default": False,
        "channels": list(tpl.get("channels") or ["whatsapp", "webchat"]),
        "line_ids": [],
        "ai_agent_id": "",
        "persona": tpl.get("persona", "samimi"),
        "fallback_to_ai": True,
        "max_fallback_before_handoff": 2,
        "respect_work_hours": True,
        "after_hours_message": "Şu an mesai saatleri dışındayız. Mesajınız kayda alındı; ilk mesai saatinde ekibimiz size dönüş yapacaktır.",
        "csat_enabled": True,
        "web_widget": _default_web_widget(brand_name=name[:36]),
        "nodes": copy.deepcopy(tpl["nodes"]),
        "stats": _default_stats(),
        "created_at": now,
        "updated_at": now,
    }


def normalize_chatbot_payload(raw: Dict[str, Any], tenant_id: str = "tenant-default", existing: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    now = _now_iso()
    base = copy.deepcopy(existing) if isinstance(existing, dict) else {
        "id": f"bot-{uuid.uuid4().hex[:10]}",
        "tenant_id": tenant_id or "tenant-default",
        "name": "Yeni Omnichannel Chatbot",
        "description": "",
        "template_id": "custom",
        "enabled": True,
        "is_default": False,
        "channels": ["whatsapp", "webchat"],
        "line_ids": [],
        "ai_agent_id": "",
        "persona": "samimi",
        "fallback_to_ai": True,
        "max_fallback_before_handoff": 2,
        "respect_work_hours": True,
        "after_hours_message": "Şu an mesai saatleri dışındayız. Mesajınız kayda alındı; ilk mesai saatinde ekibimiz size dönüş yapacaktır.",
        "csat_enabled": True,
        "web_widget": _default_web_widget(),
        "nodes": [],
        "stats": _default_stats(),
        "created_at": now,
        "updated_at": now,
    }

    for k in (
        "name",
        "description",
        "template_id",
        "enabled",
        "is_default",
        "ai_agent_id",
        "persona",
        "fallback_to_ai",
        "max_fallback_before_handoff",
        "respect_work_hours",
        "after_hours_message",
        "csat_enabled",
    ):
        if k in raw and raw[k] is not None:
            base[k] = raw[k]

    if "channels" in raw and isinstance(raw["channels"], list):
        base["channels"] = [str(c).strip().lower() for c in raw["channels"] if str(c).strip()]
    if "line_ids" in raw and isinstance(raw["line_ids"], list):
        base["line_ids"] = [str(x).strip() for x in raw["line_ids"] if str(x).strip()]
    if "web_widget" in raw and isinstance(raw["web_widget"], dict):
        merged_w = _default_web_widget(base.get("name") or "Nornia Asistan")
        if isinstance(base.get("web_widget"), dict):
            merged_w.update(base["web_widget"])
        merged_w.update(raw["web_widget"])
        base["web_widget"] = merged_w
    if "nodes" in raw and isinstance(raw["nodes"], list):
        cleaned_nodes = []
        for idx, n in enumerate(raw["nodes"]):
            if not isinstance(n, dict):
                continue
            node_copy = copy.deepcopy(n)
            if not node_copy.get("id"):
                node_copy["id"] = _make_node_id(f"n{idx + 1}")
            if not node_copy.get("type"):
                node_copy["type"] = "message"
            cleaned_nodes.append(node_copy)
        base["nodes"] = cleaned_nodes

    if not isinstance(base.get("stats"), dict):
        base["stats"] = _default_stats()
    base["tenant_id"] = base.get("tenant_id") or tenant_id or "tenant-default"
    base["updated_at"] = now
    return base


def get_tenant_chatbots(settings_db: Dict[str, Any], tenant_id: str = "tenant-default") -> List[Dict[str, Any]]:
    from backend.main import is_default_tenant, is_global_tenant

    all_bots = settings_db.get("omnichannel_chatbots")
    if not isinstance(all_bots, list):
        return []
    if is_global_tenant(tenant_id):
        return all_bots
    res = []
    for b in all_bots:
        if not isinstance(b, dict):
            continue
        bt = b.get("tenant_id") or "tenant-default"
        if is_default_tenant(tenant_id) and is_default_tenant(bt):
            res.append(b)
        elif str(bt) == str(tenant_id):
            res.append(b)
    return res


def match_active_chatbot(
    settings_db: Dict[str, Any],
    channel: str,
    tenant_id: str = "tenant-default",
    recipient_phone_id: Optional[str] = None,
    bot_id_override: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Finds the best matching enabled Chatbot for an incoming channel/line.
    """
    bots = get_tenant_chatbots(settings_db, tenant_id=tenant_id)
    if bot_id_override:
        found = next((b for b in bots if str(b.get("id")) == str(bot_id_override) and b.get("enabled", True)), None)
        if found:
            return found

    ch_low = str(channel or "").strip().lower()
    if ch_low == "mail":
        ch_low = "email"

    enabled_bots = [b for b in bots if b.get("enabled", False) and isinstance(b.get("nodes"), list) and len(b["nodes"]) > 0]
    if not enabled_bots:
        return None

    # 1. Exact line_id + channel match
    if recipient_phone_id:
        for b in enabled_bots:
            ch_list = [str(c).lower() for c in (b.get("channels") or [])]
            lines = [str(l).strip() for l in (b.get("line_ids") or []) if str(l).strip()]
            if ch_low in ch_list and lines and str(recipient_phone_id).strip() in lines:
                return b

    # 2. Channel match (default prioritized, general line)
    channel_matches = []
    for b in enabled_bots:
        ch_list = [str(c).lower() for c in (b.get("channels") or [])]
        lines = [str(l).strip() for l in (b.get("line_ids") or []) if str(l).strip()]
        if ch_low in ch_list and not lines:
            channel_matches.append(b)

    if channel_matches:
        default_b = next((b for b in channel_matches if b.get("is_default")), None)
        return default_b or channel_matches[0]

    return None


def _interpolate_vars(text: str, variables: Dict[str, Any]) -> str:
    if not text:
        return ""
    out = str(text)
    for k, v in (variables or {}).items():
        out = out.replace(f"{{{{{k}}}}}", str(v or ""))
    # Clean any unreplaced placeholders cleanly
    out = re.sub(r"\{\{[a-zA-Z0-9_]+\}\}", "", out)
    return out.strip()


def _validate_input_value(raw_val: str, validation: str) -> Tuple[bool, str, str]:
    val = str(raw_val or "").strip()
    if not val:
        return False, "", "Lütfen geçerli bir değer yazınız."
    vtype = str(validation or "text").lower()
    if vtype == "phone":
        digits = re.sub(r"\D", "", val)
        if len(digits) < 7 or len(digits) > 15:
            return False, val, "Lütfen geçerli bir telefon numarası yazınız (Örn: 0532 123 45 67)."
        return True, val, ""
    if vtype == "email":
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", val):
            return False, val, "Lütfen geçerli bir e-posta adresi yazınız (Örn: ad@sirket.com)."
        return True, val, ""
    if vtype == "number":
        digits = re.sub(r"[^\d.,-]", "", val)
        if not digits:
            return False, val, "Lütfen sayısal bir değer yazınız."
        return True, digits, ""
    return True, val, ""


def _match_menu_option(user_text: str, button_value: Optional[str], options: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not options:
        return None
    bv = str(button_value or "").strip().lower()
    ut = str(user_text or "").strip().lower()

    # 1. Exact value or option id match
    for opt in options:
        oval = str(opt.get("value") or "").strip().lower()
        oid = str(opt.get("id") or "").strip().lower()
        olbl = str(opt.get("label") or "").strip().lower()
        if bv and (bv == oval or bv == oid or bv == olbl):
            return opt
        if ut and (ut == oval or ut == olbl or ut == oid):
            return opt

    # 2. Numeric index match ("1", "2", "3")
    if ut.isdigit():
        idx = int(ut) - 1
        if 0 <= idx < len(options):
            return options[idx]

    # 3. Keyword / substring match
    for opt in options:
        olbl = str(opt.get("label") or "").strip().lower()
        if olbl and len(ut) >= 3 and (ut in olbl or olbl in ut):
            return opt
        kws = opt.get("keywords") or []
        if isinstance(kws, str):
            kws = [k.strip() for k in kws.split(",") if k.strip()]
        for kw in kws:
            kw_low = str(kw).strip().lower()
            if kw_low and kw_low in ut:
                return opt

    return None


async def _run_ai_rag_reply(
    bot: Dict[str, Any],
    node: Optional[Dict[str, Any]],
    user_text: str,
    history_lines: List[str],
    settings_db: Dict[str, Any],
    tenant_id: str,
    channel: str,
) -> str:
    """
    Generates a context-aware Turkish reply using Gemini + Tenant RAG Knowledge Base.
    Gracefully falls back to a helpful deterministic answer if Gemini API key is missing.
    """
    persona_key = bot.get("persona") or "samimi"
    persona_map = {
        "samimi": "Üslubun samimi, yardımsever ve sıcakkanlı olsun.",
        "satis": "Üslubun ikna edici, enerjik, satış ve teklif almaya yönlendiren bir tonda olsun.",
        "destek": "Üslubun sabırlı, net, adım adım teknik destek ve problem çözme odaklı olsun.",
        "kurumsal": "Üslubun resmi, kurumsal ve saygılı ('Siz') olsun.",
    }
    persona_prompt = persona_map.get(persona_key, persona_map["samimi"])
    node_prompt = (node or {}).get("system_prompt") or ""
    use_rag = bool((node or {}).get("use_rag", True))

    # Optional linked AI Agent prompt
    agent_prompt = ""
    linked_agent_id = str(bot.get("ai_agent_id") or "").strip()
    if linked_agent_id:
        for ag in (settings_db.get("ai_agents") or []):
            if isinstance(ag, dict) and str(ag.get("id")) == linked_agent_id:
                agent_prompt = ag.get("system_prompt") or ag.get("compiled_scenario_instruction") or ""
                break

    rag_context = ""
    if use_rag:
        try:
            from backend.services.rag_service import query_vector_search
            rag_hits = await query_vector_search(user_text, limit=4, tenant_id=tenant_id)
            if rag_hits and "bulunamadı" not in str(rag_hits).lower():
                rag_context = str(rag_hits)[:2500]
        except Exception:
            pass

    history_str = "\n".join(history_lines[-10:]) if history_lines else ""
    full_prompt = (
        f"Sen '{bot.get('name', 'Nornia Asistan')}' adlı kurumsal Omnichannel Chatbot asistanısın.\n"
        f"Kanal: {channel.upper()}\n"
        f"[ÜSLUP]: {persona_prompt}\n"
        f"{f'[BAĞLI AI TEMSİLCİ TALİMATI]: {agent_prompt}' if agent_prompt else ''}\n"
        f"{f'[DÜĞÜM TALİMATI]: {node_prompt}' if node_prompt else ''}\n"
        f"{f'[BİLGİ BANKASI (RAG) KAYNAKLARI]:{chr(10)}{rag_context}' if rag_context else ''}\n"
        f"{f'[SON SOHBET GEÇMİŞİ]:{chr(10)}{history_str}' if history_str else ''}\n"
        f"[MÜŞTERİ MESAJI]: {user_text}\n"
        "Kurallar: Kısa, net, doğrudan yardımcı olan Türkçe bir yanıt ver. Müşteriye gönderilecek cevabı tek parça yaz, ekstra meta açıklama ekleme."
    )

    try:
        from backend.services.rag_service import get_genai_client
        client = get_genai_client()
        resp = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=full_prompt,
        )
        if resp and getattr(resp, "text", None):
            return resp.text.strip()
    except Exception as exc:
        print(f"[Chatbot AI Fallback]: {exc}")

    if rag_context:
        first_line = rag_context.splitlines()[0].lstrip("- ").strip()
        return f"Bilgi bankamızdaki kayda göre: {first_line[:320]}\n\nBaşka bir sorunuz olursa yazabilir veya canlı temsilciye bağlanabilirsiniz."
    return "Mesajınız için teşekkürler! Size en doğru şekilde yardımcı olabilmem için talebinizi biraz daha detaylandırabilir veya 'Canlı Temsilci' yazarak ekibimize bağlanabilirsiniz."


async def _execute_webhook_node(node: Dict[str, Any], variables: Dict[str, Any]) -> Tuple[bool, str]:
    url = _interpolate_vars(node.get("url") or "", variables)
    if not url or not (url.startswith("http://") or url.startswith("https://")):
        return False, ""
    method = str(node.get("method") or "GET").upper()
    headers = node.get("headers") if isinstance(node.get("headers"), dict) else {}
    body_tpl = _interpolate_vars(node.get("body_template") or "", variables)
    try:
        async with httpx.AsyncClient(timeout=6.0, verify=False) as client:
            if method == "POST":
                try:
                    json_body = json.loads(body_tpl) if body_tpl else {}
                    r = await client.post(url, headers=headers, json=json_body)
                except Exception:
                    r = await client.post(url, headers=headers, content=body_tpl)
            else:
                r = await client.get(url, headers=headers)
            if 200 <= r.status_code < 300:
                return True, r.text[:400]
            return False, f"HTTP {r.status_code}"
    except Exception as exc:
        return False, str(exc)


def _evaluate_condition(node: Dict[str, Any], user_text: str, channel: str, variables: Dict[str, Any], settings_db: Dict[str, Any], tenant_id: str) -> bool:
    ctype = str(node.get("condition_type") or "work_hours").lower()
    cval = str(node.get("condition_value") or "").strip().lower()

    if ctype == "work_hours":
        try:
            from backend.main import evaluate_system_work_hours
            wh = evaluate_system_work_hours(settings_db, tenant_id)
            if wh.get("enabled"):
                is_open = bool(wh.get("is_open", True))
                return is_open if cval in ("", "open", "true", "mesai_ici") else (not is_open)
        except Exception:
            pass
        # Default TR UTC+3 business hours 09:00-18:00 Mon-Fri
        tr_now = datetime.datetime.utcnow() + datetime.timedelta(hours=3)
        is_open = tr_now.weekday() < 5 and (9 <= tr_now.hour < 18)
        return is_open if cval in ("", "open", "true", "mesai_ici") else (not is_open)

    if ctype == "channel":
        return str(channel or "").strip().lower() == cval

    if ctype == "keyword":
        ut = str(user_text or "").lower()
        parts = [p.strip() for p in cval.split(",") if p.strip()]
        return any(p in ut for p in parts)

    if ctype == "variable":
        if "=" in cval:
            vk, vv = [x.strip() for x in cval.split("=", 1)]
            return str(variables.get(vk, "")).strip().lower() == vv
        return bool(str(variables.get(cval, "")).strip())

    return True


def reset_session_flow_state(session_id: str):
    _SESSION_FLOW_STATES.pop(str(session_id), None)


async def process_chatbot_turn(
    bot: Dict[str, Any],
    session_id: str,
    user_text: str,
    channel: str = "webchat",
    button_value: Optional[str] = None,
    history_lines: Optional[List[str]] = None,
    settings_db: Optional[Dict[str, Any]] = None,
    tenant_id: str = "tenant-default",
    is_new_session: bool = False,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """
    Executes one conversational turn of a Hybrid Omnichannel Chatbot.
    Returns:
      {
        "messages": [str, ...],
        "reply_text": str,
        "buttons": [{"id": str, "label": str, "value": str}],
        "action": "continue" | "transfer" | "close",
        "target_queue": Optional[str],
        "collected_variables": dict,
        "save_crm_contact": Optional[dict],
        "csat_score": Optional[int],
        "trace": [{"node_id": str, "type": str, "title": str, "detail": str}],
        "current_node_id": Optional[str],
      }
    """
    settings_db = settings_db or {}
    nodes = bot.get("nodes") or []
    nodes_by_id = {str(n.get("id")): n for n in nodes if isinstance(n, dict) and n.get("id")}
    trace: List[Dict[str, Any]] = []
    messages: List[str] = []
    buttons: List[Dict[str, Any]] = []
    action = "continue"
    target_queue: Optional[str] = None
    save_crm_contact: Optional[Dict[str, Any]] = None
    csat_score: Optional[int] = None

    sid = str(session_id)
    state = _SESSION_FLOW_STATES.get(sid)
    is_first_turn = is_new_session or state is None or state.get("bot_id") != bot.get("id") or state.get("completed")

    if is_first_turn:
        state = {
            "bot_id": bot.get("id"),
            "current_node_id": nodes[0]["id"] if nodes else None,
            "awaiting_node_id": None,
            "variables": {},
            "fallback_count": 0,
            "started_at": time.time(),
            "updated_at": time.time(),
            "completed": False,
            "csat_submitted": False,
        }
        _SESSION_FLOW_STATES[sid] = state

    state["updated_at"] = time.time()
    variables = state["variables"]
    ut_clean = str(user_text or "").strip()
    ut_low = ut_clean.lower()

    # Global immediate human-agent escape hatch
    global_handoff_triggers = ["canlı temsilci", "müşteri temsilcisi", "operatöre bağla", "canlı destek", "insanla görüş"]
    if ut_low and any(t in ut_low for t in global_handoff_triggers):
        transfer_node = next((n for n in nodes if n.get("type") == "transfer"), None)
        t_msg = (transfer_node or {}).get("transfer_message") or "Sizi hemen bir müşteri temsilcimize aktarıyorum, lütfen bekleyin. 🎧"
        target_queue = (transfer_node or {}).get("target_queue") or "Müşteri Hizmetleri"
        messages.append(_interpolate_vars(t_msg, variables))
        trace.append({"node_id": (transfer_node or {}).get("id", "global_handoff"), "type": "transfer", "title": "Canlı Temsilciye Aktarım", "detail": f"Kuyruk: {target_queue}"})
        state["completed"] = True
        action = "transfer"
        if not dry_run:
            _record_bot_stat(bot, "handed_off", channel=channel, is_first_turn=is_first_turn)
        return {
            "messages": messages,
            "reply_text": "\n\n".join(messages),
            "buttons": [],
            "action": action,
            "target_queue": target_queue,
            "collected_variables": copy.deepcopy(variables),
            "save_crm_contact": None,
            "csat_score": None,
            "trace": trace,
            "current_node_id": None,
        }

    # Determine starting node for this turn
    cursor_id: Optional[str] = None
    awaiting_id = state.get("awaiting_node_id")

    if awaiting_id and awaiting_id in nodes_by_id:
        aw_node = nodes_by_id[awaiting_id]
        aw_type = aw_node.get("type")

        if aw_type == "menu":
            matched = _match_menu_option(ut_clean, button_value, aw_node.get("options") or [])
            if matched:
                lbl = matched.get("label") or matched.get("value") or ""
                trace.append({"node_id": awaiting_id, "type": "menu", "title": aw_node.get("title") or "Menü Seçimi", "detail": f"Seçilen: {lbl}"})
                state["awaiting_node_id"] = None
                state["fallback_count"] = 0
                if not dry_run:
                    clicks = bot.setdefault("stats", _default_stats()).setdefault("button_clicks", {})
                    clicks[lbl] = int(clicks.get(lbl, 0)) + 1
                cursor_id = matched.get("next_node_id")
            else:
                # User typed free text while on a menu -> fallback to AI RAG if enabled!
                if bot.get("fallback_to_ai", True) and ut_clean:
                    ai_reply = await _run_ai_rag_reply(bot, None, ut_clean, history_lines or [], settings_db, tenant_id, channel)
                    messages.append(ai_reply)
                    trace.append({"node_id": awaiting_id, "type": "ai_rag", "title": "AI Akıllı Yanıt (Serbest Metin)", "detail": "Menü dışı soru AI/RAG ile yanıtlandı"})
                    # Re-offer buttons smoothly so user can still tap menu options
                    for opt in (aw_node.get("options") or []):
                        buttons.append({"id": opt.get("id") or opt.get("value"), "label": opt.get("label"), "value": opt.get("value") or opt.get("label")})
                    if not dry_run:
                        _record_bot_stat(bot, "turn", channel=channel, is_first_turn=is_first_turn)
                    return {
                        "messages": messages,
                        "reply_text": "\n\n".join(messages),
                        "buttons": buttons,
                        "action": "continue",
                        "target_queue": None,
                        "collected_variables": copy.deepcopy(variables),
                        "save_crm_contact": None,
                        "csat_score": None,
                        "trace": trace,
                        "current_node_id": awaiting_id,
                    }
                state["fallback_count"] = int(state.get("fallback_count", 0)) + 1
                max_fb = int(bot.get("max_fallback_before_handoff", 2) or 2)
                if state["fallback_count"] >= max_fb:
                    messages.append("Seçiminizi anlayamadım, sizi hemen bir müşteri temsilcimize aktarıyorum.")
                    state["completed"] = True
                    return {
                        "messages": messages,
                        "reply_text": "\n\n".join(messages),
                        "buttons": [],
                        "action": "transfer",
                        "target_queue": "Müşteri Hizmetleri",
                        "collected_variables": copy.deepcopy(variables),
                        "save_crm_contact": None,
                        "csat_score": None,
                        "trace": trace,
                        "current_node_id": None,
                    }
                messages.append("Lütfen aşağıdaki seçeneklerden birini seçin veya numarasını yazın:")
                for opt in (aw_node.get("options") or []):
                    buttons.append({"id": opt.get("id") or opt.get("value"), "label": opt.get("label"), "value": opt.get("value") or opt.get("label")})
                return {
                    "messages": messages,
                    "reply_text": "\n\n".join(messages),
                    "buttons": buttons,
                    "action": "continue",
                    "target_queue": None,
                    "collected_variables": copy.deepcopy(variables),
                    "save_crm_contact": None,
                    "csat_score": None,
                    "trace": trace,
                    "current_node_id": awaiting_id,
                }

        elif aw_type == "kvkk":
            approve_lbl = str(aw_node.get("approve_label") or "Evet, Onaylıyorum").lower()
            bv_low = str(button_value or "").lower()
            approved = (
                bv_low in ("approve", "evet", "yes", "onay")
                or approve_lbl in ut_low
                or any(w in ut_low for w in ["evet", "onay", "kabul", "tamam", "olur", "1"])
            )
            state["awaiting_node_id"] = None
            variables["kvkk_approved"] = "Evet" if approved else "Hayır"
            trace.append({"node_id": awaiting_id, "type": "kvkk", "title": aw_node.get("title") or "KVKK Onayı", "detail": "Onaylandı" if approved else "Reddedildi"})
            cursor_id = aw_node.get("on_approve_node_id") if approved else aw_node.get("on_decline_node_id")

        elif aw_type == "collect_input":
            ok, clean_val, err_msg = _validate_input_value(ut_clean, aw_node.get("validation") or "text")
            if not ok:
                messages.append(err_msg)
                trace.append({"node_id": awaiting_id, "type": "collect_input", "title": aw_node.get("title") or "Form Doğrulama", "detail": "Geçersiz format, tekrar istendi"})
                return {
                    "messages": messages,
                    "reply_text": "\n\n".join(messages),
                    "buttons": [],
                    "action": "continue",
                    "target_queue": None,
                    "collected_variables": copy.deepcopy(variables),
                    "save_crm_contact": None,
                    "csat_score": None,
                    "trace": trace,
                    "current_node_id": awaiting_id,
                }
            fkey = str(aw_node.get("field_key") or "input").strip()
            variables[fkey] = clean_val
            state["awaiting_node_id"] = None
            trace.append({"node_id": awaiting_id, "type": "collect_input", "title": aw_node.get("title") or "Veri Kaydedildi", "detail": f"{fkey} = {clean_val}"})
            if aw_node.get("save_to_crm"):
                save_crm_contact = {
                    "full_name": variables.get("full_name") or "",
                    "phone": variables.get("phone") or "",
                    "email": variables.get("email") or "",
                }
                if not dry_run:
                    _record_bot_stat(bot, "form", channel=channel, is_first_turn=False)
            cursor_id = aw_node.get("next_node_id")

        elif aw_type == "ai_rag":
            # Check node-level handoff keywords
            h_kws = aw_node.get("handoff_keywords") or []
            if any(str(k).lower() in ut_low for k in h_kws if str(k).strip()):
                transfer_node = next((n for n in nodes if n.get("type") == "transfer"), None)
                cursor_id = transfer_node["id"] if transfer_node else None
                state["awaiting_node_id"] = None
                if not cursor_id:
                    messages.append("Sizi hemen bir müşteri temsilcimize aktarıyorum, lütfen bekleyin.")
                    state["completed"] = True
                    action = "transfer"
                    target_queue = "Müşteri Hizmetleri"
            elif any(w in ut_low for w in ["teşekkür", "sağol", "tamam yeterli", "görüşürüz", "iyi günler", "kapat"]):
                ai_reply = await _run_ai_rag_reply(bot, aw_node, ut_clean, history_lines or [], settings_db, tenant_id, channel)
                messages.append(ai_reply)
                trace.append({"node_id": awaiting_id, "type": "ai_rag", "title": aw_node.get("title") or "AI Yanıtı", "detail": "Sohbet tamamlandı, sonraki adıma geçildi"})
                state["awaiting_node_id"] = None
                cursor_id = aw_node.get("next_node_id")
            else:
                ai_reply = await _run_ai_rag_reply(bot, aw_node, ut_clean, history_lines or [], settings_db, tenant_id, channel)
                messages.append(ai_reply)
                trace.append({"node_id": awaiting_id, "type": "ai_rag", "title": aw_node.get("title") or "AI & Bilgi Bankası", "detail": "RAG + Gemini yanıtı üretildi"})
                # Stay in AI mode so user can keep asking follow-up questions, plus offer quick escape buttons
                buttons.append({"id": "btn_main_menu", "label": "Ana Menü", "value": "__main_menu__"})
                buttons.append({"id": "btn_live_agent", "label": "Canlı Temsilci", "value": "canlı temsilci"})
                if button_value == "__main_menu__" or ut_low == "ana menü":
                    messages.clear()
                    buttons.clear()
                    state["awaiting_node_id"] = None
                    menu_n = next((n for n in nodes if n.get("type") == "menu"), None)
                    cursor_id = menu_n["id"] if menu_n else (nodes[0]["id"] if nodes else None)
                else:
                    if not dry_run:
                        _record_bot_stat(bot, "turn", channel=channel, is_first_turn=is_first_turn)
                    return {
                        "messages": messages,
                        "reply_text": "\n\n".join(messages),
                        "buttons": buttons,
                        "action": "continue",
                        "target_queue": None,
                        "collected_variables": copy.deepcopy(variables),
                        "save_crm_contact": None,
                        "csat_score": None,
                        "trace": trace,
                        "current_node_id": awaiting_id,
                    }

        elif aw_type == "csat":
            m_num = re.search(r"[1-5]", str(button_value or ut_clean))
            if m_num:
                csat_score = int(m_num.group(0))
                variables["csat_score"] = csat_score
                state["csat_submitted"] = True
                state["awaiting_node_id"] = None
                state["completed"] = True
                thanks = _interpolate_vars(aw_node.get("thank_you_message") or "Puanınız için çok teşekkür ederiz! 🌟", variables)
                messages.append(thanks)
                trace.append({"node_id": awaiting_id, "type": "csat", "title": "CSAT Kaydedildi", "detail": f"Puan: {csat_score}/5"})
                if not dry_run:
                    _record_bot_stat(bot, "csat", csat_score=csat_score, channel=channel, is_first_turn=False)
                    _record_bot_stat(bot, "resolved", channel=channel, is_first_turn=False)
                cursor_id = aw_node.get("next_node_id")
            else:
                # User asked a new question instead of rating -> let AI handle it
                state["awaiting_node_id"] = None
                ai_reply = await _run_ai_rag_reply(bot, None, ut_clean, history_lines or [], settings_db, tenant_id, channel)
                messages.append(ai_reply)
                trace.append({"node_id": awaiting_id, "type": "ai_rag", "title": "AI Yanıtı", "detail": "Anket yerine yeni soru yanıtlandı"})
                return {
                    "messages": messages,
                    "reply_text": "\n\n".join(messages),
                    "buttons": [],
                    "action": "continue",
                    "target_queue": None,
                    "collected_variables": copy.deepcopy(variables),
                    "save_crm_contact": None,
                    "csat_score": None,
                    "trace": trace,
                    "current_node_id": None,
                }
    else:
        # Fresh flow start
        cursor_id = nodes[0]["id"] if nodes else None

    # Walk automatic nodes until we hit a node awaiting user input, transfer, or end (safety cap 12 hops)
    hops = 0
    while cursor_id and cursor_id in nodes_by_id and hops < 12:
        hops += 1
        node = nodes_by_id[cursor_id]
        ntype = node.get("type")
        state["current_node_id"] = cursor_id

        if ntype in ("greeting", "message"):
            txt = _interpolate_vars(node.get("text") or "", variables)
            if txt:
                messages.append(txt)
            trace.append({"node_id": cursor_id, "type": ntype, "title": node.get("title") or "Mesaj", "detail": "Mesaj gönderildi"})
            cursor_id = node.get("next_node_id")
            continue

        if ntype == "condition":
            cond_ok = _evaluate_condition(node, ut_clean, channel, variables, settings_db, tenant_id)
            trace.append({"node_id": cursor_id, "type": "condition", "title": node.get("title") or "Koşul", "detail": "Doğru (Evet)" if cond_ok else "Yanlış (Hayır)"})
            cursor_id = node.get("true_node_id") if cond_ok else node.get("false_node_id")
            continue

        if ntype == "webhook":
            ok, resp_text = await _execute_webhook_node(node, variables)
            rvar = str(node.get("response_var") or "api_result").strip()
            variables[rvar] = resp_text
            msg_tpl = node.get("success_text") if ok else node.get("fail_text")
            if msg_tpl:
                messages.append(_interpolate_vars(msg_tpl, variables))
            trace.append({"node_id": cursor_id, "type": "webhook", "title": node.get("title") or "API Sorgusu", "detail": "Başarılı" if ok else f"Hata: {resp_text[:60]}"})
            cursor_id = node.get("next_node_id")
            continue

        if ntype == "menu":
            prompt_txt = _interpolate_vars(node.get("prompt") or "Lütfen bir seçenek seçin:", variables)
            if prompt_txt:
                messages.append(prompt_txt)
            for opt in (node.get("options") or []):
                buttons.append({"id": opt.get("id") or opt.get("value"), "label": opt.get("label"), "value": opt.get("value") or opt.get("label")})
            state["awaiting_node_id"] = cursor_id
            trace.append({"node_id": cursor_id, "type": "menu", "title": node.get("title") or "Buton Menüsü", "detail": f"{len(buttons)} seçenek sunuldu"})
            break

        if ntype == "kvkk":
            prompt_txt = _interpolate_vars(node.get("prompt") or "KVKK kapsamında onay veriyor musunuz?", variables)
            messages.append(prompt_txt)
            buttons.append({"id": "kvkk_yes", "label": node.get("approve_label") or "Evet, Onaylıyorum", "value": "approve"})
            buttons.append({"id": "kvkk_no", "label": node.get("decline_label") or "Hayır, Vazgeç", "value": "decline"})
            state["awaiting_node_id"] = cursor_id
            trace.append({"node_id": cursor_id, "type": "kvkk", "title": node.get("title") or "KVKK Onayı", "detail": "Onay bekleniyor"})
            break

        if ntype == "collect_input":
            prompt_txt = _interpolate_vars(node.get("prompt") or "Lütfen bilginizi yazınız:", variables)
            messages.append(prompt_txt)
            state["awaiting_node_id"] = cursor_id
            trace.append({"node_id": cursor_id, "type": "collect_input", "title": node.get("title") or "Form Girişi", "detail": f"Alan: {node.get('field_key', 'input')}"})
            break

        if ntype == "ai_rag":
            # If user just clicked a button to enter AI mode (e.g. "Bilgi & Fiyat Al"), invite them or answer if they typed a question!
            if button_value or len(ut_clean) < 12 or ut_low in ("bilgi", "bilgi & fiyat al", "ürünleri incele (ai)", "hızlı çözüm ara (ai)", "iade & değişim bilgisi"):
                messages.append("🤖 Yapay Zeka Asistanı devrede! Sorunuzu dilediğiniz gibi yazabilirsiniz; şirket bilgi bankamızdan anında yanıtlayacağım.")
                buttons.append({"id": "btn_main_menu", "label": "Ana Menü", "value": "__main_menu__"})
                buttons.append({"id": "btn_live_agent", "label": "Canlı Temsilci", "value": "canlı temsilci"})
                trace.append({"node_id": cursor_id, "type": "ai_rag", "title": node.get("title") or "AI Bilgi Bankası", "detail": "AI sohbet modu başlatıldı"})
            else:
                ai_reply = await _run_ai_rag_reply(bot, node, ut_clean, history_lines or [], settings_db, tenant_id, channel)
                messages.append(ai_reply)
                buttons.append({"id": "btn_main_menu", "label": "Ana Menü", "value": "__main_menu__"})
                buttons.append({"id": "btn_live_agent", "label": "Canlı Temsilci", "value": "canlı temsilci"})
                trace.append({"node_id": cursor_id, "type": "ai_rag", "title": node.get("title") or "AI Bilgi Bankası", "detail": "RAG + Gemini yanıtı üretildi"})
            state["awaiting_node_id"] = cursor_id
            break

        if ntype == "csat":
            if not bot.get("csat_enabled", True):
                cursor_id = node.get("next_node_id")
                continue
            prompt_txt = _interpolate_vars(node.get("prompt") or "Hizmetimizi 1-5 arasında puanlar mısınız?", variables)
            messages.append(prompt_txt)
            for sc in [5, 4, 3, 2, 1]:
                stars = "⭐" * sc
                buttons.append({"id": f"csat_{sc}", "label": f"{sc} {stars}", "value": str(sc)})
            state["awaiting_node_id"] = cursor_id
            trace.append({"node_id": cursor_id, "type": "csat", "title": node.get("title") or "CSAT Anketi", "detail": "1-5 puan bekleniyor"})
            break

        if ntype == "transfer":
            t_msg = _interpolate_vars(node.get("transfer_message") or "Sizi canlı temsilcimize aktarıyorum, lütfen bekleyin. 🎧", variables)
            messages.append(t_msg)
            target_queue = node.get("target_queue") or "Müşteri Hizmetleri"
            action = "transfer"
            state["awaiting_node_id"] = None
            state["completed"] = True
            trace.append({"node_id": cursor_id, "type": "transfer", "title": node.get("title") or "Canlı Aktarım", "detail": f"Kuyruk: {target_queue}"})
            if not dry_run:
                _record_bot_stat(bot, "handed_off", channel=channel, is_first_turn=is_first_turn)
            break

        if ntype == "end":
            end_msg = _interpolate_vars(node.get("text") or "Görüşmemiz sona erdi. İyi günler dileriz!", variables)
            if end_msg:
                messages.append(end_msg)
            action = "close"
            state["awaiting_node_id"] = None
            state["completed"] = True
            trace.append({"node_id": cursor_id, "type": "end", "title": node.get("title") or "Sohbet Sonu", "detail": "Bot akışı tamamlandı"})
            if not dry_run:
                _record_bot_stat(bot, "resolved", channel=channel, is_first_turn=is_first_turn)
            break

        break

    if not messages and action == "continue":
        ai_reply = await _run_ai_rag_reply(bot, None, ut_clean or "Merhaba", history_lines or [], settings_db, tenant_id, channel)
        messages.append(ai_reply)

    if not dry_run and action == "continue":
        _record_bot_stat(bot, "turn", channel=channel, is_first_turn=is_first_turn)

    return {
        "messages": messages,
        "reply_text": "\n\n".join(messages),
        "buttons": buttons,
        "action": action,
        "target_queue": target_queue,
        "collected_variables": copy.deepcopy(variables),
        "save_crm_contact": save_crm_contact,
        "csat_score": csat_score,
        "trace": trace,
        "current_node_id": state.get("current_node_id"),
    }


def _record_bot_stat(bot: Dict[str, Any], event_type: str, csat_score: int = 0, channel: str = "webchat", is_first_turn: bool = False):
    stats = bot.setdefault("stats", _default_stats())
    if is_first_turn:
        stats["total_sessions"] = int(stats.get("total_sessions", 0)) + 1
        ch_counts = stats.setdefault("channel_counts", {})
        ch_key = str(channel or "webchat").lower()
        ch_counts[ch_key] = int(ch_counts.get(ch_key, 0)) + 1
    if event_type == "turn":
        stats["total_turns"] = int(stats.get("total_turns", 0)) + 1
    elif event_type == "resolved":
        stats["bot_resolved"] = int(stats.get("bot_resolved", 0)) + 1
    elif event_type == "handed_off":
        stats["handed_off"] = int(stats.get("handed_off", 0)) + 1
    elif event_type == "form":
        stats["forms_collected"] = int(stats.get("forms_collected", 0)) + 1
    elif event_type == "csat" and csat_score:
        stats["csat_sum"] = int(stats.get("csat_sum", 0)) + int(csat_score)
        stats["csat_count"] = int(stats.get("csat_count", 0)) + 1


def compute_chatbot_analytics(bots: List[Dict[str, Any]]) -> Dict[str, Any]:
    total_bots = len(bots)
    active_bots = sum(1 for b in bots if b.get("enabled", False))
    total_sessions = 0
    bot_resolved = 0
    handed_off = 0
    forms_collected = 0
    csat_sum = 0
    csat_count = 0
    channel_totals: Dict[str, int] = {}

    for b in bots:
        st = b.get("stats") or {}
        total_sessions += int(st.get("total_sessions", 0) or 0)
        bot_resolved += int(st.get("bot_resolved", 0) or 0)
        handed_off += int(st.get("handed_off", 0) or 0)
        forms_collected += int(st.get("forms_collected", 0) or 0)
        csat_sum += int(st.get("csat_sum", 0) or 0)
        csat_count += int(st.get("csat_count", 0) or 0)
        for ch, cnt in (st.get("channel_counts") or {}).items():
            channel_totals[ch] = channel_totals.get(ch, 0) + int(cnt or 0)

    resolved_base = bot_resolved + handed_off
    if resolved_base > 0:
        containment_rate = round((bot_resolved / resolved_base) * 100)
    elif total_sessions > 0:
        containment_rate = round(((total_sessions - handed_off) / total_sessions) * 100)
    else:
        containment_rate = 0

    avg_csat = round(csat_sum / csat_count, 1) if csat_count > 0 else 0.0

    return {
        "total_bots": total_bots,
        "active_bots": active_bots,
        "total_sessions": total_sessions,
        "bot_resolved": bot_resolved,
        "handed_off": handed_off,
        "containment_rate": max(0, min(100, containment_rate)),
        "forms_collected": forms_collected,
        "avg_csat": avg_csat,
        "csat_count": csat_count,
        "channel_totals": channel_totals,
    }


async def generate_chatbot_from_prompt(prompt_text: str, tenant_id: str = "tenant-default") -> Dict[str, Any]:
    """
    Uses Gemini to turn a Turkish natural-language description into a ready-to-run
    Omnichannel Chatbot profile, with an intelligent deterministic fallback.
    """
    clean_prompt = str(prompt_text or "").strip()
    low = clean_prompt.lower()

    # Try Gemini structured JSON generation first
    try:
        from backend.services.rag_service import get_genai_client
        client = get_genai_client()
        sys_instruction = (
            "Sen kurumsal bir Omnichannel Chatbot akış mimarısın. Kullanıcının Türkçe tarifinden JSON formatında bir chatbot üret.\n"
            "SADECE geçerli saf JSON döndür (markdown ``` bloğu yazma).\n"
            "Şema:\n"
            "{\n"
            '  "name": "Kısa Bot Adı",\n'
            '  "description": "1 cümle özet",\n'
            '  "persona": "samimi|satis|destek|kurumsal",\n'
            '  "channels": ["whatsapp", "webchat", ...],\n'
            '  "nodes": [\n'
            '    {"id": "n1", "type": "greeting", "title": "Karşılama", "text": "...", "next_node_id": "n2"},\n'
            '    {"id": "n2", "type": "menu", "title": "Ana Menü", "prompt": "...", "options": [{"id": "o1", "label": "...", "value": "...", "keywords": ["..."], "next_node_id": "n3"}]},\n'
            '    {"id": "n3", "type": "ai_rag", "title": "AI Yanıt", "system_prompt": "...", "use_rag": true, "handoff_keywords": ["temsilci"], "next_node_id": "n6"},\n'
            '    {"id": "n4", "type": "collect_input", "title": "Ad Soyad", "prompt": "...", "field_key": "full_name", "validation": "text", "save_to_crm": true, "next_node_id": "n5"},\n'
            '    {"id": "n5", "type": "transfer", "title": "Canlı Aktarım", "target_queue": "Müşteri Hizmetleri", "transfer_message": "...", "include_ai_summary": true},\n'
            '    {"id": "n6", "type": "csat", "title": "Memnuniyet", "prompt": "...", "thank_you_message": "..."}\n'
            "  ]\n"
            "}\n"
            "Desteklenen node tipleri: greeting, menu, kvkk, collect_input, condition, ai_rag, webhook, message, transfer, csat, end."
        )
        resp = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"{sys_instruction}\n\nKullanıcı İsteği:\n{clean_prompt}",
        )
        raw_txt = (getattr(resp, "text", None) or "").strip()
        raw_txt = re.sub(r"^```(?:json)?\s*", "", raw_txt)
        raw_txt = re.sub(r"\s*```$", "", raw_txt)
        parsed = json.loads(raw_txt)
        if isinstance(parsed, dict) and isinstance(parsed.get("nodes"), list) and len(parsed["nodes"]) >= 2:
            parsed["template_id"] = "ai_generated"
            return normalize_chatbot_payload(parsed, tenant_id=tenant_id)
    except Exception as exc:
        print(f"[Chatbot AI Generator Fallback]: {exc}")

    # Smart deterministic Turkish NLP fallback based on intent keywords
    if any(k in low for k in ["sipariş", "kargo", "mağaza", "e-ticaret", "eticaret", "iade"]):
        tpl_id = "ecommerce_order_assistant"
    elif any(k in low for k in ["satış", "teklif", "lead", "demo", "crm"]):
        tpl_id = "sales_lead_capture"
    elif any(k in low for k in ["teknik", "arıza", "destek", "ticket", "helpdesk"]):
        tpl_id = "technical_helpdesk_247"
    else:
        tpl_id = "corporate_support_appointment"

    bot = create_chatbot_from_template(tpl_id, tenant_id=tenant_id)
    bot["template_id"] = "ai_generated"
    if clean_prompt:
        title_guess = clean_prompt.split(".")[0].strip()[:44]
        if len(title_guess) >= 6:
            bot["name"] = f"AI Bot — {title_guess}"
        bot["description"] = clean_prompt[:180]
    channels = []
    if "whatsapp" in low:
        channels.append("whatsapp")
    if "web" in low or "site" in low:
        channels.append("webchat")
    if "instagram" in low:
        channels.append("instagram")
    if "telegram" in low:
        channels.append("telegram")
    if "facebook" in low:
        channels.append("facebook")
    if "mail" in low or "posta" in low:
        channels.append("email")
    if channels:
        bot["channels"] = channels
    return bot


def render_webchat_widget_js(api_origin: str) -> str:
    """
    Returns a clean, self-contained, zero-dependency embeddable Web Chatbot widget script
    that customers drop onto any website via:
      <script src="https://HOST/sdk/nornia-chatbot.js" data-bot="BOT_ID" async></script>
    """
    safe_origin = str(api_origin or "").rstrip("/")
    return f"""(function() {{
  if (window.__NORNIA_WEBCHAT_LOADED__) return;
  window.__NORNIA_WEBCHAT_LOADED__ = true;

  var scriptEl = document.currentScript || (function() {{
    var list = document.getElementsByTagName('script');
    for (var i = list.length - 1; i >= 0; i--) {{
      if ((list[i].src || '').indexOf('nornia-chatbot.js') !== -1) return list[i];
    }}
    return null;
  }})();

  var scriptUrl = scriptEl && scriptEl.src ? new URL(scriptEl.src, window.location.href) : null;
  var origin = (scriptEl && scriptEl.getAttribute('data-origin')) || (scriptUrl ? scriptUrl.origin : '{safe_origin}');
  var botId = (scriptEl && scriptEl.getAttribute('data-bot')) || (scriptUrl ? scriptUrl.searchParams.get('bot') : '') || '';
  var tenantId = (scriptEl && scriptEl.getAttribute('data-tenant')) || (scriptUrl ? scriptUrl.searchParams.get('tenant') : '') || 'tenant-default';

  var storageKey = 'nornia_webchat_sid_' + (botId || 'default');
  var sessionId = '';
  try {{ sessionId = localStorage.getItem(storageKey) || ''; }} catch (e) {{}}
  if (!sessionId) {{
    sessionId = 'wc-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    try {{ localStorage.setItem(storageKey, sessionId); }} catch (e) {{}}
  }}

  var cfg = {{
    brand_name: 'Nornia Asistan',
    subtitle: 'Genellikle saniyeler içinde yanıt verir',
    primary_color: '#4f46e5',
    position: 'right',
    welcome_bubble: 'Merhaba! Size nasıl yardımcı olabilirim?',
    placeholder: 'Mesajınızı yazın...'
  }};

  var host = document.createElement('div');
  host.id = 'nornia-webchat-root';
  document.body.appendChild(host);
  var root = host.attachShadow ? host.attachShadow({{ mode: 'open' }}) : host;

  var isOpen = false;
  var started = false;
  var knownMsgIds = {{}};
  var pollTimer = null;

  function renderShell() {{
    var isLeft = cfg.position === 'left';
    var sideCss = isLeft ? 'left: 20px;' : 'right: 20px;';
    root.innerHTML = '' +
      '<style>' +
      '  * {{ box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}' +
      '  .nw-launcher {{ position: fixed; bottom: 20px; ' + sideCss + ' z-index: 2147483000; display: flex; flex-direction: column; align-items: ' + (isLeft ? 'flex-start' : 'flex-end') + '; gap: 10px; }}' +
      '  .nw-bubble {{ background: #fff; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 16px; padding: 10px 14px; font-size: 13px; font-weight: 600; box-shadow: 0 12px 30px rgba(15,23,42,.12); max-width: 260px; cursor: pointer; }}' +
      '  .nw-btn {{ width: 58px; height: 58px; border-radius: 9999px; border: none; background: ' + cfg.primary_color + '; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 14px 32px rgba(15,23,42,.24); transition: transform .2s ease; }}' +
      '  .nw-btn:hover {{ transform: scale(1.06); }}' +
      '  .nw-panel {{ position: fixed; bottom: 90px; ' + sideCss + ' width: 370px; max-width: calc(100vw - 24px); height: 540px; max-height: calc(100vh - 120px); background: #fff; border-radius: 22px; box-shadow: 0 24px 60px rgba(15,23,42,.24); border: 1px solid #e2e8f0; display: none; flex-direction: column; overflow: hidden; z-index: 2147483001; }}' +
      '  .nw-panel.open {{ display: flex; }}' +
      '  .nw-head {{ background: ' + cfg.primary_color + '; color: #fff; padding: 16px 18px; display: flex; align-items: center; justify-content: space-between; }}' +
      '  .nw-head-title {{ font-size: 15px; font-weight: 800; line-height: 1.2; }}' +
      '  .nw-head-sub {{ font-size: 11px; opacity: .88; margin-top: 2px; }}' +
      '  .nw-close {{ width: 30px; height: 30px; border-radius: 9999px; border: 1px solid rgba(255,255,255,.28); background: rgba(255,255,255,.14); color: #fff; cursor: pointer; font-size: 16px; display: flex; align-items: center; justify-content: center; }}' +
      '  .nw-body {{ flex: 1; padding: 14px; overflow-y: auto; background: #f8fafc; display: flex; flex-direction: column; gap: 10px; }}' +
      '  .nw-msg {{ max-width: 84%; padding: 10px 13px; border-radius: 16px; font-size: 13px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }}' +
      '  .nw-msg.bot {{ align-self: flex-start; background: #fff; color: #0f172a; border: 1px solid #e2e8f0; border-bottom-left-radius: 4px; }}' +
      '  .nw-msg.user {{ align-self: flex-end; background: ' + cfg.primary_color + '; color: #fff; border-bottom-right-radius: 4px; }}' +
      '  .nw-btns {{ display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }}' +
      '  .nw-chip {{ border: 1px solid ' + cfg.primary_color + '; background: #fff; color: ' + cfg.primary_color + '; border-radius: 9999px; padding: 7px 12px; font-size: 12px; font-weight: 700; cursor: pointer; transition: all .15s; }}' +
      '  .nw-chip:hover {{ background: ' + cfg.primary_color + '; color: #fff; }}' +
      '  .nw-foot {{ padding: 10px 12px; background: #fff; border-top: 1px solid #e2e8f0; display: flex; gap: 8px; align-items: center; }}' +
      '  .nw-input {{ flex: 1; border: 1px solid #cbd5e1; border-radius: 12px; padding: 9px 12px; font-size: 13px; outline: none; color: #0f172a; }}' +
      '  .nw-send {{ border: none; background: ' + cfg.primary_color + '; color: #fff; border-radius: 12px; padding: 9px 14px; font-size: 12px; font-weight: 800; cursor: pointer; }}' +
      '</style>' +
      '<div class="nw-panel" id="nwPanel">' +
      '  <div class="nw-head">' +
      '    <div><div class="nw-head-title">' + cfg.brand_name + '</div><div class="nw-head-sub">' + cfg.subtitle + '</div></div>' +
      '    <button class="nw-close" id="nwClose" aria-label="Kapat">&times;</button>' +
      '  </div>' +
      '  <div class="nw-body" id="nwBody"></div>' +
      '  <form class="nw-foot" id="nwForm">' +
      '    <input class="nw-input" id="nwInput" placeholder="' + cfg.placeholder + '" autocomplete="off" />' +
      '    <button class="nw-send" type="submit">Gönder</button>' +
      '  </form>' +
      '</div>' +
      '<div class="nw-launcher">' +
      '  <div class="nw-bubble" id="nwBubble">' + cfg.welcome_bubble + '</div>' +
      '  <button class="nw-btn" id="nwToggle" aria-label="Sohbeti Aç">' +
      '    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
      '  </button>' +
      '</div>';

    var panel = root.getElementById('nwPanel');
    var body = root.getElementById('nwBody');
    var form = root.getElementById('nwForm');
    var input = root.getElementById('nwInput');
    var bubble = root.getElementById('nwBubble');
    var toggle = root.getElementById('nwToggle');
    var closeBtn = root.getElementById('nwClose');

    function appendMsg(role, text, buttons) {{
      var div = document.createElement('div');
      div.className = 'nw-msg ' + (role === 'user' ? 'user' : 'bot');
      div.textContent = text;
      body.appendChild(div);
      if (Array.isArray(buttons) && buttons.length > 0) {{
        var row = document.createElement('div');
        row.className = 'nw-btns';
        buttons.forEach(function(b) {{
          var cb = document.createElement('button');
          cb.type = 'button';
          cb.className = 'nw-chip';
          cb.textContent = b.label || b.value;
          cb.onclick = function() {{
            row.remove();
            sendMsg(b.label || b.value, b.value || b.label);
          }};
          row.appendChild(cb);
        }});
        body.appendChild(row);
      }}
      body.scrollTop = body.scrollHeight;
    }}

    function sendMsg(text, buttonVal, isInit) {{
      if (!isInit) appendMsg('user', text);
      fetch(origin + '/api/public/webchat/message', {{
        method: 'POST',
        headers: {{ 'Content-Type': 'application/json' }},
        body: JSON.stringify({{
          bot_id: botId,
          tenant_id: tenantId,
          visitor_id: sessionId,
          text: text,
          button_value: buttonVal || null,
          is_init: Boolean(isInit)
        }})
      }})
      .then(function(r) {{ return r.json(); }})
      .then(function(d) {{
        if (d && d.session_id) {{
          sessionId = d.session_id;
          try {{ localStorage.setItem(storageKey, sessionId); }} catch (e) {{}}
        }}
        if (d && d.reply_text) {{
          appendMsg('bot', d.reply_text, d.buttons || []);
        }}
        startPoll();
      }})
      .catch(function() {{
        appendMsg('bot', 'Bağlantı şu an kurulamadı, lütfen tekrar deneyin.');
      }});
    }}

    function startPoll() {{
      if (pollTimer) return;
      pollTimer = setInterval(function() {{
        if (!isOpen || !sessionId) return;
        fetch(origin + '/api/public/webchat/messages/' + encodeURIComponent(sessionId))
          .then(function(r) {{ return r.ok ? r.json() : null; }})
          .then(function(d) {{
            if (!d || !Array.isArray(d.messages)) return;
            d.messages.forEach(function(m) {{
              if (m.sender === 'human' && !knownMsgIds[m.id]) {{
                knownMsgIds[m.id] = true;
                appendMsg('bot', m.text);
              }}
            }});
          }})
          .catch(function() {{}});
      }}, 4000);
    }}

    function openChat() {{
      isOpen = true;
      panel.classList.add('open');
      if (bubble) bubble.style.display = 'none';
      if (!started) {{
        started = true;
        sendMsg('Merhaba', null, true);
      }}
    }}

    toggle.onclick = function() {{
      if (isOpen) {{ isOpen = false; panel.classList.remove('open'); }}
      else openChat();
    }};
    if (bubble) bubble.onclick = openChat;
    closeBtn.onclick = function() {{ isOpen = false; panel.classList.remove('open'); }};
    form.onsubmit = function(ev) {{
      ev.preventDefault();
      var val = (input.value || '').trim();
      if (!val) return;
      input.value = '';
      sendMsg(val, null, false);
    }};
  }}

  fetch(origin + '/api/public/webchat/config/' + encodeURIComponent(botId || 'default') + '?tenant_id=' + encodeURIComponent(tenantId))
    .then(function(r) {{ return r.ok ? r.json() : null; }})
    .then(function(d) {{
      if (d && d.web_widget) {{
        Object.assign(cfg, d.web_widget);
        if (d.bot_id) botId = d.bot_id;
      }}
      renderShell();
    }})
    .catch(function() {{ renderShell(); }});
}})();
"""
