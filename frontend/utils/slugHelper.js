// Map of tab codes to clean Turkish URL slugs
export const TAB_TURKISH_SLUGS = {
  "dashboard": "pano",
  "wallboard": "canli-wallboard",
  "realtime-calls": "canli-cagri-izleme",
  "call-center": "cagri-merkezi",
  "omnichannel": "coklu-kanal",
  "api-budgets": "api-butce-ve-tuketim",
  "ai-agents": "yapay-zeka-temsilcileri",
  "cx-voc-suite": "musteri-deneyimi-cx-voc",
  "rag-kb": "bilgi-bankasi",
  "rule-editor": "kural-editoru",
  "users": "kullanicilar",
  "announcements": "anonslar",
  "acd-queues": "kuyruklar",
  "ring-groups": "calma-gruplari",
  "auto-provision": "otomatik-kurulum",
  "outbound-rules": "giden-arama-kurallari",
  "inbound-rules": "gelen-arama-kurallari",
  "call-pickup-groups": "cagri-toplama-gruplari",
  "subscriber-groups": "abone-gruplari",
  "bulk-config": "toplu-konfigurasyon",
  "contacts": "rehber",
  "trunks": "dis-hatlar-sip-trunk",
  "conferences": "konferans-odalari",
  "emergency-alerts": "acil-durum-bildirim-merkezi",
  "speed-dial": "hizli-arama",
  "blacklist": "karaliste",
  "scheduled-reports": "zamanlanmis-raporlar",
  "call-flow": "arama-akislari",
  "work-hours": "mesai-ve-tatiller",
  "dialer": "dis-arama-dialer",
  "calendar": "takvim",
  "reports-pano": "raporlar-pano",
  "reports-cdr": "raporlar-detayli-cagri",
  "reports-audio": "raporlar-ses-kayitlari",
  "reports-recording-access": "raporlar-ses-kaydi-erisim-dinleme",
  "reports-transcripts": "raporlar-ses-dokumleri",
  "reports-qa": "raporlar-kalite-degerlendirme",
  "reports-survey": "anket-raporlari",
  "reports-intent": "niyet-raporu",
  "reports-did": "did-raporu",
  "reports-trunk-minutes": "operator-dakika-paket-raporu",
  "reports-breaks-attendance": "mola-ve-puantaj-raporu",
  "reports-omnichannel": "omnichannel-kanal-sla-raporu",
  "reports-disposition": "cagri-sonuc-kodlari-raporu",
  "reports-dialer-callback": "kampanya-ve-geri-arama-raporu",
  "reports-queue-sla": "kuyruk-sla-ve-hiz-dilimleri",
  "reports-ring-group": "calma-grubu-raporu",
  "reports-emergency-alerts": "acil-durum-bildirim-raporu",
  "reports-subscriber-summary": "abone-cagri-ozeti",
  "reports-direct-missed": "dogrudan-cevapsiz-raporu",
  "reports-repeat-callers": "tekrar-eden-arayanlar-raporu",
  "reports-dept-pickup": "departman-ve-cagri-toplama-raporu",
  "reports-voip-quality": "voip-ses-kalitesi-mos-raporu",
  "reports-forwarding-gsm": "yonlendirme-ve-gsm-raporu",
  "reports-supervisor-audit": "supervizor-dinleme-mudahale-raporu",
  "reports-blacklist-security": "engellenen-cagri-ve-ihlal-raporu",
  "reports-ai-appointments-rag": "ai-randevu-ve-rag-raporu",
  "reports-voicemail": "sesli-posta-voicemail-raporu",
  "reports-conferences": "konferans-odasi-kullanim-raporu",
  "reports-custom-builder": "ozel-rapor-tasarimcisi",
  "reports-ab-testing": "verimlilik-karsilastirmasi-raporu",
  "reports-agent-status-timeline": "temsilci-kronolojisi-raporu",
  "reports-ceo-summary": "ceo-ozet-raporu",
  "reports-compliance": "senaryo-sadakati-raporu",
  "reports-fcr": "ilk-aramada-cozum-fcr-raporu",
  "reports-friction": "musteri-cile-noktalari-raporu",
  "reports-invalid-calls": "hatali-ve-eslesmeyen-cagri-raporu",
  "reports-ivr-drop": "ivr-terk-orani-raporu",
  "reports-missed": "kacan-cagri-analizi-raporu",
  "reports-notes": "temsilci-notlari-raporu",
  "reports-perf": "temsilci-performans-kpi-raporu",
  "reports-queue": "kuyruk-ve-bekleme-analitigi",
  "reports-roi": "ai-vs-insan-roi-raporu",
  "reports-sentiment": "duygu-analizi-raporu",
  "reports-sentiment-heat": "duygu-isi-haritasi-raporu",
  "reports-silence": "sessizlik-ve-soz-kesme-raporu",
  "reports-traffic-load": "yogunluk-raporu",
  "reports-transfer-hold": "aktarma-ve-bekletme-raporu",
  "reports-trunk": "hat-kapasite-raporu",
  "reports-wordcloud": "kelime-bulutu-ve-trendler",
  "ai-config-assistant": "ai-konfigurasyon-asistani",
  "sip-debugger": "sip-izleyici",
  "troubleshooting": "sorun-inceleme",
  "event-logs": "olay-gunlukleri",
  "security": "guvenlik-kalkani",
  "changelog": "surum-notlari",
  "settings": "ayarlar",
  "system-status": "sistem-durumu"
};

