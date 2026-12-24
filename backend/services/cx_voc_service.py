"""
Nornia CX / VoC Suite — Core Service Engine (Licensable Add-On Module)
Covers all 3 phases:
  - Phase 1: Multi-question branching Survey Studio (NPS/CSAT/CES) + Closed-Loop Case/Ticket & SLA
  - Phase 2: Anonymous Employee Experience (EX / eNPS) with min-group anonymity shield
  - Phase 3: Brand Reputation Hub (Official APIs + Universal Webhook) & Competitive Intelligence
"""

from __future__ import annotations

import datetime
import hashlib
import secrets
from typing import Any, Dict, List, Optional, Tuple

TOPIC_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "Kargo & Teslimat": ("kargo", "teslimat", "gecik", "paket", "hasar", "kurye", "ulaşmadı", "geç geldi", "eksik ürün"),
    "Fiyat & Fatura": ("fiyat", "pahalı", "fatura", "ücret", "iade", "ödeme", "indirim", "tutar", "kampanya", "maliyet"),
    "Müşteri Hizmetleri": ("temsilci", "müşteri hizmet", "çağrı", "telefon", "kaba", "ilgisiz", "yardımcı", "nazik", "çözüm", "destek"),
    "Hız & Bekleme": ("bekle", "yavaş", "uzun sürdü", "sıra", "hızlı", "anında", "zaman", "gecikme", "bağlanamadım"),
    "Ürün & Kalite": ("kalite", "bozuk", "arızalı", "çalışmıyor", "sağlam", "mükemmel", "beğendim", "kusurlu", "kırık"),
    "Dijital & Uygulama": ("uygulama", "web", "site", "giriş", "hata", "çöktü", "arayüz", "mobil", "şifre", "link"),
}

POSITIVE_WORDS = (
    "harika", "mükemmel", "teşekkür", "memnun", "süper", "hızlı", "nazik", "ilgili",
    "başarılı", "tavsiye", "çok iyi", "güzel", "sorunsuz", "çözüldü", "profesyonel",
)
NEGATIVE_WORDS = (
    "berbat", "rezalet", "kötü", "memnun değil", "şikayet", "gecikti", "ulaşamadım",
    "bozuk", "kaba", "ilgisiz", "iptal", "pişman", "çözülmedi", "vasat", "pahalı", "asla",
)

