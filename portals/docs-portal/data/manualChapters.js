import { CHAPTERS_BASLANGIC } from "./chapters/01_baslangic";
import { CHAPTERS_TEMSILCI_PANELI } from "./chapters/01b_temsilci_cagri_paneli";
import { CHAPTERS_OPERASYON } from "./chapters/02_operasyon";
import { CHAPTERS_YAPAY_ZEKA } from "./chapters/03_yapay_zeka";
import { CHAPTERS_SANTRAL_A } from "./chapters/04a_santral";
import { CHAPTERS_SANTRAL_B } from "./chapters/04b_santral";
import { CHAPTERS_CAGRI_YONLENDIRME } from "./chapters/05_cagri_yonlendirme";
import { CHAPTERS_RAPORLAR } from "./chapters/06_raporlar";
import { CHAPTERS_YONETIM_A } from "./chapters/07a_ayarlar";
import { CHAPTERS_YONETIM_B } from "./chapters/07b_sistem";
import { CHAPTERS_TEKNIK_MIMARI } from "./chapters/08_teknik_mimari";
import { CHAPTERS_YUKSEK_ERISILEBILIRLIK } from "./chapters/09_yuksek_erisilebilirlik";

import { EDIT_GUIDES_PART1 } from "./editGuides/part1_baslangic_operasyon_ai";
import { EDIT_GUIDES_PART2 } from "./editGuides/part2_santral_core";
import { EDIT_GUIDES_PART3 } from "./editGuides/part3_santral_rest_callflow";
import { EDIT_GUIDES_PART4 } from "./editGuides/part4_raporlar";
import { EDIT_GUIDES_PART5 } from "./editGuides/part5_yonetim_ayarlar";

const ALL_EDIT_GUIDES = {
  ...EDIT_GUIDES_PART1,
  ...EDIT_GUIDES_PART2,
  ...EDIT_GUIDES_PART3,
  ...EDIT_GUIDES_PART4,
  ...EDIT_GUIDES_PART5
};

export const MANUAL_META = {
  product: "Nornia IP PBX & AI Suite",
  version: "v3.20.0",
  updatedAt: "25 Aralık 2026",
  totalPages: 120,
  fullPdfPath: "/pdfs/nornia-kullanim-kilavuzu-tam.pdf"
};

export const REPORT_SUBGROUPS = [
  {
    id: "pbx",
    title: "Santral Raporları",
    badge: "Starter+",
    color: "sky",
    subtitle: "Temel IP santral çağrı trafiği, CDR, abone çağrı özeti, ses kayıtları, çalma grubu, dış hat, DID, VoIP ses kalitesi ve güvenlik raporları."
  },
  {
    id: "cc",
    title: "Çağrı Merkezi Raporları",
    badge: "Professional+",
    color: "emerald",
    subtitle: "Kuyruk/bekleme ve SLA dilimleri, kaçan çağrılar, yoğunluk, temsilci performansı, kronoloji, mola/puantaj, anket, FCR, omnichannel ve kampanya raporları."
  },
  {
    id: "ai",
    title: "Yapay Zeka & Analitik",
    badge: "Enterprise+",
    color: "purple",
    subtitle: "Özel rapor tasarımcısı, çağrı transkripti, duygu ve niyet analizi, otomatik QA, senaryo sadakati, akustik analiz, AI vs. İnsan ROI ve CEO özet raporları."
  }
];

