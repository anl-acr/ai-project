import React, { useState, useEffect } from "react";
import { Plus, Trash2, Edit2, X, Shield, Search, Check, CheckCircle, Smartphone, Server, Coffee, User, Users, UserCheck, Terminal, HardDrive, Lock, Unlock, Eye, Edit3, Trash, GitBranch, Bot, MessageSquare, BookOpen, FileText, Cable, Fingerprint, Volume2, ArrowUpRight, PhoneCall, Network, Mail, RotateCcw, Activity, Monitor, Database, Sliders, Calendar, Clock, MapPin, Hash, Shuffle, Languages, Heart, Sparkles, Headphones, Mic, AlertTriangle, Power, Building2, Bell, BellRing } from "lucide-react";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import { useTheme } from "../../utils/theme";

export const CALL_MONITOR_PERMS = [
  { id: "call_monitor:listen", name: "Fısıldama / Dinleme (Sessiz Dinle)" },
  { id: "call_monitor:whisper", name: "Sufle Verme (Temsilciye / AI'a Fısılda)" },
  { id: "call_monitor:barge", name: "Araya Girme (Çağrıya Dahil Ol)" }
];

export const SUPERVISOR_SUB_PERMS = [
  { id: "supervisor:agent_status", name: "Canlı Temsilci Durum Müdahalesi (Müsait / Molaya Çıkar / Moladan Döndür)" },
  { id: "supervisor:agent_logout", name: "Temsilci Oturum Kapatma (Sistemden Çıkar / Logout)" },
  { id: "supervisor:scope_filter", name: "Rapor & Yönetim Filtresi (Yönetilen Temsilci ve Kuyruk Seçimi)" }
];

export const DEFAULT_SUPERVISOR_SUB_PERMS = SUPERVISOR_SUB_PERMS.map((p) => p.id);

export const WALLBOARD_SUB_PERMS = [
  { id: "wallboard:tv_mode", name: "TV / Kiosk Modu (Tam Ekran & Büyük Punto İzleme)" }
];
export const DEFAULT_WALLBOARD_SUB_PERMS = WALLBOARD_SUB_PERMS.map((p) => p.id);

export const LIVE_TRANSLATOR_SUB_PERMS = [
  { id: "call_panel:live_translation", name: "Anlık Konuşmayı Metne Dönüştürme (Müşteri Konuşması → Türkçe Metin)" },
  { id: "call_panel:voice_interpreter", name: "Anlık Sesli Çeviri & Çift Yönlü Tercüman (Gerçek Zamanlı Sesli TR ↔ Yabancı Dil)" }
];

export const DEFAULT_LIVE_TRANSLATOR_SUB_PERMS = LIVE_TRANSLATOR_SUB_PERMS.map((p) => p.id);

export const PROFILE_SETTINGS_SUB_PERMS = [
  { id: "profile_settings:profile", tabId: "profile", name: "Avatar & Tema" },
  { id: "profile_settings:landing", tabId: "landing", name: "Başlangıç Ekranı" },
  { id: "profile_settings:profiles", tabId: "profiles", name: "Profiller & Yönlendirme" },
  { id: "profile_settings:hardware", tabId: "hardware", name: "Donanım" },
  { id: "profile_settings:shortcuts", tabId: "shortcuts", name: "Klavye Kısayolları" },
  { id: "profile_settings:hotdesk", tabId: "hotdesk", name: "Ortak Masa Telefonu" },
  { id: "profile_settings:security", tabId: "security", name: "Güvenlik" },
  { id: "profile_settings:applications", tabId: "applications", name: "Uygulamalar & İndir" },
  { id: "profile_settings:call_panel", tabId: "call_panel", name: "Çağrı Paneli" },
  { id: "profile_settings:topbar", tabId: "topbar", name: "Üst Bar Özelleştirme" },
  { id: "profile_settings:wallboard", tabId: "wallboard", name: "Temsilci İzleme Paneli" }
];

export const DEFAULT_PROFILE_SETTINGS_SUB_PERMS = PROFILE_SETTINGS_SUB_PERMS.map((p) => p.id);

export const CALL_PANEL_SUB_GROUPS = [
  {
    id: "tabs",
    title: "Panel Sekmeleri",
    items: [
      { id: "call_panel:tab_dashboard", name: "Pano" },
      { id: "call_panel:tab_webphone", name: "Web Telefon" },
      { id: "call_panel:tab_agents", name: "Temsilciler" },
      { id: "call_panel:tab_speeddial", name: "Hızlı Arama" },
      { id: "call_panel:tab_missed", name: "Kayıp Çağrı" },
      { id: "call_panel:tab_directory", name: "Rehber" },
      { id: "call_panel:tab_history", name: "Çağrı Geçmişi" },
      { id: "call_panel:tab_voicemail", name: "Sesli Posta" },
      { id: "call_panel:tab_chat", name: "Sohbet" },
      { id: "call_panel:tab_deskphone", name: "Masa Telefonum (BLF / Hızlı Arama / Softkey)" }
    ]
  },
  {
    id: "webphone_features",
    title: "Web Telefon Özellikleri",
    items: [
      { id: "call_panel:listen_records", name: "Ses Kayıt Dinleme" },
      { id: "call_panel:view_transcripts", name: "Çağrı Transkripti Görüntüleme" },
      { id: "call_panel:webphone_save_contact", name: "Rehbere Kaydı" },
      { id: "call_panel:webphone_transfer", name: "Çağrı Transferi" },
      { id: "call_panel:webphone_conference", name: "Konferans" },
      { id: "call_panel:webphone_reject", name: "Çağrı Reddi" },
      { id: "call_panel:call_flip", name: "Cihaz Değiştir / Çağrıyı Diğer Cihaza Al (Call Flip - *11)" },
      { id: "call_panel:noise_suppression", name: "AI Gürültü Engelleme Kontrolü (Canlı AI / Standart / Ham Ses)" },
      { id: "call_panel:voice_dictation", name: "Sesli Not Dikte Etme (Mikrofonla Çağrı Notu Yazdırma)" },
      { id: "call_panel:cti_screen_pop", name: "CTI & CRM Müşteri Ekranı Otomatik Açma (Screen Pop - 2. Sekme)" },
      { id: "call_panel:ai_note_assistant", name: "AI Otomatik Çağrı Notu & Sonuç Kodu Önerisi (Görüşme İçi & ACW)" },
      { id: "call_panel:live_translation", name: "Anlık Konuşma Metni Çevirisi (İngilizce/Yabancı Dil → Türkçe Metin)" },
      { id: "call_panel:voice_interpreter", name: "Anlık Sesli Çeviri & Çift Yönlü Tercüman (TR ↔ Yabancı Dil Ses)" },
      {
        id: "call_panel:pause_recording",
        name: "Ses Kaydı Duraklatma / Maskeleme (KVKK & Kredi Kartı)",
        optInOnly: true
      },
      {
        id: "call_panel:webphone_mask_number",
        name: "Numara Maskeleme (Kayıtlı İsim ve Son 4 Hane ** **)",
        isRestriction: true
      }
    ]
  },
  {
    id: "agents_tab_features",
    title: "Temsilciler Sekmesi Yetkileri",
    items: [
      { id: "call_panel:agents_status", name: "Sadece Durum Görüşebilir (Müsait - Molada - Meşgul)" },
      { id: "call_panel:agents_duration", name: "Durum ile Birlikte Süre Bilgisi (Ne Kadar Süredir Müsait / Molada / Meşgul)" },
      { id: "call_panel:agents_call_counts", name: "Diğer Agentların Çağrı Adetleri" },
      { id: "call_panel:agents_login_logout", name: "Diğer Agentların Login / Logout Zamanları" }
    ]
  }
];

export const DEFAULT_CALL_PANEL_SUB_PERMS = CALL_PANEL_SUB_GROUPS.flatMap(g =>
  g.items.filter(it => !it.isRestriction && !it.optInOnly).map(it => it.id)
);

export const REPORT_FEATURE_IDS = [
  "reports_custom_builder",
  "reports_pano",
  "reports_cdr",
  "reports_audio",
  "reports_transcripts",
  "reports_sentiment",
  "reports_qa",
  "reports_notes",
  "reports_perf",
  "reports_queue",
  "reports_ring_group",
  "reports_emergency_alerts",
  "reports_subscriber_summary",
  "reports_direct_missed",
  "reports_survey",
  "reports_sentiment_heat",
  "reports_wordcloud",
  "reports_fcr",
  "reports_roi",
  "reports_missed",
  "agent_timeline",
  "reports_traffic_load",
  "reports_trunk",
  "reports_did",
  "reports_trunk_minutes",
  "reports_invalid_calls",
  "reports_ivr_drop",
  "reports_transfer_hold",
  "reports_ab_testing",
  "reports_friction",
  "reports_compliance",
  "reports_silence",
  "reports_ceo_summary",
  "reports_intent",
  "reports_breaks_attendance",
  "reports_omnichannel",
  "reports_disposition",
  "reports_dialer_callback",
  "reports_queue_sla",
  "reports_repeat_callers",
  "reports_dept_pickup",
  "reports_voip_quality",
  "reports_forwarding_gsm",
  "reports_supervisor_audit",
  "reports_blacklist_security",
  "reports_ai_appointments_rag",
  "reports_voicemail",
  "reports_conferences",
  "reports_recording_access"
];