SURVEY_TEMPLATES: List[Dict[str, Any]] = [
    {
        "title": "Çağrı Sonrası Müşteri Memnuniyeti & NPS Anketi",
        "description": "Görüşme kapandıktan sonra müşteriye otomatik gönderilen dallanan NPS + CSAT + kök neden anketi.",
        "survey_type": "cx_nps",
        "is_anonymous": False,
        "min_anon_group_size": 5,
        "channels": ["web", "whatsapp", "sms", "email"],
        "auto_trigger": "call_end",
        "low_score_auto_case": True,
        "default_case_department": "Müşteri İlişkileri",
        "default_sla_hours": 4,
        "thank_you_message": "Görüşünüz bizim için çok değerli. Geri bildiriminiz kaydedildi!",
        "questions": [
            {
                "id": "q_nps",
                "type": "nps",
                "text": "Hizmetimizi bir arkadaşınıza veya meslektaşınıza tavsiye etme olasılığınız nedir? (0-10)",
                "required": True,
                "options": [],
            },
            {
                "id": "q_csat",
                "type": "csat",
                "text": "Az önce gerçekleştirdiğiniz görüşmeden genel olarak ne kadar memnun kaldınız?",
                "required": True,
                "options": [],
            },
            {
                "id": "q_reason_low",
                "type": "choice",
                "text": "Deneyiminizi olumsuz etkileyen ana konu hangisiydi?",
                "required": False,
                "options": ["Bekleme Süresi", "Çözüm Yetersizliği", "Temsilci İletişimi", "Fiyat / Fatura", "Kargo / Teslimat", "Diğer"],
                "branch_if": {"source_question_id": "q_nps", "operator": "lte", "value": 6},
            },
            {
                "id": "q_comment",
                "type": "text",
                "text": "Eklemek istediğiniz bir öneri veya detay var mı?",
                "required": False,
                "options": [],
            },
        ],
    },
    {
        "title": "Müşteri Çaba Skoru (CES) & Hızlı Destek Ölçümü",
        "description": "Destek/WhatsApp talebi çözüldükten sonra müşterinin sonuca ne kadar kolay ulaştığını ölçer.",
        "survey_type": "cx_ces",
        "is_anonymous": False,
        "min_anon_group_size": 5,
        "channels": ["web", "whatsapp", "email"],
        "auto_trigger": "chat_end",
        "low_score_auto_case": True,
        "default_case_department": "Operasyon",
        "default_sla_hours": 8,
        "thank_you_message": "Geri bildiriminiz için teşekkürler!",
        "questions": [
            {
                "id": "q_ces",
                "type": "ces",
                "text": "Talebinizin çözülmesi ne kadar kolaydı? (1: Çok Zor — 7: Çok Kolay)",
                "required": True,
                "options": [],
            },
            {
                "id": "q_csat",
                "type": "csat",
                "text": "Genel destek deneyimimize kaç yıldız verirsiniz?",
                "required": True,
                "options": [],
            },
            {
                "id": "q_comment",
                "type": "text",
                "text": "Süreci sizin için nasıl daha kolay hale getirebiliriz?",
                "required": False,
                "options": [],
            },
        ],
    },
    {
        "title": "Aylık Çalışan Bağlılığı & Nabız Anketi (Anonim eNPS)",
        "description": "İK ve ekip liderleri için tam anonim çalışan deneyimi (EX) nabız ölçümü. 5 kişi altı departmanlar gizlilik gereği maskelenir.",
        "survey_type": "ex_enps",
        "is_anonymous": True,
        "min_anon_group_size": 5,
        "channels": ["web", "email"],
        "auto_trigger": "manual",
        "low_score_auto_case": False,
        "default_case_department": "İnsan Kaynakları",
        "default_sla_hours": 48,
        "thank_you_message": "Yanıtınız tamamen anonim olarak kaydedildi. Katkınız için teşekkürler!",
        "questions": [
            {
                "id": "q_enps",
                "type": "nps",
                "text": "Şirketimizi çalışılacak iyi bir yer olarak yakınlarınıza tavsiye eder misiniz? (0-10)",
                "required": True,
                "options": [],
            },
            {
                "id": "q_team",
                "type": "csat",
                "text": "Ekip içi iletişim, araçlar ve yönetici desteğinden ne kadar memnunsunuz?",
                "required": True,
                "options": [],
            },
            {
                "id": "q_improve",
                "type": "choice",
                "text": "Önümüzdeki çeyrekte öncelik vermemizi istediğiniz alan hangisi?",
                "required": False,
                "options": ["İş Yükü & Vardiya", "Eğitim & Kariyer", "Teknik Altyapı & Araçlar", "İletişim & Kültür", "Ücret & Yan Haklar"],
            },
            {
                "id": "q_comment",
                "type": "text",
                "text": "Anonim olarak paylaşmak istediğiniz öneri veya geri bildirimler:",
                "required": False,
                "options": [],
            },
        ],
    },
]


def generate_invite_token() -> str:
    return secrets.token_urlsafe(12).replace("-", "").replace("_", "")[:16]


def generate_case_no() -> str:
    now = datetime.datetime.utcnow()
    rnd = secrets.token_hex(2).upper()
    return f"CX-{now.strftime('%Y%m')}-{rnd}"