// Reverse map (Turkish Slug -> Internal Tab Code)
const SLUG_TO_TAB = Object.fromEntries(
  Object.entries(TAB_TURKISH_SLUGS).map(([tab, slug]) => [slug, tab])
);

export function getTurkishSlugForTab(tab) {
  return TAB_TURKISH_SLUGS[tab] || tab;
}

export function getTabFromTurkishSlug(slug) {
  return SLUG_TO_TAB[slug] || slug;
}

// Map of Settings subtab codes to clean Turkish URL slugs
export const SUBTAB_TURKISH_SLUGS = {
  "pbx": "santral-ayarlari",
  "server-network": "sunucu-ag-ayarlari",
  "server-control": "sunucu-servis-yonetimi",
  "ras-settings": "nornia-connect",
  "federation-multisite": "cok-subeli-santral",
  "ha-cluster": "yuksek-erisilebilirlik-ha",
  "server-ssh": "sunucu-web-ssh-terminali",
  "trunks": "dis-hatlar",
  "channels": "kanal-ayarlari",
  "omnichannel-csat": "omnichannel-csat",
  "hotel-pms": "otel-pms",
  "breaks": "mola-tanimlari",
  "work-hours": "mesai-ve-tatiller",
  "bulk-config": "toplu-konfigurasyon",
  "api-management": "dis-api-ve-anahtar-yonetimi",
  "api-rate-limit": "api-hiz-limiti",
  "error-center": "merkezi-hata-yonetimi",
  "uat-qa-center": "kabul-testi-qa",
  "users": "kullanici-yonetimi",
  "roles": "rol-ve-yetkiler",
  "kvkk-consent": "kvkk-gizlilik-onayi",
  "tenants": "musteri-lisanslari",
  "ai_providers": "yapay-zeka-saglayicilari",
  "ai-providers": "yapay-zeka-saglayicilari",
  "ai-task-routing": "ai-gorev-yonlendirme",
  "api_budgets": "api-butceleri",
  "nat": "nat-ayarlari",
  "email-notifications": "email-bildirimleri",
  "restore-points": "geri-yukleme-noktasi",
  "active-directory": "active-directory-ldap",
  "crm-integrations": "hazir-crm-entegrasyonlari",
  "datetime-settings": "tarih-saat",
  "autoprovision-templates": "otoprovizyon-sablonlari",
  "backup": "sistem-yedekleme",
  "canned-responses": "hizli-cevaplar",
  "emotion-management": "dinamik-duygu-yonetimi",
  "lang-detect": "otomatik-dil-algilama",
  "license": "lisans-ve-anahtar",
  "locations": "lokasyon-ve-departmanlar",
  "numbering-plan": "numara-plani",
  "distinctive-ring": "zil-profilleri",
  "qa": "cagri-kalite-kontrol",
  "recording-retention": "kayit-ve-saklama-sistemi",
  "roi-settings": "roi-rapor-ayarlari",
  "ssl": "ssl-sertifikalari",
  "sticky-routing": "son-gorustugu-temsilci",
  "universal-api": "evrensel-api-sihirbazi",
  "voice-biometrics": "biyometrik-ses-analizi",
  "whisper-management": "ai-fisildama-yonetimi",
  "version": "sistem-versiyonu"
};

const SLUG_TO_SUBTAB = Object.fromEntries(
  Object.entries(SUBTAB_TURKISH_SLUGS).map(([subtab, slug]) => [slug, subtab])
);

export function getTurkishSlugForSubtab(subtab) {
  return SUBTAB_TURKISH_SLUGS[subtab] || subtab;
}

export function getSubtabFromTurkishSlug(slug) {
  return SLUG_TO_SUBTAB[slug] || slug;
}
