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
  version: "v3.18.0",
  updatedAt: "9 Aralık 2026",
  totalPages: 118,
  fullPdfPath: "/pdfs/nornia-kullanim-kilavuzu-tam.pdf"
};

export const MANUAL_GROUPS = [
  {
    id: "baslangic",
    title: "Başlangıç & Kurulum",
    subtitle: "Kurulum dokümanı (ISO indir, kaynak hesaplayıcı, script kurulum), İlk Kurulum Sihirbazı (/setup), Uygulamalar (Masaüstü & Mobil) ve Profil Ayarları",
    color: "indigo"
  },
  {
    id: "temsilci-paneli",
    title: "Temsilci Çağrı Paneli (Kullanıcı Rehberi)",
    subtitle: "Tüm son kullanıcı & temsilci rehberi: Oturum/Mola, 10 sekmenin tamamı ve gelen/aktif/transfer/konferans/çift hat/ACW çağrı ekranları",
    color: "cyan"
  },
  {
    id: "operasyon",
    title: "Operasyon & İzleme",
    subtitle: "Santral Panosu, AI Pano, Wallboard, Canlı Çağrı Müdahale, Ortak Gelen Kutusu (Omnichannel) ve API Bütçe",
    color: "emerald"
  },
  {
    id: "yapay-zeka",
    title: "Yapay Zeka & Bilgi",
    subtitle: "AI Konfigürasyon Asistanı, Sesli AI Temsilciler, Omnichannel Chatbot Stüdyosu (Web Widget & 6 Kanal), RAG Bilgi Bankası ve Kurallar",
    color: "purple"
  },
  {
    id: "santral",
    title: "Santral",
    subtitle: "Kullanıcılar, Anonslar, Çalma Grupları, ACD Kuyruk, Oto Provizyon (Cisco SIP 8961 & SCCP), Acil Durum Bildirim Merkezi, Kurallar, Trunk, Konferans ve tüm PBX modülleri",
    color: "sky"
  },
  {
    id: "cagri-yonlendirme",
    title: "Çağrı & Yönlendirme",
    subtitle: "Görsel Arama Akışları (CallFlow — Dahili Tuşlama & Tuş Bazlı Zaman Dilimi), Mesai/Tatiller, Dış Arama (Dialer) ve Randevu Takvimi",
    color: "amber"
  },
  {
    id: "raporlar",
    title: "Çağrı Raporları & Analiz (48 Rapor)",
    subtitle: "48 ayrı kurumsal rapor: Acil Durum Bildirim & En'ler, Starter IP Santral Raporları (Abone Özeti, Direkt Cevapsız, Çalma Grubu), CDR, Ses Kayıtları, AI Analitik/QA, Puantaj/WFM, SLA ve VoIP MOS",
    color: "rose"
  },
  {
    id: "yonetim",
    title: "Yönetim & Sistem Ayarları",
    subtitle: "Starter/Pro/Enterprise Lisans Paketleri, Santral/NAT & 112 Alarmı, Zil Sesi Profilleri (Alert-Info), Ağ/Nornia Connect, Multi-Site, Roller/KVKK/LDAP, AI/Kanal/CSAT, Otel & PMS, sngrep ve Güvenlik",
    color: "slate"
  },
  {
    id: "teknik-mimari",
    title: "Teknik Mimari & Sistem Dokümantasyonu",
    subtitle: "Çalışan tüm servisler, port/bağlantı haritası, SIP/WebRTC/AMI çağrı akışı, AudioSocket AI, Canlı Çeviri, Tünel ve PostgreSQL",
    color: "indigo"
  }
];

const RAW_CHAPTERS = [
  ...CHAPTERS_BASLANGIC,
  ...CHAPTERS_TEMSILCI_PANELI,
  ...CHAPTERS_OPERASYON,
  ...CHAPTERS_YAPAY_ZEKA,
  ...CHAPTERS_SANTRAL_A,
  ...CHAPTERS_SANTRAL_B,
  ...CHAPTERS_CAGRI_YONLENDIRME,
  ...CHAPTERS_RAPORLAR,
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