def hash_respondent(tenant_id: str, survey_id: int, contact: str) -> str:
    raw = f"{tenant_id}:{survey_id}:{str(contact or '').strip().lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def analyze_feedback_text(
    text: str,
    nps_score: Optional[int] = None,
    csat_score: Optional[int] = None,
    rating: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Fast, zero-latency Turkish NLP sentiment, topic & attribute scorer.
    Works 100% deterministically even in air-gapped on-premise deployments.
    """
    low = str(text or "").lower()
    topics: List[str] = []
    attributes: Dict[str, int] = {}

    pos_hits = sum(1 for w in POSITIVE_WORDS if w in low)
    neg_hits = sum(1 for w in NEGATIVE_WORDS if w in low)

    # Determine base sentiment score (0..100) from numeric ratings + text polarity
    base_score = 65
    if rating is not None:
        base_score = int(max(10, min(100, rating * 20)))
    elif nps_score is not None:
        base_score = int(max(5, min(100, nps_score * 10)))
    elif csat_score is not None:
        base_score = int(max(10, min(100, csat_score * 20)))

    base_score = max(5, min(100, base_score + (pos_hits * 8) - (neg_hits * 12)))

    for topic, kws in TOPIC_KEYWORDS.items():
        if any(kw in low for kw in kws):
            topics.append(topic)
            attributes[topic] = base_score

    if not topics:
        topics = ["Genel Deneyim"]
        attributes["Genel Deneyim"] = base_score

    if base_score >= 70:
        sentiment = "positive"
    elif base_score <= 45:
        sentiment = "negative"
    else:
        sentiment = "neutral"

    snippet = str(text or "").strip()
    summary = (snippet[:140] + "...") if len(snippet) > 140 else snippet
    if not summary:
        summary = f"Otomatik skor analizi ({', '.join(topics[:2])})"

    return {
        "sentiment": sentiment,
        "score_100": base_score,
        "topics": topics,
        "attributes": attributes,
        "summary": summary,
    }


def generate_review_reply_suggestion(
    author_name: str,
    rating: int,
    review_text: str,
    topics: List[str],
    brand_name: str = "Ekibimiz",
) -> str:
    author = (author_name or "Değerli Müşterimiz").strip()
    topic_str = topics[0] if topics else "hizmet sürecimiz"
    if rating >= 4:
        return (
            f"Merhaba {author}, güzel değerlendirmeniz ve {rating} yıldızlı desteğiniz için çok teşekkür ederiz! "
            f"{topic_str} konusunda memnun kalmanız bizi çok mutlu etti. Her zaman yanınızdayız. — {brand_name}"
        )
    if rating == 3:
        return (
            f"Merhaba {author}, değerli geri bildiriminiz için teşekkür ederiz. "
            f"{topic_str} alanındaki deneyiminizi daha da iyileştirmek için ekibimizle paylaşım yaptık. "
            f"Detayları görüşmek isterseniz bize her zaman ulaşabilirsiniz. — {brand_name}"
        )
    return (
        f"Merhaba {author}, yaşadığınız olumsuz deneyim için içtenlikle üzgünüz. "
        f"{topic_str} ile ilgili ilettiğiniz konuyu öncelikli inceleme kaydına aldık. "
        f"Sorununuzu en kısa sürede telafi edebilmemiz için müşteri ilişkileri ekibimiz sizinle iletişime geçecektir. — {brand_name}"
    )


def compute_nps(scores: List[int]) -> Optional[int]:
    valid = [s for s in scores if s is not None and 0 <= s <= 10]
    if not valid:
        return None
    promoters = sum(1 for s in valid if s >= 9)
    detractors = sum(1 for s in valid if s <= 6)
    return round(((promoters - detractors) / len(valid)) * 100)


def map_topic_to_department(topics: List[str], default_dept: str = "Müşteri İlişkileri") -> str:
    if not topics:
        return default_dept
    first = topics[0]
    mapping = {
        "Kargo & Teslimat": "Lojistik & Operasyon",
        "Fiyat & Fatura": "Finans & Faturalama",
        "Müşteri Hizmetleri": "Çağrı Merkezi Kalite",
        "Hız & Bekleme": "Çağrı Merkezi Operasyon",
        "Ürün & Kalite": "Ürün & Kalite Yönetimi",
        "Dijital & Uygulama": "BT & Dijital Kanallar",
    }
    return mapping.get(first, default_dept)