const SYSTEM_FEATURES = [
  // 1. Panolar & Canlı İzleme
  { id: "pbx_board", name: "Santral Panosu (Canlı Kapasite, Abone & Dış Hat İzleme)", icon: Server, type: "access", color: "emerald" },
  { id: "dashboard", name: "Gerçek Zamanlı AI Pano", icon: Activity, type: "access", color: "purple" },
  { id: "wallboard", name: "Temsilci İzleme Paneli", icon: Monitor, type: "access", color: "indigo" },
  { id: "realtime_calls", name: "Gerçek Zamanlı Çağrı İzleme (Anlık Akış & Canlı Müdahale)", icon: PhoneCall, type: "crud_partial", color: "emerald" },
  { id: "supervisor", name: "Supervizor İşlemleri (Canlı Durum Müdahale & Ekip/Kuyruk Yönetimi)", icon: Shield, type: "access", color: "indigo" },
  { id: "call_monitor", name: "Araya Girme, Sufle ve Fısıldama (Canlı Çağrı Müdahale)", icon: Headphones, type: "call_monitor", color: "amber" },
  { id: "call_panel", name: "Temsilci Çağrı Paneli", icon: PhoneCall, type: "access", color: "emerald" },
  { id: "profile_settings", name: "Temsilci Profil Ayarları (Sekme Bazlı Erişim)", icon: Sliders, type: "access", color: "emerald" },
  { id: "cti_integration", name: "CTI & CRM Entegrasyonu (Müşteri Kartı Otomatik Açma & CRM Konfigürasyonu)", icon: Cable, type: "crud_partial", color: "indigo" },
  { id: "customer_360", name: "Müşteri 360° Kartı (Tüm Kanallar Tek Zaman Tünelinde & VIP Etiketler)", icon: User, type: "crud_partial", color: "blue" },
  { id: "callback_tasks", name: "Geri Arama Planlayıcı & Cevapsız Çağrı Sahiplenme", icon: RotateCcw, type: "crud", color: "amber" },
  { id: "crisis_alerts", name: "Canlı Kriz & Negatif Duygu Alarm Radarı (Süpervizör Anlık Müdahale)", icon: AlertTriangle, type: "access", color: "rose" },
  { id: "live_translator", name: "Canlı Çeviri & Simultane Tercüman (Anlık Altyazı & Çift Yönlü Sesli Çeviri)", icon: Languages, type: "access", color: "indigo" },
  { id: "omnichannel", name: "Ortak Gelen Kutusu", icon: MessageSquare, type: "access", color: "purple" },
  { id: "api_budgets", name: "API Bütçe ve Tüketim", icon: Database, type: "crud_partial", color: "emerald" },

  // 2. Yapay Zeka & Bilgi
  { id: "ai_agents", name: "AI Temsilcileri", icon: Bot, type: "crud", color: "purple" },
  { id: "personal_ai_secretary", name: "Kişisel AI Sekreter (Not Al & İlet)", icon: Bot, type: "access", color: "purple" },
  { id: "ai_concierge", name: "Yönetici AI Sekreter (Giden Arama & Bağlama)", icon: Bot, type: "access", color: "purple" },
  { id: "omnichannel_chatbot", name: "Omnichannel Chatbot Stüdyosu (WhatsApp, Web Widget & Sosyal Medya Botları)", icon: MessageSquare, type: "crud", color: "indigo" },
  { id: "ai_config_assistant", name: "AI Konfigürasyon Asistanı (Doğal Dil & Sesli Dikte ile Santral Yönetimi)", icon: Sparkles, type: "crud_partial", color: "indigo" },
  { id: "rag_kb", name: "Bilgi Bankası (RAG)", icon: Database, type: "crud", color: "blue" },
  { id: "rule_editor", name: "Kural & Senaryo Editörü", icon: Sliders, type: "crud", color: "indigo" },

  // 3. Santral
  { id: "users", name: "Kullanıcılar", icon: User, type: "crud", color: "blue" },
  { id: "user_tenant_assign", name: "Kullanıcı Müşteri (Tenant) Ataması (Çoklu Müşteri Modunda)", icon: Building2, type: "access", color: "rose" },
  { id: "announcements", name: "Anons Yönetimi", icon: Volume2, type: "crud", color: "pink" },
  { id: "ring_groups", name: "Çalma Grupları", icon: PhoneCall, type: "crud", color: "emerald" },
  { id: "acd_queues", name: "ACD Kuyruk", icon: Users, type: "crud", color: "blue" },
  { id: "qa_triage", name: "AI Kalite Triyaj & Anomali Merkezi", icon: Shield, type: "crud", color: "rose" },
  { id: "cx_voc", name: "Nornia CX / VoC Suite (Anket, Kapalı Döngü Vaka, EX & İtibar)", icon: Sparkles, type: "crud", color: "indigo" },
  { id: "screen_monitoring", name: "Canlı Ekran İzleme & Ekran Kaydı", icon: Monitor, type: "crud", color: "indigo" },
  { id: "autoprovision", name: "Oto Provizyon", icon: Smartphone, type: "crud", color: "indigo" },
  { id: "phone_firmware", name: "IP Telefon Firmware Yönetimi", icon: HardDrive, type: "crud", color: "amber" },
  { id: "outbound_rules", name: "Giden Arama Kuralı", icon: ArrowUpRight, type: "crud", color: "indigo" },
  { id: "inbound_rules", name: "Gelen Arama Kuralı", icon: PhoneCall, type: "crud", color: "pink" },
  { id: "call_pickup_groups", name: "Çağrı Toplama Grubu", icon: Users, type: "crud", color: "blue" },
  { id: "subscriber_groups", name: "Abone Grubu", icon: Users, type: "crud", color: "blue" },
  { id: "bulk_config", name: "Toplu Konfigürasyon Merkezi", icon: Sliders, type: "crud", color: "indigo" },
  { id: "contacts", name: "Rehber", icon: BookOpen, type: "crud", color: "blue" },
  { id: "trunks", name: "Dış Hat Tanımı", icon: Cable, type: "crud", color: "indigo" },
  { id: "conferences", name: "Konferans", icon: Users, type: "crud", color: "blue" },
  { id: "emergency_alerts", name: "Acil Durum Bildirim Merkezi", icon: BellRing, type: "crud", color: "rose" },
  { id: "speed_dials", name: "Hızlı Arama", icon: PhoneCall, type: "crud", color: "rose" },
  { id: "blacklist", name: "Numara Engelleme", icon: Shield, type: "crud", color: "rose" },
  { id: "scheduled_reports", name: "Zamanlanmış Raporlar", icon: Calendar, type: "crud", color: "indigo" },
  { id: "hotel_pms", name: "Otel & PMS Yönetimi", icon: Building2, type: "crud", color: "indigo" },
  { id: "omnichannel_csat", name: "Omnichannel Memnuniyet Anketi (CSAT)", icon: Sparkles, type: "crud", color: "amber" },

  // 4. Çağrı & Yönlendirme
  { id: "call_flow", name: "Arama Akış Yönetimi", icon: GitBranch, type: "crud", color: "indigo" },
  { id: "work_hours", name: "Mesai Saatleri & Resmi Tatiller", icon: Clock, type: "crud", color: "amber" },
  { id: "dialer", name: "Dış Arama (Dialer)", icon: PhoneCall, type: "crud", color: "blue" },
  { id: "calendar", name: "Randevu Takvimi", icon: Calendar, type: "crud", color: "amber" },

  // 5. Çağrı Raporları & Analiz
  { id: "reports_custom_builder", name: "Özel Rapor Tasarımcısı & AI Rapor Üretici", icon: Sparkles, type: "crud", color: "purple" },
  { id: "reports_pano", name: "Pano", icon: Monitor, type: "access", color: "purple" },
  { id: "reports_cdr", name: "CDR", icon: FileText, type: "access", color: "emerald" },
  { id: "cdr_technical_trace", name: "CDR Teknik İz (SIP Sinyalizasyon, .pcap & Asterisk Logu)", icon: Terminal, type: "access", color: "indigo" },
  { id: "reports_audio", name: "Ses Kayıtları", icon: Volume2, type: "access", color: "emerald" },
  { id: "reports_recording_access", name: "Ses Kaydı Erişim & Dinleme Raporu", icon: Headphones, type: "access", color: "rose" },
  { id: "reports_transcripts", name: "Çağrı Transkripti", icon: MessageSquare, type: "access", color: "emerald" },
  { id: "reports_sentiment", name: "Duygu Analizi", icon: Sparkles, type: "access", color: "emerald" },
  { id: "reports_qa", name: "Kalite Değerlendirmeleri", icon: FileText, type: "access", color: "indigo" },
  { id: "reports_notes", name: "Temsilci Notları", icon: FileText, type: "access", color: "emerald" },
  { id: "reports_perf", name: "Temsilci Performans & KPI", icon: Activity, type: "access", color: "emerald" },
  { id: "reports_queue", name: "Kuyruk & Bekleme Analitiği", icon: Users, type: "access", color: "emerald" },
  { id: "reports_ring_group", name: "Çalma Grubu Raporu", icon: PhoneCall, type: "access", color: "emerald" },
  { id: "reports_emergency_alerts", name: "Acil Durum Bildirim & En'ler Raporu", icon: BellRing, type: "access", color: "rose" },
  { id: "reports_subscriber_summary", name: "Abone Çağrı Özeti & Pasif Dahililer", icon: Users, type: "access", color: "sky" },
  { id: "reports_direct_missed", name: "Doğrudan Cevapsız & Geri Dönüş", icon: PhoneCall, type: "access", color: "rose" },
  { id: "reports_survey", name: "Anket Raporları", icon: Sparkles, type: "access", color: "amber" },
  { id: "reports_sentiment_heat", name: "Duygu Durumu Isı Haritası", icon: Activity, type: "access", color: "emerald" },
  { id: "reports_wordcloud", name: "Kelime Bulutu & Trendler", icon: MessageSquare, type: "access", color: "emerald" },
  { id: "reports_fcr", name: "İlk Aramada Çözüm (FCR)", icon: CheckCircle, type: "access", color: "emerald" },
  { id: "reports_roi", name: "AI vs İnsan ROI Paneli", icon: Activity, type: "access", color: "emerald" },
  { id: "reports_missed", name: "Kaçan Çağrı Analizi", icon: PhoneCall, type: "access", color: "rose" },
  { id: "agent_timeline", name: "Temsilci Kronolojisi", icon: Clock, type: "access", color: "emerald" },
  { id: "reports_traffic_load", name: "Yoğunluk Raporu", icon: Calendar, type: "access", color: "emerald" },
  { id: "reports_trunk", name: "Hat Kapasite Raporu", icon: Server, type: "access", color: "emerald" },
  { id: "reports_did", name: "DID Raporu", icon: Hash, type: "access", color: "emerald" },
  { id: "reports_trunk_minutes", name: "Operatör Dakika & Paket Raporu", icon: Clock, type: "access", color: "emerald" },
  { id: "reports_invalid_calls", name: "Hatalı & Eşleşmeyen Çağrı Raporu", icon: AlertTriangle, type: "access", color: "rose" },
  { id: "reports_ivr_drop", name: "IVR Terk Oranı", icon: Shuffle, type: "access", color: "emerald" },
  { id: "reports_transfer_hold", name: "Aktarma & Bekletme", icon: PhoneCall, type: "access", color: "emerald" },
  { id: "reports_ab_testing", name: "Verimlilik Karşılaştırması", icon: Activity, type: "access", color: "emerald" },
  { id: "reports_friction", name: "Müşteri Çile Noktaları", icon: Activity, type: "access", color: "rose" },
  { id: "reports_compliance", name: "Senaryo Sadakati Raporu", icon: Shield, type: "access", color: "emerald" },
  { id: "reports_silence", name: "Sessizlik & Söz Kesme", icon: Volume2, type: "access", color: "emerald" },
  { id: "reports_ceo_summary", name: "CEO Özet Raporu", icon: FileText, type: "access", color: "amber" },
  { id: "reports_intent", name: "Niyet Raporu", icon: Sparkles, type: "access", color: "emerald" },
  { id: "reports_breaks_attendance", name: "Mola & Puantaj Raporu", icon: Coffee, type: "access", color: "amber" },
  { id: "reports_omnichannel", name: "Omnichannel Kanal & SLA", icon: MessageSquare, type: "access", color: "purple" },
  { id: "reports_disposition", name: "Çağrı Sonuç Kodları", icon: FileText, type: "access", color: "emerald" },
  { id: "reports_dialer_callback", name: "Kampanya & Geri Arama", icon: ArrowUpRight, type: "access", color: "blue" },
  { id: "reports_queue_sla", name: "Kuyruk SLA & Hız Dilimleri", icon: Clock, type: "access", color: "emerald" },
  { id: "reports_repeat_callers", name: "Tekrar Eden Arayanlar", icon: Shuffle, type: "access", color: "rose" },
  { id: "reports_dept_pickup", name: "Departman & Abone Grubu Raporu", icon: MapPin, type: "access", color: "indigo" },
  { id: "reports_voip_quality", name: "VoIP & Ses Kalitesi (MOS)", icon: Activity, type: "access", color: "emerald" },
  { id: "reports_forwarding_gsm", name: "Çağrı Yönlendirme (Follow-Me / GSM)", icon: Smartphone, type: "access", color: "blue" },
  { id: "reports_supervisor_audit", name: "Süpervizör Dinleme & Müdahale", icon: Headphones, type: "access", color: "amber" },
  { id: "reports_blacklist_security", name: "Engellenen Çağrı & İhlal Raporu", icon: Shield, type: "access", color: "rose" },
  { id: "reports_ai_appointments_rag", name: "AI Randevu & Bilgi Bankası (RAG)", icon: Bot, type: "access", color: "purple" },
  { id: "reports_voicemail", name: "Sesli Posta Raporu", icon: Mail, type: "access", color: "indigo" },
  { id: "reports_conferences", name: "Konferans Odası Kullanım Raporu", icon: Users, type: "access", color: "emerald" },

  // 6. Yönetim & Ayarlar
  { id: "system_status", name: "Sistem Panosu & Sağlık", icon: Server, type: "access", color: "cyan" },
  { id: "logs", name: "Olay Günlükleri", icon: FileText, type: "access", color: "rose" },
  { id: "troubleshooting", name: "Sorun İnceleme", icon: Terminal, type: "access", color: "indigo" },
  { id: "security", name: "Güvenlik Kalkanı", icon: Shield, type: "crud", color: "rose" },

  // 7. Sistem Ayarları
  { id: "pbx", name: "Santral Entegrasyonu", icon: Server, type: "crud", color: "indigo" },
  { id: "server_network", name: "Sunucu Ağ (Network) & IP/Rota Yönetimi", icon: Network, type: "crud", color: "blue" },
  { id: "server_control", name: "Sunucu & Servis Yönetimi (Servisler / Reboot / Kapat)", icon: Server, type: "server_control", color: "rose" },
  { id: "ras_settings", name: "Nornia Connect (Sıfır-Port Bulut Köprüsü)", icon: Network, type: "crud_partial", color: "indigo" },
  { id: "federation_multisite", name: "Çok-Şubeli Dağıtık Santral (Multi-Site Edge & Failover)", icon: Network, type: "crud", color: "indigo" },
  { id: "ha_cluster", name: "Yüksek Erişilebilirlik (Nornia Odin HA Cluster & Geo-DR)", icon: Server, type: "crud_partial", color: "cyan" },
  { id: "server_ssh", name: "Sunucu Web SSH Terminali (SSH Konsol Erişimi)", icon: Terminal, type: "access", color: "emerald" },
  { id: "nat", name: "NAT ve Dış IP Ayarları", icon: Network, type: "crud", color: "blue" },
  { id: "qa", name: "Çağrı Kalite Kontrol", icon: Shield, type: "crud", color: "indigo" },
  { id: "locations", name: "Lokasyon ve Departmanlar", icon: MapPin, type: "crud", color: "rose" },
  { id: "numbering_plan", name: "Numara Planı", icon: Hash, type: "crud_partial", color: "blue" },
  { id: "distinctive_ring", name: "Zil Sesi Profilleri (Alert-Info)", icon: Bell, type: "crud_partial", color: "violet" },
  { id: "sticky_routing", name: "Son Görüştüğü Temsilci (Sticky Agent)", icon: UserCheck, type: "crud_partial", color: "indigo" },
  { id: "lang_detect", name: "Otomatik Dil Algılama", icon: Languages, type: "crud_partial", color: "rose" },
  { id: "emotion_management", name: "Dinamik Duygu Yönetimi", icon: Heart, type: "crud_partial", color: "rose" },
  { id: "ai_whisper", name: "AI Fısıldama Yönetimi", icon: Bot, type: "crud_partial", color: "amber" },
  { id: "voice_biometrics", name: "Biyometrik Ses Analizi", icon: Fingerprint, type: "crud", color: "indigo" },
  { id: "channels", name: "Kanal Entegrasyonları", icon: Smartphone, type: "crud_partial", color: "pink" },
  { id: "breaks", name: "Mola Tanımları", icon: Coffee, type: "crud", color: "amber" },
  { id: "roles", name: "Roller", icon: Shield, type: "crud", color: "purple" },
  { id: "kvkk_consent", name: "KVKK & Gizlilik Politikası Onay Yönetimi", icon: Shield, type: "crud_partial", color: "emerald" },
  { id: "canned_responses", name: "Hızlı Cevaplar", icon: FileText, type: "crud", color: "pink" },
  { id: "crm_integrations", name: "Hazır CRM Entegrasyon Marketi (Zoho, HubSpot, Salesforce, Bitrix24)", icon: Cable, type: "crud", color: "indigo" },
  { id: "active_directory", name: "Kimlik & Kurumsal SSO (LDAP / OIDC / SAML 2.0)", icon: Users, type: "crud", color: "blue" },
  { id: "universal_api", name: "Evrensel API Sihirbazı", icon: Cable, type: "crud", color: "indigo" },
  { id: "api_management", name: "Kurumsal Dış API & Anahtar (Token) Yönetimi", icon: Lock, type: "crud", color: "indigo" },
  { id: "api_rate_limit", name: "Global API Hız Limiti (Rate Limit) & Karantina", icon: Activity, type: "crud", color: "rose" },
  { id: "error_center", name: "Merkezi Hata Yönetim Merkezi (Error Center)", icon: AlertTriangle, type: "crud", color: "amber" },
  { id: "uat_qa_center", name: "Kabul Testi & QA Merkezi (Adım Adım Test Takip)", icon: CheckCircle, type: "crud", color: "emerald" },
  { id: "autoprovision_templates", name: "Otoprovizyon Şablonları", icon: FileText, type: "crud", color: "amber" },
  { id: "roi_settings", name: "ROI Rapor Ayarları", icon: FileText, type: "crud", color: "amber" },
  { id: "ssl", name: "SSL Sertifikaları", icon: Lock, type: "crud_partial", color: "emerald" },
  { id: "backup_restore", name: "Sistem Yedekleme", icon: HardDrive, type: "crud_partial", color: "rose" },
  { id: "recording_retention", name: "Kayıt & Saklama Sistemi", icon: HardDrive, type: "crud", color: "rose" },
  { id: "ai_providers", name: "Yapay Zeka API Ayarları", icon: Bot, type: "crud_partial", color: "purple" },
  { id: "ai_task_routing", name: "AI Görev & Model Yönlendirme (Yerel LLM & Token Tasarrufu)", icon: Sliders, type: "crud_partial", color: "indigo" },
  { id: "live_translator_settings", name: "Canlı Çeviri Motor & Akış Ayarları (Klasik / Realtime WS)", icon: Languages, type: "crud_partial", color: "indigo" },
  { id: "tenants", name: "Müşteri (Tenant) Yönetimi", icon: Users, type: "crud", color: "rose" },
  { id: "tenant_switcher", name: "Üst Bar Müşteri (Tenant) Seçici", icon: Building2, type: "access", color: "rose" },
  { id: "tenant_license", name: "Lisans & Key Yönetimi", icon: Lock, type: "crud", color: "rose" },
  { id: "email_notifications", name: "E-Mail Bildirimleri", icon: Mail, type: "crud", color: "blue" },
  { id: "restore_points", name: "Geri Yükleme Noktası", icon: RotateCcw, type: "crud", color: "emerald" },
  { id: "datetime_settings", name: "Tarih, Saat Dilimi & Bölge Ayarları", icon: Clock, type: "crud_partial", color: "blue" },
  { id: "system_version", name: "Sistem Versiyonu, Güncelleme Merkezi & Günlük", icon: GitBranch, type: "crud_partial", color: "indigo" }
];