const REPORT_BUCKET_ORDER = {
  pbx: [
    "rapor-pano",
    "rapor-cdr",
    "rapor-abone-ozeti",
    "rapor-direkt-cevapsiz",
    "rapor-ses-kayitlari",
    "rapor-ses-kaydi-erisim",
    "rapor-calma-grubu",
    "rapor-hat-kapasite",
    "rapor-did",
    "rapor-operator-dakika",
    "rapor-hatali-cagri",
    "rapor-ivr-terk",
    "rapor-aktarma-bekletme",
    "rapor-departman-toplama",
    "rapor-yonlendirme-gsm",
    "rapor-voip-kalite-mos",
    "rapor-sesli-posta",
    "rapor-konferans-kullanim",
    "rapor-acil-durum-bildirim",
    "rapor-engellenen-ihlal"
  ],
  cc: [
    "rapor-kuyruk-bekleme",
    "rapor-kuyruk-sla",
    "rapor-kacan-cagri",
    "rapor-yogunluk",
    "rapor-temsilci-performans",
    "rapor-temsilci-kronolojisi",
    "rapor-mola-puantaj",
    "rapor-temsilci-notlari",
    "rapor-sonuc-kodlari",
    "rapor-anket-csat",
    "rapor-fcr",
    "rapor-tekrar-arayanlar",
    "rapor-supervizor-denetim",
    "rapor-omnichannel-sla",
    "rapor-kampanya-geri-arama"
  ],
  ai: [
    "ozel-rapor-tasarimcisi",
    "rapor-cagri-transkripti",
    "rapor-duygu-analizi",
    "rapor-duygu-isi-haritasi",
    "rapor-niyet-raporu",
    "rapor-kalite-degerlendirmeleri",
    "rapor-kelime-bulutu",
    "rapor-musteri-cile-noktalari",
    "rapor-senaryo-sadakati",
    "rapor-sessizlik-soz-kesme",
    "rapor-ai-insan-roi",
    "rapor-ceo-ozeti",
    "rapor-ai-randevu-rag",
    "rapor-verimlilik-ab"
  ]
};

export const MANUAL_GROUPS = [
  {
    id: "baslangic",
    title: "Başlangıç & Kurulum",
    subtitle: "Sunucunun ilk kurulumu, başlangıç sihirbazı, masaüstü/mobil uygulamalar ve kişisel profil ayarları.",
    color: "indigo"
  },
  {
    id: "temsilci-paneli",
    title: "Temsilci Çağrı Paneli",
    subtitle: "Çağrı merkezi temsilcileri ve ofis kullanıcıları için oturum, mola, Web Telefon ve günlük kullanım rehberi.",
    color: "cyan"
  },
  {
    id: "operasyon",
    title: "Operasyon & İzleme",
    subtitle: "Santral sağlığı, anlık çağrı takibi, Wallboard, canlı müdahale, ortak gelen kutusu ve bütçe izleme ekranları.",
    color: "emerald"
  },
  {
    id: "yapay-zeka",
    title: "Yapay Zeka & Bilgi Bankası",
    subtitle: "Sesli asistanlar, kalite triyajı, çok kanallı chatbot stüdyosu, bilgi bankası ve iş kuralları.",
    color: "purple"
  },
  {
    id: "santral",
    title: "Santral Yönetimi",
    subtitle: "Kullanıcılar, dış hatlar, arama kuralları, kuyruklar, çalma grupları, oto provizyon ve acil bildirimler.",
    color: "sky"
  },
  {
    id: "cagri-yonlendirme",
    title: "Çağrı Akışı & Yönlendirme",
    subtitle: "Görsel IVR akışları, mesai ve tatil takvimi, dış arama kampanyaları ve randevu yönetimi.",
    color: "amber"
  },
  {
    id: "raporlar",
    title: "Raporlar & Analiz",
    subtitle: "Santral Raporları (Starter+), Çağrı Merkezi Raporları (Professional+) ve Yapay Zeka & Analitik (Enterprise+) kategorilerine ayrılmış tüm kurumsal raporlar.",
    color: "rose",
    subGroups: REPORT_SUBGROUPS
  },
  {
    id: "yonetim",
    title: "Yönetim & Sistem Ayarları",
    subtitle: "Ağ, NAT, lisans, roller, KVKK, entegrasyonlar, Otel PMS, yedekleme ve güvenlik yapılandırmaları.",
    color: "slate"
  },
  {
    id: "teknik-mimari",
    title: "Teknik Mimari & Geliştirici",
    subtitle: "Servis ve port haritası, ses/çağrı akışı, AudioSocket, Nornia Connect tüneli, veritabanı ve SDK rehberi.",
    color: "indigo"
  }
];