export const normalizeRolePermissionsList = (rawPerms = []) => {
  let perms = Array.isArray(rawPerms) ? [...rawPerms] : [];

  // Call Panel sub-permissions fallback
  const hasCallPanelAccess = perms.includes("call_panel:access") || perms.includes("call_panel");
  const hasAnyTabPerm = perms.some((p) => p.startsWith("call_panel:tab_"));
  if (hasCallPanelAccess && !hasAnyTabPerm) {
    perms = Array.from(new Set([...perms, ...DEFAULT_CALL_PANEL_SUB_PERMS]));
  }

  // Supervisor sub-permissions fallback
  const hasSupervisorAccess = perms.includes("supervisor:access") || perms.includes("supervisor");
  const hasAnySupSubPerm = perms.some((p) => DEFAULT_SUPERVISOR_SUB_PERMS.includes(p));
  if (hasSupervisorAccess && !hasAnySupSubPerm) {
    perms = Array.from(new Set([...perms, "supervisor:access", ...DEFAULT_SUPERVISOR_SUB_PERMS]));
  }

  // Live Translator sub-permissions fallback
  const hasLiveTranslatorAccess = perms.includes("live_translator:access") || perms.includes("live_translator");
  const hasAnyLiveTranslatorSubPerm = perms.some((p) => DEFAULT_LIVE_TRANSLATOR_SUB_PERMS.includes(p));
  if (hasLiveTranslatorAccess && !hasAnyLiveTranslatorSubPerm) {
    perms = Array.from(new Set([...perms, "live_translator:access", ...DEFAULT_LIVE_TRANSLATOR_SUB_PERMS]));
  }

  // Profile Settings sub-permissions sync
  const hasProfileSettingsAccess = perms.includes("profile_settings:access") || perms.includes("profile_settings");
  const hasAnyProfileSettingsSubPerm = perms.some((p) => DEFAULT_PROFILE_SETTINGS_SUB_PERMS.includes(p));
  if (hasProfileSettingsAccess && !hasAnyProfileSettingsSubPerm) {
    perms = Array.from(new Set([...perms, "profile_settings:access", ...DEFAULT_PROFILE_SETTINGS_SUB_PERMS]));
  } else if (hasAnyProfileSettingsSubPerm && !hasProfileSettingsAccess) {
    perms = Array.from(new Set([...perms, "profile_settings:access"]));
  }

  // Troubleshooting permission fallback from legacy sip_debugger
  if (
    !perms.includes("troubleshooting:access") &&
    (perms.includes("sip_debugger:access") || perms.includes("sip_debugger"))
  ) {
    perms.push("troubleshooting:access");
  }

  return Array.from(new Set(perms));
};

export default function RoleSettings({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const [roles, setRoles] = useState([]);
  const [breaks, setBreaks] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  // Search filter
  const [searchQuery, setSearchQuery] = useState("");

  // Modal / Popup States
  const [showModal, setShowModal] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [deleteTargetId, setDeleteTargetId] = useState(null);

  // Form Fields
  const [roleCode, setRoleCode] = useState("");
  const [roleName, setRoleName] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState([]);
  const [selectedBreaks, setSelectedBreaks] = useState([]);
  const [licensedFeatures, setLicensedFeatures] = useState(["*"]);
  const [licensedSubFeatures, setLicensedSubFeatures] = useState(["*"]);
  const [hideProviderInfra, setHideProviderInfra] = useState(false);

  const safeFetch = async (path, options = {}) => {
    return await fetch(path, options);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resRoles, resBreaks, resUsers, resLic] = await Promise.all([
        safeFetch(`/api/settings/roles`),
        safeFetch(`/api/settings/breaks`),
        safeFetch(`/api/settings/users`).catch(() => null),
        safeFetch(`/api/settings/license/status`).catch(() => null)
      ]);

      const dataRoles = await resRoles.json();
      setRoles(Array.isArray(dataRoles) ? dataRoles : (dataRoles?.roles || []));

      const dataBreaks = await resBreaks.json();
      setBreaks(Array.isArray(dataBreaks) ? dataBreaks : (dataBreaks?.breaks || []));

      if (resUsers && resUsers.ok) {
        const dataUsers = await resUsers.json();
        setUsers(Array.isArray(dataUsers) ? dataUsers : (dataUsers?.users || []));
      }

      if (resLic && resLic.ok) {
        const licData = await resLic.json();
        if (Array.isArray(licData.allowed_features) && licData.allowed_features.length > 0) {
          setLicensedFeatures(licData.allowed_features);
        } else {
          setLicensedFeatures(["*"]);
        }
        if (Array.isArray(licData.allowed_sub_features) && licData.allowed_sub_features.length > 0) {
          setLicensedSubFeatures(licData.allowed_sub_features);
        } else {
          setLicensedSubFeatures(["*"]);
        }
        setHideProviderInfra(Boolean(licData.hide_provider_infra_from_customer_admin));
      }
    } catch (err) {
      console.error("Roller/Molalar yüklenemedi:", err);
      setError("Rol ve mola tanımları sunucudan alınamadı.");
    } finally {
      setLoading(false);
    }
  };

  const isNorniaRootSession = typeof window !== "undefined" && sessionStorage.getItem("is_nornia_root") === "true";
  const PROVIDER_INFRA_FEATURE_IDS = ["ras_settings", "server_ssh", "server_network", "server_control", "nat", "tenants", "tenant_switcher", "sip_debugger"];

  const isFeatureAllowedByLicense = (featId) => {
    if (isNorniaRootSession) return true;
    if (hideProviderInfra && PROVIDER_INFRA_FEATURE_IDS.includes(featId)) return false;
    if (featId === "phone_firmware" || featId === "system_version" || featId === "tenant_license" || featId === "profile_settings") return true;
    if (!Array.isArray(licensedFeatures) || licensedFeatures.includes("*")) return true;
    if (featId === "tenant_switcher") {
      if (licensedFeatures.includes("-tenant_switcher") || licensedFeatures.includes("-tenants")) return false;
      return licensedFeatures.includes("tenant_switcher") || licensedFeatures.includes("tenants");
    }
    if (["ring_groups", "emergency_alerts", "realtime_calls", "server_control", "federation_multisite", "ha_cluster", "kvkk_consent", "datetime_settings"].includes(featId)) {
      if (licensedFeatures.includes(`-${featId}`)) return false;
      return (
        licensedFeatures.includes(featId) ||
        licensedFeatures.includes("users") ||
        licensedFeatures.includes("pbx") ||
        licensedFeatures.includes("inbound_rules") ||
        licensedFeatures.includes("trunks")
      );
    }
    if (["reports_ring_group", "reports_emergency_alerts", "reports_subscriber_summary", "reports_direct_missed"].includes(featId)) {
      if (licensedFeatures.includes(`-${featId}`)) return false;
      return (
        licensedFeatures.includes(featId) ||
        licensedFeatures.includes("reports_cdr") ||
        licensedFeatures.includes("reports_pano") ||
        licensedFeatures.includes("reports_all") ||
        licensedFeatures.includes("reports")
      );
    }
    if ((featId.startsWith("reports_") || featId === "agent_timeline") && (licensedFeatures.includes("reports_all") || licensedFeatures.includes("reports"))) {
      return true;
    }
    if (featId === "qa_triage" || featId === "screen_monitoring") {
      if (licensedFeatures.includes(`-${featId}`)) return false;
      return (
        licensedFeatures.includes(featId) ||
        licensedFeatures.includes("qa") ||
        licensedFeatures.includes("ai_agents") ||
        licensedFeatures.includes("acd_queues") ||
        licensedFeatures.includes("supervisor")
      );
    }
    return licensedFeatures.includes(featId);
  };

  const isSubFeatureAllowedByLicense = (subId) => {
    if (isNorniaRootSession) return true;
    // Queue-only tabs & Temsilciler Sekmesi sub-perms require ACD Queues (Call Center) license
    if (
      subId === "call_panel:tab_agents" ||
      subId === "call_panel:tab_missed" ||
      String(subId || "").startsWith("call_panel:agents_")
    ) {
      if (!isFeatureAllowedByLicense("acd_queues")) return false;
    }
    // AI-powered WebPhone tools & Transcript viewer require AI / Transcripts module license
    if (
      subId === "call_panel:noise_suppression" ||
      subId === "call_panel:voice_dictation" ||
      subId === "call_panel:view_transcripts"
    ) {
      const hasAnyAi = ["reports_transcripts", "ai_agents", "dashboard", "ai_providers", "qa", "live_translator", "ai_whisper"].some((k) =>
        isFeatureAllowedByLicense(k)
      );
      if (!hasAnyAi) return false;
    }
    if (!Array.isArray(licensedSubFeatures) || licensedSubFeatures.includes("*")) return true;
    const mapSubKey = {
      "call_panel:live_translation": "live_translation",
      "call_panel:voice_interpreter": "voice_interpreter",
      "call_panel:ai_note_assistant": "ai_note_assistant",
      "call_panel:pause_recording": "pause_recording",
      "call_panel:cti_screen_pop": "cti_screen_pop",
      "call_panel:mask_number": "mask_number",
      "call_panel:webphone_mask_number": "mask_number",
      "call_panel:tab_voicemail": "voicemail",
      "call_panel:tab_chat": "internal_chat",
      "call_panel:tab_deskphone": "deskphone_blf",
      "call_monitor:listen": "call_monitor",
      "call_monitor:whisper": "call_monitor",
      "call_monitor:barge": "call_monitor",
    };
    const mapped = mapSubKey[subId];
    if (!mapped) return true;
    return licensedSubFeatures.includes(mapped) || licensedSubFeatures.includes(subId);
  };

  const visibleSystemFeatures = SYSTEM_FEATURES.filter((f) => isFeatureAllowedByLicense(f.id));

  const getRolePermissionStats = (role) => {
    const perms = normalizeRolePermissionsList(role?.permissions);
    let total = 0;
    let granted = 0;

    visibleSystemFeatures.forEach((feat) => {
      if (feat.type === "crud") {
        total += 3;
        const hasRead =
          perms.includes(`${feat.id}:read`) ||
          (feat.id === "ai_whisper" && perms.includes("ai_whisper:access")) ||
          (feat.id === "call_flow" && perms.includes("call_flow:access")) ||
          (feat.id === "dialer" && perms.includes("dialer:access"));
        const hasWrite = perms.includes(`${feat.id}:write`);
        const hasDelete = perms.includes(`${feat.id}:delete`);
        if (hasRead) granted += 1;
        if (hasWrite) granted += 1;
        if (hasDelete) granted += 1;
      } else if (feat.type === "crud_partial") {
        total += 2;
        const hasRead =
          perms.includes(`${feat.id}:read`) ||
          (feat.id === "ai_whisper" && perms.includes("ai_whisper:access"));
        const hasWrite = perms.includes(`${feat.id}:write`);
        if (hasRead) granted += 1;
        if (hasWrite) granted += 1;
      } else if (feat.type === "call_monitor") {
        total += 3;
        if (perms.includes("call_monitor:listen")) granted += 1;
        if (perms.includes("call_monitor:whisper")) granted += 1;
        if (perms.includes("call_monitor:barge")) granted += 1;
      } else if (feat.type === "server_control") {
        total += 3;
        if (perms.includes("server_control:read")) granted += 1;
        if (perms.includes("server_control:write")) granted += 1;
        if (perms.includes("server_control:power")) granted += 1;
      } else {
        total += 1;
        const accessKey = feat.id.includes(":") ? feat.id : `${feat.id}:access`;
        const hasAccess = perms.includes(accessKey) || perms.includes(feat.id);
        if (hasAccess) granted += 1;
      }
    });

    CALL_PANEL_SUB_GROUPS.forEach((group) => {
      group.items.forEach((subItem) => {
        if (subItem.isRestriction) return;
        if (SYSTEM_FEATURES.some((f) => f.id === subItem.id)) return;
        total += 1;
        if (perms.includes(subItem.id)) granted += 1;
      });
    });

    SUPERVISOR_SUB_PERMS.forEach((supItem) => {
      total += 1;
      if (perms.includes(supItem.id)) granted += 1;
    });

    return { total, granted };
  };

  const [submitting, setSubmitting] = useState(false);

  const handleSaveAll = async (updatedRoles) => {
    setError("");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await safeFetch(`/api/settings/roles`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "X-User-ID": localStorage.getItem("current_user_id") || "admin"
        },
        body: JSON.stringify(updatedRoles),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const data = await res.json();
      if (res.ok && data.status === "success") {
        if (data.roles) setRoles(data.roles);
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
        return true;
      } else {
        const msg = data.detail || data.message || "Roller kaydedilirken bir hata oluştu.";
        setError(msg);
        return false;
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error("Roller kaydedilemedi:", err);
      if (err.name === 'AbortError') {
        setError("Sunucu yanıt vermedi (Zaman aşımı). Lütfen sunucu bağlantınızı kontrol ediniz.");
      } else {
        setError("Sunucuya bağlanırken bir hata oluştu.");
      }
      return false;
    }
  };

  const [activeModalTab, setActiveModalTab] = useState("operations");

  const ROLE_MODAL_CATEGORIES = [
    {
      id: "operations",
      name: isFeatureAllowedByLicense("acd_queues") ? "İletişim & Temsilci Paneli" : "İletişim & Web Telefon",
      icon: Activity,
      items: ["call_panel", "profile_settings", "omnichannel", "cti_integration", "customer_360", "live_translator"]
    },
    {
      id: "panolar",
      name: "Panolar (Canlı İzleme)",
      icon: Monitor,
      items: ["pbx_board", "wallboard", "realtime_calls", "dashboard", "system_status"]
    },
    {
      id: "call_center",
      name: "Çağrı Merkezi & Süpervizör",
      icon: Shield,
      items: [
        "acd_queues",
        "supervisor",
        "call_monitor",
        "screen_monitoring",
        "callback_tasks",
        "smart_callback",
        "omnichannel_csat",
        "dialer",
        "calendar",
        "breaks",
        "canned_responses"
      ]
    },
    {
      id: "ai",
      name: "Yapay Zeka (AI)",
      icon: Bot,
      items: [
        "ai_config_assistant",
        "ai_agents",
        "omnichannel_chatbot",
        "rag_kb",
        "rule_editor",
        "api_budgets",
        "crisis_alerts",
        "ai_providers",
        "ai_task_routing",
        "live_translator_settings",
        "qa",
        "qa_triage",
        "cx_voc",
        "lang_detect",
        "emotion_management",
        "ai_whisper",
        "voice_biometrics",
        "roi_settings"
      ]
    },
    {
      id: "pbx_menu",
      name: "IP Santral (PBX)",
      icon: PhoneCall,
      items: [
        "users",
        "user_tenant_assign",
        "ring_groups",
        "call_flow",
        "work_hours",
        "inbound_rules",
        "outbound_rules",
        "trunks",
        "announcements",
        "autoprovision",
        "phone_firmware",
        "autoprovision_templates",
        "bulk_config",
        "call_pickup_groups",
        "subscriber_groups",
        "conferences",
        "emergency_alerts",
        "contacts",
        "speed_dials",
        "blacklist",
        "locations",
        "numbering_plan",
        "distinctive_ring",
        "sticky_routing",
        "hotel_pms"
      ]
    },
    {
      id: "reports",
      name: "Raporlar & Analiz",
      icon: FileText,
      items: ["scheduled_reports", ...REPORT_FEATURE_IDS]
    },
    {
      id: "system_settings",
      name: "Sistem, Altyapı & Güvenlik",
      icon: Server,
      items: [
        "pbx",
        "server_network",
        "server_control",
        "ras_settings",
        "federation_multisite",
        "ha_cluster",
        "server_ssh",
        "nat",
        "ssl",
        "roles",
        "kvkk_consent",
        "datetime_settings",
        "email_notifications",
        "logs",
        "troubleshooting",
        "security",
        "backup_restore",
        "restore_points",
        "recording_retention",
        "channels",
        "crm_integrations",
        "active_directory",
        "universal_api",
        "api_management",
        "tenants",
        "tenant_switcher",
        "tenant_license",
        "system_version"
      ]
    },
    {
      id: "breaks",
      name: "İzin Verilen Mola Tipleri",
      icon: Coffee,
      items: []
    }
  ].filter((cat) => {
    if (cat.id === "breaks") return isFeatureAllowedByLicense("breaks");
    return cat.items.some((id) => isFeatureAllowedByLicense(id));
  });

  const getCategoryPermissionCodes = (cat) => {
    if (!cat || cat.id === "breaks") return [];
    const codes = [];
    visibleSystemFeatures.filter((f) => cat.items.includes(f.id)).forEach((feat) => {
      if (feat.type === "crud") {
        codes.push(`${feat.id}:read`, `${feat.id}:write`, `${feat.id}:delete`);
      } else if (feat.type === "crud_partial") {
        codes.push(`${feat.id}:read`, `${feat.id}:write`);
      } else if (feat.type === "call_monitor") {
        codes.push("call_monitor:listen", "call_monitor:whisper", "call_monitor:barge");
      } else if (feat.type === "server_control") {
        codes.push("server_control:read", "server_control:write", "server_control:power");
      } else {
        const accessKey = feat.id.includes(":") ? feat.id : `${feat.id}:access`;
        codes.push(accessKey);
      }
      if (feat.id === "supervisor") {
        SUPERVISOR_SUB_PERMS.forEach((sp) => {
          if (!codes.includes(sp.id)) codes.push(sp.id);
        });
      }
      if (feat.id === "live_translator") {
        LIVE_TRANSLATOR_SUB_PERMS.filter((lp) => isSubFeatureAllowedByLicense(lp.id)).forEach((lp) => {
          if (!codes.includes(lp.id)) codes.push(lp.id);
        });
      }
      if (feat.id === "call_panel") {
        CALL_PANEL_SUB_GROUPS.forEach((sg) => {
          sg.items.filter((subItem) => isSubFeatureAllowedByLicense(subItem.id)).forEach((subItem) => {
            if (!codes.includes(subItem.id) && !subItem.isRestriction) {
              codes.push(subItem.id);
            }
          });
        });
      }
      if (feat.id === "profile_settings") {
        DEFAULT_PROFILE_SETTINGS_SUB_PERMS.forEach((psCode) => {
          if (!codes.includes(psCode)) codes.push(psCode);
        });
      }
    });
    return codes;
  };

  const openAddModal = () => {
    setError("");
    setEditingRole(null);
    setRoleCode("");
    setRoleName("");
    setSelectedPermissions([]);
    setSelectedBreaks(breaks.map(b => b.id)); // Default allow all breaks
    setActiveModalTab(ROLE_MODAL_CATEGORIES[0]?.id || "operations");
    setShowModal(true);
  };

  const openEditModal = (r) => {
    setError("");
    setEditingRole(r);
    setRoleCode(r.role_code);
    setRoleName(r.name);
    let rawPerms = Array.isArray(r.permissions) ? [...r.permissions] : [];
    if (["admin", "superadmin"].includes(String(r.role_code || "").toLowerCase())) {
      if (!rawPerms.some((p) => String(p).startsWith("supervisor"))) {
        rawPerms.push("supervisor:access", ...DEFAULT_SUPERVISOR_SUB_PERMS);
      }
    }
    const initialPerms = normalizeRolePermissionsList(rawPerms);
    setSelectedPermissions(initialPerms);
    setSelectedBreaks(r.allowed_breaks || []);
    setActiveModalTab(ROLE_MODAL_CATEGORIES[0]?.id || "operations");
    setShowModal(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const trimmedCode = roleCode.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const trimmedName = roleName.trim();
    if (!trimmedCode || !trimmedName) {
      setError("Lütfen geçerli bir Rol Kodu ve Rol Adı giriniz.");
      return;
    }

    const duplicateCodeRole = roles.find(
      (r) =>
        String(r.role_code || "").trim().toLowerCase() === trimmedCode &&
        (!editingRole || String(r.id) !== String(editingRole.id))
    );
    if (duplicateCodeRole) {
      setError(
        `'${trimmedCode}' rol kodu zaten kullanımda (${duplicateCodeRole.name}). Lütfen benzersiz bir rol kodu girin (örn. ${trimmedCode}_ozel) veya mevcut rolü düzenleyin.`
      );
      return;
    }

    const duplicateNameRole = roles.find(
      (r) =>
        String(r.name || "").trim().toLowerCase() === trimmedName.toLowerCase() &&
        (!editingRole || String(r.id) !== String(editingRole.id))
    );
    if (duplicateNameRole) {
      setError(`'${trimmedName}' rol ismi zaten kullanılıyor. Lütfen farklı bir rol ismi giriniz.`);
      return;
    }

    const hasAnyReportPerm = selectedPermissions.some((p) =>
      REPORT_FEATURE_IDS.some((id) => p === `${id}:access` || p === id)
    );
    const syncedSelectedPermissions = hasAnyReportPerm
      ? Array.from(new Set([...selectedPermissions, "reports:access"]))
      : selectedPermissions.filter((p) => p !== "reports:access" && p !== "reports");

    setSubmitting(true);
    let ok = false;
    try {
      if (editingRole) {
        // Edit — strictly save ONLY the currently selected permissions (never carry over stale '*' or legacy aliases)
        const updated = roles.map((r) => {
          if (r.id === editingRole.id) {
            return {
              ...r,
              role_code: trimmedCode,
              name: trimmedName,
              permissions: syncedSelectedPermissions,
              allowed_breaks: selectedBreaks
            };
          }
          return r;
        });
        setRoles(updated);
        ok = await handleSaveAll(updated);
      } else {
        // Add
        const nextId = roles.length > 0 ? Math.max(...roles.map(r => r.id || 0)) + 1 : 1;
        const newRole = {
          id: nextId,
          role_code: trimmedCode,
          name: trimmedName,
          permissions: syncedSelectedPermissions,
          allowed_breaks: selectedBreaks
        };
        const updated = [...roles, newRole];
        setRoles(updated);
        ok = await handleSaveAll(updated);
      }
    } finally {
      setSubmitting(false);
    }
    if (ok) {
      setShowModal(false);
    }
  };

  const handleDeleteRole = (id) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteRole = async () => {
    if (!deleteTargetId) return;
    setError("");
    try {
      const res = await safeFetch(`/api/settings/roles/${deleteTargetId}`, {
        method: "DELETE",
        headers: {
          "X-User-ID": localStorage.getItem("current_user_id") || "admin"
        }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        if (Array.isArray(data.roles)) {
          setRoles(data.roles);
        } else {
          setRoles((prev) => prev.filter((r) => r.id !== deleteTargetId));
        }
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      } else {
        setError(data?.detail || data?.message || "Rol silinirken bir hata oluştu.");
      }
    } catch (err) {
      console.error("Rol silinemedi:", err);
      setError("Rol silinirken sunucu ile iletişim kurulamadı.");
    } finally {
      setDeleteTargetId(null);
    }
  };

  const togglePermission = (permCode) => {
    if (selectedPermissions.includes(permCode)) {
      if (permCode === "supervisor:access") {
        setSelectedPermissions(
          selectedPermissions.filter(
            (p) => p !== "supervisor:access" && p !== "supervisor" && !DEFAULT_SUPERVISOR_SUB_PERMS.includes(p)
          )
        );
      } else if (permCode === "wallboard:access") {
        setSelectedPermissions(
          selectedPermissions.filter(
            (p) => p !== "wallboard:access" && p !== "wallboard" && !DEFAULT_WALLBOARD_SUB_PERMS.includes(p)
          )
        );
      } else if (permCode === "live_translator:access") {
        setSelectedPermissions(
          selectedPermissions.filter(
            (p) => p !== "live_translator:access" && p !== "live_translator" && !DEFAULT_LIVE_TRANSLATOR_SUB_PERMS.includes(p)
          )
        );
      } else if (permCode === "profile_settings:access") {
        setSelectedPermissions(
          selectedPermissions.filter(
            (p) => p !== "profile_settings:access" && p !== "profile_settings" && !DEFAULT_PROFILE_SETTINGS_SUB_PERMS.includes(p)
          )
        );
      } else if (DEFAULT_PROFILE_SETTINGS_SUB_PERMS.includes(permCode)) {
        const next = selectedPermissions.filter((p) => p !== permCode);
        const stillHasAnySub = next.some((p) => DEFAULT_PROFILE_SETTINGS_SUB_PERMS.includes(p));
        setSelectedPermissions(
          stillHasAnySub ? next : next.filter((p) => p !== "profile_settings:access" && p !== "profile_settings")
        );
      } else {
        setSelectedPermissions(selectedPermissions.filter((p) => p !== permCode));
      }
    } else {
      if (permCode === "call_panel:access" && !selectedPermissions.some((p) => p.startsWith("call_panel:tab_"))) {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, permCode, ...DEFAULT_CALL_PANEL_SUB_PERMS])));
      } else if (permCode === "profile_settings:access") {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "profile_settings:access", ...DEFAULT_PROFILE_SETTINGS_SUB_PERMS])));
      } else if (DEFAULT_PROFILE_SETTINGS_SUB_PERMS.includes(permCode)) {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "profile_settings:access", permCode])));
      } else if (permCode === "supervisor:access") {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "supervisor:access", ...DEFAULT_SUPERVISOR_SUB_PERMS])));
      } else if (DEFAULT_SUPERVISOR_SUB_PERMS.includes(permCode)) {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "supervisor:access", permCode])));
      } else if (DEFAULT_WALLBOARD_SUB_PERMS.includes(permCode)) {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "wallboard:access", permCode])));
      } else if (permCode === "live_translator:access") {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "live_translator:access", ...DEFAULT_LIVE_TRANSLATOR_SUB_PERMS])));
      } else if (DEFAULT_LIVE_TRANSLATOR_SUB_PERMS.includes(permCode)) {
        setSelectedPermissions(Array.from(new Set([...selectedPermissions, "live_translator:access", permCode])));
      } else {
        setSelectedPermissions([...selectedPermissions, permCode]);
      }
    }
  };

  const toggleBreak = (breakId) => {
    if (selectedBreaks.includes(breakId)) {
      setSelectedBreaks(selectedBreaks.filter(id => id !== breakId));
    } else {
      setSelectedBreaks([...selectedBreaks, breakId]);
    }
  };

  const getRoleCardStyles = (code) => {
    if (code === "admin") {
      return {
        bgClass: "from-rose-500/10 via-rose-500/5 to-transparent",
        borderClass: "border-rose-200 dark:border-rose-900/40",
        badgeClass: "bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-900/50",
        iconColor: "text-rose-500"
      };
    }
    if (code === "supervisor") {
      return {
        bgClass: "from-indigo-500/10 via-indigo-500/5 to-transparent",
        borderClass: "border-indigo-200 dark:border-indigo-900/40",
        badgeClass: "bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50",
        iconColor: "text-indigo-500"
      };
    }
    if (code === "agent") {
      return {
        bgClass: "from-emerald-500/10 via-emerald-500/5 to-transparent",
        borderClass: "border-emerald-200 dark:border-emerald-900/40",
        badgeClass: "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50",
        iconColor: "text-emerald-500"
      };
    }
    return {
      bgClass: "from-purple-500/10 via-purple-500/5 to-transparent",
      borderClass: "border-purple-200 dark:border-purple-900/40",
      badgeClass: "bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-900/50",
      iconColor: "text-purple-500"
    };
  };

  const filteredRoles = roles.filter(
    (r) =>
      r.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.role_code?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-sm">
        <div>
          <h3 className="text-base font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
            <Shield size={18} className={text} />
            Rol ve Yetki Tanımları
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Sistem kullanıcılarının erişebileceği modülleri, yetkilerini ve molalarını detaylıca yapılandırın.
          </p>
        </div>

        {/* Search & Add Button */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <div className="relative">
            <input
              type="text"
              placeholder="Rollerde ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-48 text-xs pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} dark:focus:ring-rose-400/25 transition-all`}
            />
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-555" />
          </div>

          <button
            onClick={openAddModal}
            className={`p-2 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center h-8 w-8 shrink-0`}
            title="Yeni Rol Ekle"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {error && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-2xl text-primary dark:text-rose-400 text-xs font-bold flex items-center justify-between gap-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Success Alert Banner */}
      {success && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/15 border border-emerald-200/50 dark:border-emerald-900/30 rounded-2xl text-primary dark:text-emerald-400 text-xs font-bold flex items-center gap-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
          <CheckCircle size={15} /> Değişiklikler başarıyla kaydedildi!
        </div>
      )}

      {/* Roles Compact List */}
      {loading ? (
        <div className="text-center py-12 text-xs text-slate-500">Rol verileri yükleniyor...</div>
      ) : filteredRoles.length === 0 ? (
        <div className="p-16 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl text-slate-550 dark:text-slate-450 text-xs">
          Arama kriterine uygun veya kayıtlı sistem rolü bulunmuyor.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filteredRoles.map((r) => {
            const styles = getRoleCardStyles(r.role_code);
            const permStats = getRolePermissionStats(r);
            const permPercent = permStats.total > 0 ? Math.round((permStats.granted / permStats.total) * 100) : 0;
            const roleUsers = users.filter(
              (u) => u.username !== "admin" && String(u.role || "agent").toLowerCase() === String(r.role_code || "").toLowerCase()
            );
            const visibleRoleUsers = roleUsers.slice(0, 5);
            const extraUserCount = Math.max(0, roleUsers.length - visibleRoleUsers.length);

            return (
              <div
                key={r.id}
                className={`px-6 py-4 bg-gradient-to-r ${styles.bgClass} bg-white dark:bg-slate-900 border rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-200 hover:shadow-md ${styles.borderClass}`}
              >
                {/* 1. Role Name & Icon */}
                <div className="flex items-center gap-3.5 min-w-[220px] md:w-1/3">
                  <div className={`p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/40 dark:border-slate-800/50 shrink-0 ${styles.iconColor}`}>
                    <Shield size={18} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-sm text-slate-800 dark:text-white tracking-wide truncate">
                      {r.name}
                    </h4>
                    <span className="inline-block text-[10px] font-bold text-slate-400 dark:text-slate-500 font-mono">
                      {r.role_code}
                    </span>
                  </div>
                </div>

                {/* 2. Permission Summary (Total vs Granted) */}
                <div className="flex flex-col gap-1.5 min-w-[210px] md:w-1/3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      İzin Verilen Yetki
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border ${styles.badgeClass}`}>
                        {permStats.granted} / {permStats.total}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                        (Toplam {permStats.total} Yetki)
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${bg} rounded-full transition-all duration-300`}
                      style={{ width: `${permPercent}%` }}
                    />
                  </div>
                </div>

                {/* 3. Subscribers Avatar Stack */}
                <div className="flex items-center justify-start md:justify-center min-w-[160px] md:w-1/4">
                  {roleUsers.length === 0 ? (
                    <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 italic">
                      Bu rolde abone yok
                    </span>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center -space-x-2.5">
                        {visibleRoleUsers.map((u) => {
                          const avatarSrc =
                            u.avatar ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                              u.full_name || u.extension || u.id
                            )}`;
                          return (
                            <img
                              key={u.id || u.extension}
                              src={avatarSrc}
                              alt={u.full_name || "Abone"}
                              title={`${u.full_name || "Abone"}${u.extension ? ` (${u.extension})` : ""}`}
                              className="w-9 h-9 rounded-full border-2 border-white dark:border-slate-900 bg-slate-50 dark:bg-slate-800 object-cover shadow-sm transition-transform hover:scale-110 hover:z-10 cursor-pointer"
                            />
                          );
                        })}
                        {extraUserCount > 0 && (
                          <div
                            title={`${extraUserCount} abone daha`}
                            className="w-9 h-9 rounded-full border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-extrabold flex items-center justify-center shadow-sm z-10"
                          >
                            +{extraUserCount}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {roleUsers.length} Abone
                      </span>
                    </div>
                  )}
                </div>

                {/* 4. Edit & Delete Buttons */}
                <div className="flex items-center justify-end gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100 dark:border-slate-800/40 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(r)}
                    title="Rolü Düzenle"
                    className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-950 flex items-center justify-center transition-all cursor-pointer"
                  >
                    <Edit2 size={14} />
                  </button>
                  {!["admin", "superadmin"].includes(String(r.role_code || "").toLowerCase()) ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteRole(r.id)}
                      title="Rolü Sil"
                      className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-rose-200 dark:hover:border-rose-900/50 hover:bg-rose-50/40 dark:hover:bg-rose-950/30 flex items-center justify-center text-xs font-bold transition-all cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title="Sistem yönetici rolü silinemez"
                      className="p-2 text-slate-300 dark:text-slate-700 rounded-xl border border-slate-100 dark:border-slate-800/50 flex items-center justify-center cursor-not-allowed opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* POPUP MODAL (Add / Edit Form with Left Sidebar Tabs) */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-all duration-300">
          <div className="w-full max-w-5xl max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-950/20 shrink-0">
              <div className="flex items-center gap-2">
                <Shield size={16} className="text-primary" />
                <h3 className="text-xs font-bold text-slate-700 dark:text-white uppercase tracking-wider">
                  {editingRole ? `Rolü Düzenle: ${editingRole.name}` : "Yeni Rol Tanımla"}
                </h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 overflow-hidden">
              {/* Top Bar: Rol Kodu & Rol İsmi */}
              <div className="px-6 py-4 bg-slate-50/40 dark:bg-slate-950/20 border-b border-slate-100 dark:border-slate-800/60 shrink-0">
                {error && (
                  <div className="mb-3 p-3 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-xl text-primary dark:text-rose-400 text-xs font-bold flex items-center justify-between gap-2.5">
                    <span>{error}</span>
                    <button type="button" onClick={() => setError("")} className="text-slate-400 hover:text-slate-600">
                      <X size={14} />
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Role Code */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider mb-1">
                      Rol Kodu
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Örn: satis_sefi, rapor_izleyici, operasyon"
                      value={roleCode}
                      onChange={(e) => setRoleCode(e.target.value)}
                      disabled={!!editingRole && ["admin", "agent", "supervisor"].includes(editingRole.role_code)}
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none disabled:opacity-50"
                    />
                  </div>
                  {/* Role Name */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider mb-1">
                      Rol İsmi
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Örn: Müşteri Temsilcisi"
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Split Content: Left Sidebar Tabs + Right Permission Panel */}
              <div className="flex flex-1 overflow-hidden min-h-[380px]">
                {/* Left Sidebar Tabs */}
                <div className="w-64 sm:w-72 bg-slate-50/50 dark:bg-slate-950/30 border-r border-slate-100 dark:border-slate-800/60 p-3.5 shrink-0 overflow-y-auto">
                  <div className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2.5 mb-2">
                    Yetki Başlıkları
                  </div>
                  <nav className="space-y-1">
                    {ROLE_MODAL_CATEGORIES.map((cat) => {
                      const TabIcon = cat.icon;
                      const isActive = activeModalTab === cat.id;
                      let grantedInCat = 0;
                      let totalInCat = 0;
                      if (cat.id === "breaks") {
                        totalInCat = breaks.length;
                        grantedInCat = breaks.filter((b) => selectedBreaks.includes(b.id)).length;
                      } else {
                        const codes = getCategoryPermissionCodes(cat);
                        totalInCat = codes.length;
                        grantedInCat = codes.filter((c) => selectedPermissions.includes(c)).length;
                      }

                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setActiveModalTab(cat.id)}
                          className={
                            "w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left " +
                            (isActive
                              ? "bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700"
                              : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")
                          }
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TabIcon size={15} className="shrink-0" />
                            <span className="truncate">{cat.name}</span>
                          </div>
                          <span
                            className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 ${
                              grantedInCat > 0
                                ? `${lightBg} ${text}`
                                : "bg-slate-200/70 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {grantedInCat}/{totalInCat}
                          </span>
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {/* Right Active Category Content */}
                <div className="flex-1 overflow-y-auto p-6">
                  {(() => {
                    const activeCat = ROLE_MODAL_CATEGORIES.find((c) => c.id === activeModalTab) || ROLE_MODAL_CATEGORIES[0];

                    if (activeCat.id === "breaks") {
                      const allBreaksSelected = breaks.length > 0 && breaks.every((b) => selectedBreaks.includes(b.id));
                      return (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
                            <div>
                              <h4 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                                {activeCat.name}
                              </h4>
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                Bu role sahip temsilcilerin kullanabileceği mola tiplerini seçin.
                              </p>
                            </div>
                            {breaks.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (allBreaksSelected) {
                                    setSelectedBreaks([]);
                                  } else {
                                    setSelectedBreaks(breaks.map((b) => b.id));
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                              >
                                {allBreaksSelected ? "Tümünü Kaldır" : "Tümünü Seç"}
                              </button>
                            )}
                          </div>

                          {breaks.length === 0 ? (
                            <p className="text-xs italic text-slate-400">
                              Sistemde tanımlı mola bulunmamaktadır. Lütfen önce Mola Tanımları yapın.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                              {breaks.map((b) => {
                                const isSelected = selectedBreaks.includes(b.id);
                                return (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => toggleBreak(b.id)}
                                    style={{
                                      borderColor: isSelected ? b.color : "transparent",
                                      backgroundColor: isSelected ? `${b.color}15` : ""
                                    }}
                                    className={`p-3 rounded-2xl border flex items-center justify-between text-left transition-all ${
                                      isSelected
                                        ? "text-slate-800 dark:text-white"
                                        : "bg-slate-50/50 dark:bg-slate-950/20 text-slate-600 dark:text-slate-400 border-slate-200/60 dark:border-slate-800/80 hover:bg-slate-50"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        style={{ backgroundColor: b.color }}
                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                      />
                                      <span className="text-xs font-bold truncate">{b.name}</span>
                                    </div>
                                    <div
                                      className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all shrink-0 ${
                                        isSelected
                                          ? "text-white"
                                          : "border-slate-300 dark:border-slate-700 bg-transparent"
                                      }`}
                                      style={{
                                        backgroundColor: isSelected ? b.color : "",
                                        borderColor: isSelected ? b.color : ""
                                      }}
                                    >
                                      {isSelected && <Check size={10} strokeWidth={3} />}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    const catCodes = getCategoryPermissionCodes(activeCat);
                    const allCatSelected = catCodes.length > 0 && catCodes.every((c) => selectedPermissions.includes(c));

                    return (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
                          <div>
                            <h4 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                              {activeCat.name}
                            </h4>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                              Bu başlık altındaki modül ve işlem yetkilerini yapılandırın.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (allCatSelected) {
                                setSelectedPermissions(selectedPermissions.filter((p) => !catCodes.includes(p)));
                              } else {
                                setSelectedPermissions(Array.from(new Set([...selectedPermissions, ...catCodes])));
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shrink-0"
                          >
                            {allCatSelected ? "Tümünü Kaldır" : "Tümünü Seç"}
                          </button>
                        </div>

                        <div className="space-y-3">
                          {visibleSystemFeatures.filter((f) => activeCat.items.includes(f.id)).map((feat) => {
                            const Icon = feat.icon;
                            const accessKey = feat.id.includes(":") ? feat.id : `${feat.id}:access`;
                            const hasAccessSelected =
                              selectedPermissions.includes(accessKey) || selectedPermissions.includes(`${feat.id}:access`);

                            return (
                              <div
                                key={feat.id}
                                className="p-4 bg-slate-50/50 dark:bg-slate-950/20 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl flex flex-col gap-4"
                              >
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                  {/* Title & Icon Header */}
                                  <div className="flex items-center gap-3 md:w-2/5 shrink-0">
                                    <div className="p-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-500 dark:text-slate-400">
                                      <Icon size={14} />
                                    </div>
                                    <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                                      {feat.name}
                                    </span>
                                  </div>

                                  {/* Granular Action Switches */}
                                  <div className="flex flex-wrap gap-2.5 flex-1 md:justify-end">
                                    {feat.type === "crud" && (
                                      <>
                                        {/* Read */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission(`${feat.id}:read`)}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes(`${feat.id}:read`)
                                              ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Eye size={10} />
                                          <span>Görüntüleme</span>
                                        </button>

                                        {/* Write */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission(`${feat.id}:write`)}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes(`${feat.id}:write`)
                                              ? "bg-blue-50 dark:bg-blue-950/20 text-primary dark:text-blue-400 border-blue-200 dark:border-blue-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Edit3 size={10} />
                                          <span>Düzenleme</span>
                                        </button>

                                        {/* Delete */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission(`${feat.id}:delete`)}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes(`${feat.id}:delete`)
                                              ? "bg-rose-50 dark:bg-rose-950/20 text-primary dark:text-rose-500 border-rose-200 dark:border-rose-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Trash size={10} />
                                          <span>Silme</span>
                                        </button>
                                      </>
                                    )}

                                    {feat.type === "crud_partial" && (
                                      <>
                                        {/* Read */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission(`${feat.id}:read`)}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes(`${feat.id}:read`)
                                              ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Eye size={10} />
                                          <span>Görüntüleme</span>
                                        </button>

                                        {/* Write */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission(`${feat.id}:write`)}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes(`${feat.id}:write`)
                                              ? "bg-blue-50 dark:bg-blue-950/20 text-primary dark:text-blue-400 border-blue-200 dark:border-blue-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Edit3 size={10} />
                                          <span>Güncelleme</span>
                                        </button>
                                      </>
                                    )}

                                    {feat.type === "access" && (
                                      <button
                                        type="button"
                                        onClick={() => togglePermission(accessKey)}
                                        className={`px-3 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                          hasAccessSelected
                                            ? "bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/40"
                                            : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                        }`}
                                      >
                                        <Unlock size={10} />
                                        <span>Erişim İzni</span>
                                      </button>
                                    )}

                                    {feat.type === "call_monitor" && (
                                      <>
                                        {/* Fısıldama / Dinleme */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission("call_monitor:listen")}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes("call_monitor:listen")
                                              ? `${lightBg} ${text} ${border}`
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Headphones size={10} />
                                          <span>Fısıldama (Dinleme)</span>
                                        </button>

                                        {/* Sufle Verme */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission("call_monitor:whisper")}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes("call_monitor:whisper")
                                              ? `${lightBg} ${text} ${border}`
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Mic size={10} />
                                          <span>Sufle Verme</span>
                                        </button>

                                        {/* Araya Girme */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission("call_monitor:barge")}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes("call_monitor:barge")
                                              ? `${lightBg} ${text} ${border}`
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <PhoneCall size={10} />
                                          <span>Araya Girme</span>
                                        </button>
                                      </>
                                    )}

                                    {feat.type === "server_control" && (
                                      <>
                                        {/* Görüntüleme (İzleme & Log) */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission("server_control:read")}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes("server_control:read")
                                              ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Eye size={10} />
                                          <span>Görüntüleme (İzleme)</span>
                                        </button>

                                        {/* Servis Müdahalesi */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission("server_control:write")}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes("server_control:write")
                                              ? "bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Sliders size={10} />
                                          <span>Servis Müdahalesi</span>
                                        </button>

                                        {/* Sunucu Güç (Reboot / Kapat) */}
                                        <button
                                          type="button"
                                          onClick={() => togglePermission("server_control:power")}
                                          className={`px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all flex items-center gap-1.5 ${
                                            selectedPermissions.includes("server_control:power")
                                              ? "bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/40"
                                              : "bg-white dark:bg-slate-900 text-slate-450 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                                          }`}
                                        >
                                          <Power size={10} />
                                          <span>Reboot / Kapat</span>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Nested Sub-Options for TV / Kiosk Mode (wallboard) */}
                                {feat.id === "wallboard" && hasAccessSelected && (
                                  <div className="mt-1 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
                                    <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
                                      Wallboard Görünüm &amp; TV Modu Alt Yetkisi
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                      {WALLBOARD_SUB_PERMS.map((wbItem) => {
                                        const isWbSelected = selectedPermissions.includes(wbItem.id);
                                        return (
                                          <button
                                            key={wbItem.id}
                                            type="button"
                                            onClick={() => togglePermission(wbItem.id)}
                                            className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-1.5 text-left ${
                                              isWbSelected
                                                ? `${lightBg} ${text} ${border}`
                                                : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                            }`}
                                          >
                                            <div
                                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                                isWbSelected
                                                  ? `${bg} border-transparent text-white`
                                                  : "border-slate-300 dark:border-slate-700"
                                              }`}
                                            >
                                              {isWbSelected && <Check size={9} strokeWidth={3} />}
                                            </div>
                                            <span>{wbItem.name}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Nested Sub-Options for Supervizor İşlemleri (supervisor & wallboard) */}
                                {(feat.id === "supervisor" || (feat.id === "wallboard" && hasAccessSelected)) && (
                                  <div className="mt-1 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
                                    <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
                                      Supervizor İşlemleri & Canlı Müdahale Alt Yetkileri
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                      {SUPERVISOR_SUB_PERMS.map((supItem) => {
                                        const isSupSelected = selectedPermissions.includes(supItem.id);
                                        return (
                                          <button
                                            key={supItem.id}
                                            type="button"
                                            onClick={() => togglePermission(supItem.id)}
                                            className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-1.5 text-left ${
                                              isSupSelected
                                                ? `${lightBg} ${text} ${border}`
                                                : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                            }`}
                                          >
                                            <div
                                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                                isSupSelected
                                                  ? `${bg} border-transparent text-white`
                                                  : "border-slate-300 dark:border-slate-700"
                                              }`}
                                            >
                                              {isSupSelected && <Check size={9} strokeWidth={3} />}
                                            </div>
                                            <span>{supItem.name}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Nested Sub-Options for Canlı Çeviri & Simultane Tercüman (live_translator) */}
                                {feat.id === "live_translator" && (
                                  <div className="mt-1 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
                                    <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
                                      Canlı Çeviri & Simultane Tercüman Alt Yetkileri
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                      {LIVE_TRANSLATOR_SUB_PERMS.filter((ltItem) => isSubFeatureAllowedByLicense(ltItem.id)).map((ltItem) => {
                                        const isLtSelected = selectedPermissions.includes(ltItem.id);
                                        return (
                                          <button
                                            key={ltItem.id}
                                            type="button"
                                            onClick={() => togglePermission(ltItem.id)}
                                            className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-1.5 text-left ${
                                              isLtSelected
                                                ? `${lightBg} ${text} ${border}`
                                                : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                            }`}
                                          >
                                            <div
                                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                                isLtSelected
                                                  ? `${bg} border-transparent text-white`
                                                  : "border-slate-300 dark:border-slate-700"
                                              }`}
                                            >
                                              {isLtSelected && <Check size={9} strokeWidth={3} />}
                                            </div>
                                            <span>{ltItem.name}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Nested Sub-Options for AI Fısıldama Yönetimi (ai_whisper) */}
                                {feat.id === "ai_whisper" && (
                                  <div className="mt-1 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
                                    <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
                                      Canlı Çağrı Müdahale Yetkileri (AI Temsilciler & İnsan Temsilciler)
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                      {CALL_MONITOR_PERMS.map((monItem) => {
                                        const isMonSelected = selectedPermissions.includes(monItem.id);
                                        return (
                                          <button
                                            key={monItem.id}
                                            type="button"
                                            onClick={() => togglePermission(monItem.id)}
                                            className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-1.5 text-left ${
                                              isMonSelected
                                                ? `${lightBg} ${text} ${border}`
                                                : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                            }`}
                                          >
                                            <div
                                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                                isMonSelected
                                                  ? `${bg} border-transparent text-white`
                                                  : "border-slate-300 dark:border-slate-700"
                                              }`}
                                            >
                                              {isMonSelected && <Check size={9} strokeWidth={3} />}
                                            </div>
                                            <span>{monItem.name}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Nested Sub-Options for Web Telefon / Temsilci Çağrı Paneli (call_panel) */}
                                {feat.id === "call_panel" && hasAccessSelected && (
                                  <div className="mt-1 pt-3.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-4">
                                    {CALL_PANEL_SUB_GROUPS.map((subGroup) => {
                                      const visibleSubItems = subGroup.items.filter((subItem) =>
                                        isSubFeatureAllowedByLicense(subItem.id)
                                      );
                                      if (visibleSubItems.length === 0) return null;
                                      return (
                                      <div key={subGroup.id} className="space-y-2">
                                        <div className="flex items-center justify-between">
                                          <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                                            {subGroup.title}
                                          </span>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                          {visibleSubItems.map((subItem) => {
                                            const isSubSelected = selectedPermissions.includes(subItem.id);
                                            return (
                                              <button
                                                key={subItem.id}
                                                type="button"
                                                onClick={() => togglePermission(subItem.id)}
                                                className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-1.5 text-left ${
                                                  isSubSelected
                                                    ? subItem.isRestriction
                                                      ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800/60"
                                                      : `${lightBg} ${text} ${border}`
                                                    : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                                }`}
                                              >
                                                <div
                                                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                                    isSubSelected
                                                      ? subItem.isRestriction
                                                        ? "bg-amber-500 border-amber-500 text-white"
                                                        : `${bg} border-transparent text-white`
                                                      : "border-slate-300 dark:border-slate-700"
                                                  }`}
                                                >
                                                  {isSubSelected && <Check size={9} strokeWidth={3} />}
                                                </div>
                                                <span>{subItem.name}</span>
                                                {subItem.isRestriction && (
                                                  <span className="px-1.5 py-0.5 rounded-md text-[8px] font-extrabold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                                                    Kısıtlama
                                                  </span>
                                                )}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Nested Sub-Options for Temsilci Profil Ayarları Sekmeleri (profile_settings) */}
                                {feat.id === "profile_settings" && (() => {
                                  const selectedTabCount = PROFILE_SETTINGS_SUB_PERMS.filter((p) =>
                                    selectedPermissions.includes(p.id)
                                  ).length;
                                  const allProfileTabsSelected = selectedTabCount === PROFILE_SETTINGS_SUB_PERMS.length;
                                  return (
                                    <div className="mt-1 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                                          Görünür Profil Ayarları Sekmeleri ({selectedTabCount}/{PROFILE_SETTINGS_SUB_PERMS.length})
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (allProfileTabsSelected) {
                                              setSelectedPermissions(
                                                selectedPermissions.filter(
                                                  (p) =>
                                                    p !== "profile_settings:access" &&
                                                    p !== "profile_settings" &&
                                                    !DEFAULT_PROFILE_SETTINGS_SUB_PERMS.includes(p)
                                                )
                                              );
                                            } else {
                                              setSelectedPermissions(
                                                Array.from(
                                                  new Set([
                                                    ...selectedPermissions,
                                                    "profile_settings:access",
                                                    ...DEFAULT_PROFILE_SETTINGS_SUB_PERMS
                                                  ])
                                                )
                                              );
                                            }
                                          }}
                                          className={`px-2 py-0.5 rounded-lg text-[9.5px] font-bold border transition cursor-pointer ${
                                            allProfileTabsSelected
                                              ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600"
                                              : `${lightBg} ${text} ${borderLight}`
                                          }`}
                                        >
                                          {allProfileTabsSelected ? "Tüm Sekmeleri Kapat" : "Tüm Sekmeleri Aç"}
                                        </button>
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        {PROFILE_SETTINGS_SUB_PERMS.map((psItem) => {
                                          const isPsSelected = selectedPermissions.includes(psItem.id);
                                          return (
                                            <button
                                              key={psItem.id}
                                              type="button"
                                              onClick={() => togglePermission(psItem.id)}
                                              className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-1.5 text-left cursor-pointer ${
                                                isPsSelected
                                                  ? `${lightBg} ${text} ${border}`
                                                  : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                              }`}
                                            >
                                              <div
                                                className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                                  isPsSelected
                                                    ? `${bg} border-transparent text-white`
                                                    : "border-slate-300 dark:border-slate-700"
                                                }`}
                                              >
                                                {isPsSelected && <Check size={9} strokeWidth={3} />}
                                              </div>
                                              <span>{psItem.name}</span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Modal Footer Action Buttons */}
              <div className="flex gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800/60 bg-slate-50/40 dark:bg-slate-950/20 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold ${bg} ${hover} text-white transition-all shadow-md disabled:opacity-50`}
                >
                  {submitting ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={!!deleteTargetId}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteRole}
        title="Rolü Sil"
        message="Seçilen sistem rolünü silmek istediğinize emin misiniz? Bu role sahip kullanıcılar varsayılan erişim haklarına düşecektir. Bu işlem geri alınamaz."
      />
    </div>
  );
}