const scheduledReportChapter = CHAPTERS_SANTRAL_B.find((c) => c.id === "zamanlanmis-raporlar");
const SANTRAL_B_WITHOUT_SCHEDULED = CHAPTERS_SANTRAL_B.filter((c) => c.id !== "zamanlanmis-raporlar");

const reportById = new Map(CHAPTERS_RAPORLAR.map((c) => [c.id, c]));
const categorizedReportChapters = [];
const assignedReportIds = new Set();

if (scheduledReportChapter) {
  categorizedReportChapters.push({
    ...scheduledReportChapter,
    groupId: "raporlar",
    subGroupId: null,
    category: "Raporlar & Analiz",
    menuPath: "Raporlar & Analiz → Zamanlanmış Raporlar"
  });
}

for (const sg of REPORT_SUBGROUPS) {
  const orderedIds = REPORT_BUCKET_ORDER[sg.id] || [];
  orderedIds.forEach((rid, rIdx) => {
    const ch = reportById.get(rid);
    if (!ch) return;
    assignedReportIds.add(rid);
    const leafLabel = ch.shortTitle || ch.title;
    categorizedReportChapters.push({
      ...ch,
      groupId: "raporlar",
      subGroupId: sg.id,
      subGroupTitle: sg.title,
      category: `Raporlar & Analiz → ${sg.title}`,
      menuPath: `Raporlar & Analiz → ${sg.title} → ${leafLabel}`,
      badge: `${sg.title} • ${sg.badge} (${rIdx + 1}/${orderedIds.length})`
    });
  });
}

// Safety net: keep any future report chapter that wasn't explicitly placed in REPORT_BUCKET_ORDER
CHAPTERS_RAPORLAR.forEach((ch) => {
  if (!assignedReportIds.has(ch.id)) {
    categorizedReportChapters.push({
      ...ch,
      groupId: "raporlar",
      subGroupId: "pbx",
      subGroupTitle: "Santral Raporları"
    });
  }
});

const RAW_CHAPTERS = [
  ...CHAPTERS_BASLANGIC,
  ...CHAPTERS_TEMSILCI_PANELI,
  ...CHAPTERS_OPERASYON,
  ...CHAPTERS_YAPAY_ZEKA,
  ...CHAPTERS_SANTRAL_A,
  ...SANTRAL_B_WITHOUT_SCHEDULED,
  ...CHAPTERS_CAGRI_YONLENDIRME,
  ...categorizedReportChapters,
  ...CHAPTERS_YONETIM_A,
  ...CHAPTERS_YONETIM_B,
  ...CHAPTERS_TEKNIK_MIMARI
];

export const MANUAL_CHAPTERS = RAW_CHAPTERS.map((ch, idx) => {
  const guide = ALL_EDIT_GUIDES[ch.id] || {};
  return {
    ...ch,
    number: String(idx + 1).padStart(2, "0"),
    editFormSections: guide.editFormSections || ch.editFormSections || []
  };
});

// Menüde ve genel aramada görünmeyen, yalnızca doğrudan URL ile erişilen gizli/özel sayfalar
// (/nornia-spark, /nornia-midgard, /nornia-odin)
export const DIRECT_ACCESS_CHAPTERS = CHAPTERS_YUKSEK_ERISILEBILIRLIK.map((ch) => {
  const guide = ALL_EDIT_GUIDES[ch.id] || {};
  return {
    ...ch,
    hidden: true,
    editFormSections: guide.editFormSections || ch.editFormSections || []
  };
});

export const ALL_CHAPTERS = [...MANUAL_CHAPTERS, ...DIRECT_ACCESS_CHAPTERS];

export function getChapterById(slug) {
  return ALL_CHAPTERS.find((c) => c.id === slug) || null;
}
