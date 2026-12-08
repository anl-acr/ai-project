#!/usr/bin/env node
/**
 * Nornia Web Portal & 12 Sayfalık Satış Kataloğu — Kurumsal Ekran Görüntüsü Üretici (Local Prod + CDP)
 * ===================================================================================================
 * Yerel `frontend/` production build'ini (`next start`) zengin kurumsal demo verisi sunan mock proxy
 * arkasında çalıştırır ve tüm 12 web sitesi / satış broşürü görselini güncel Nornia temasıyla
 * (Apple Bento + Orman Yeşili, 0 turuncu kalıntısı, 0 kişisel veri sızıntısı) 1.5x Retina JPEG üretir.
 */

import fs from "fs";
import http from "http";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, "../..");
const FRONTEND_DIR = path.join(REPO_ROOT, "frontend");
const OUT_DIR = path.join(REPO_ROOT, "portals/web-portal/public/screenshots");

const NEXT_PORT = 13241;
const PROXY_PORT = 13242;
const CDP_PORT = 9268;

const THEME_COLOR = process.env.NORNIA_THEME_COLOR || "21, 128, 61"; // Orman Yeşili (#15803d)
const UI_TEMPLATE = process.env.NORNIA_UI_TEMPLATE || "bento"; // Apple Bento

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function startNextServer() {
  const nextBin = path.join(FRONTEND_DIR, "node_modules/.bin/next");
  return spawn(nextBin, ["start", "-p", String(NEXT_PORT), "-H", "127.0.0.1"], {
    cwd: FRONTEND_DIR,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "ignore", "ignore"],
  });
}

async function waitForHttp(url, retries = 60) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return true;
    } catch {}
    await sleep(300);
  }
  throw new Error(`Timeout waiting for ${url}`);
}

function buildMockData() {
  const nowIso = new Date().toISOString();
  const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

  const users = [
    { id: "admin", username: "selin.demir", name: "Selin Demir", full_name: "Selin Demir", email: "selin.demir@nornia.com.tr", extension: "1000", role: "admin", status: "active", is_online: true, ip_address: "10.20.4.18", agent_status: "available" },
    { id: "u1001", username: "ahmet.yilmaz", name: "Ahmet Yılmaz", full_name: "Ahmet Yılmaz", email: "ahmet.yilmaz@nornia.com.tr", extension: "1001", role: "agent", status: "active", is_online: true, ip_address: "10.20.4.21", agent_status: "available" },
    { id: "u1002", username: "zeynep.kaya", name: "Zeynep Kaya", full_name: "Zeynep Kaya", email: "zeynep.kaya@nornia.com.tr", extension: "1002", role: "agent", status: "active", is_online: true, ip_address: "10.20.4.24", agent_status: "on_call" },
    { id: "u1003", username: "burak.sahin", name: "Burak Şahin", full_name: "Burak Şahin", email: "burak.sahin@nornia.com.tr", extension: "1003", role: "agent", status: "active", is_online: true, ip_address: "10.20.4.30", agent_status: "available" },
    { id: "u1004", username: "elif.aydin", name: "Elif Aydın", full_name: "Elif Aydın", email: "elif.aydin@nornia.com.tr", extension: "1004", role: "supervisor", status: "active", is_online: true, ip_address: "10.20.4.12", agent_status: "available" },
    { id: "u1005", username: "murat.ozturk", name: "Murat Öztürk", full_name: "Murat Öztürk", email: "murat.ozturk@nornia.com.tr", extension: "1005", role: "agent", status: "active", is_online: false, ip_address: "", agent_status: "offline" },
  ];

  const contacts = [
    { id: "c1", name: "Mert Arslan", full_name: "Mert Arslan", first_name: "Mert", last_name: "Arslan", company: "Anadolu Lojistik A.Ş.", phone: "05325551234", phone_number: "05325551234", email: "mert.arslan@anadolulojistik.com.tr", vip: true },
    { id: "c2", name: "Deniz Çelik", full_name: "Deniz Çelik", first_name: "Deniz", last_name: "Çelik", company: "Ege Medikal Grup", phone: "05334128890", phone_number: "05334128890", email: "deniz.celik@egemedikal.com.tr", vip: true },
    { id: "c3", name: "Kaan Yıldırım", full_name: "Kaan Yıldırım", first_name: "Kaan", last_name: "Yıldırım", company: "Marmara Teknoloji", phone: "05427893310", phone_number: "05427893310", email: "kaan@marmaratek.com.tr", vip: false },
    { id: "c4", name: "Ayşe Aksoy", full_name: "Ayşe Aksoy", first_name: "Ayşe", last_name: "Aksoy", company: "Bosphorus Finans", phone: "05356104422", phone_number: "05356104422", email: "ayse.aksoy@bosphorusfinans.com.tr", vip: false },
  ];

  const aiAgents = [
    {
      id: "ai-satis",
      name: "Kurumsal Satış & Randevu Asistanı",
      role: "Müşteri Temsilcisi",
      status: "active",
      is_active: true,
      model: "models/gemini-2.5-flash-native-audio-latest",
      voice: "Aoede (Doğal Türkçe - Kadın)",
      barge_in: true,
      allow_barge_in: true,
      system_instruction: "Kurumsal santral paketleri, fiyatlandırma ve demo randevuları hakkında doğal ve çözüm odaklı bilgi ver; uygun slotları PostgreSQL takvimine kaydet.",
    },
    {
      id: "ai-destek",
      name: "7/24 Teknik Destek Asistanı",
      role: "Teknik Destek",
      status: "active",
      is_active: true,
      model: "models/gemini-2.5-flash-native-audio-latest",
      voice: "Puck (Doğal Türkçe - Erkek)",
      barge_in: true,
      allow_barge_in: true,
      system_instruction: "RAG bilgi bankasından IP telefon kurulumu, SIP trunk ve uzaktan erişim sorularını yanıtla; kritik arızalarda Teknik Destek kuyruğuna (2002) aktar.",
    },
    {
      id: "ai-vip",
      name: "Çok Dilli VIP Resepsiyonist",
      role: "Karşılama & Yönlendirme",
      status: "active",
      is_active: true,
      model: "models/gemini-2.5-flash-native-audio-latest",
      voice: "Kore (TR / EN / DE - Çok Dilli)",
      barge_in: true,
      allow_barge_in: true,
      system_instruction: "Arayan kişinin dilini otomatik algıla, isimle personel transferi yap veya ilgili departman kuyruğuna yönlendir.",
    },
    {
      id: "ai-tahsilat",
      name: "Fatura & Hatırlatma Asistanı",
      role: "Dış Arama & Bilgi",
      status: "active",
      is_active: true,
      model: "ollama/llama3.1-8b-local (On-Prem)",
      voice: "Leda (Yerel Piper TTS - KVKK)",
      barge_in: true,
      allow_barge_in: true,
      system_instruction: "Kurum içi yerel LLM ve Whisper ile tam KVKK uyumlu fatura bilgilendirme ve randevu teyit görüşmeleri gerçekleştir.",
    },
  ];

  const omnichannelChats = [
    {
      id: "chat-wa-1",
      channel: "whatsapp",
      status: "open",
      sender_name: "Mert Arslan",
      sender_info: "+90 532 555 12 34",
      recipient_info: "Satış Hattı • 0850 360 73 90",
      assigned_agent: "ai",
      assigned_user: null,
      qa_score: 96,
      last_message_text: "Harika, yarın saat 14:30 için 50 dahili On-Premise + Nornia Connect demo randevunuz oluşturuldu.",
      last_message_time: minsAgo(2),
      last_message_direction: "outbound",
      last_message_sender: "ai",
    },
    {
      id: "chat-ig-2",
      channel: "instagram",
      status: "open",
      sender_name: "Deniz Çelik",
      sender_info: "@denizcelik_med",
      recipient_info: "@nornia.tr",
      assigned_agent: "human",
      assigned_user: "Selin Demir (1000)",
      qa_score: 94,
      last_message_text: "Çok şubeli klinik grubumuz için 6 dilde AI Canlı Çeviri paketini test edebilir miyiz?",
      last_message_time: minsAgo(9),
      last_message_direction: "inbound",
      last_message_sender: "customer",
    },
    {
      id: "chat-mail-3",
      channel: "email",
      status: "open",
      sender_name: "Kaan Yıldırım",
      sender_info: "kaan@marmaratek.com.tr",
      recipient_info: "info@nornia.com.tr",
      assigned_agent: "ai",
      assigned_user: null,
      qa_score: 92,
      last_message_text: "E-Posta Konusu: Yealink T46U & Cisco 8845 Oto-Provizyon Teklifi — Merhaba, 120 cihazlık geçiş planımızı paylaşıyorum...",
      last_message_time: minsAgo(21),
      last_message_direction: "inbound",
      last_message_sender: "customer",
    },
    {
      id: "chat-tg-4",
      channel: "telegram",
      status: "open",
      sender_name: "Ayşe Aksoy",
      sender_info: "@ayse_aksoy",
      recipient_info: "@NorniaDestekBot",
      assigned_agent: "ai",
      assigned_user: null,
      qa_score: 98,
      last_message_text: "WireGuard SIP Edge bağlantısı tamamlandı, uzak ofis masa telefonumuz anında çevrimiçi oldu.",
      last_message_time: minsAgo(34),
      last_message_direction: "inbound",
      last_message_sender: "customer",
    },
    {
      id: "chat-wa-5",
      channel: "whatsapp",
      status: "open",
      sender_name: "Emre Koç",
      sender_info: "+90 541 220 77 18",
      recipient_info: "Destek Hattı • 0850 360 73 91",
      assigned_agent: "human",
      assigned_user: "Ahmet Yılmaz (1001)",
      qa_score: 91,
      last_message_text: "Cevapsız aramam sonrası otomatik WhatsApp dönüşünüz için teşekkürler, fatura detayını rica ediyorum.",
      last_message_time: minsAgo(48),
      last_message_direction: "inbound",
      last_message_sender: "customer",
    },
  ];

  const omnichannelMessages = {
    "chat-wa-1": [
      { id: "m1", direction: "inbound", sender: "customer", text: "Merhaba, 3 şubemiz ve toplam 50 dahili için On-Premise Nornia AI Santral kurulumu hakkında bilgi alabilir miyim?", timestamp: minsAgo(11) },
      { id: "m2", direction: "outbound", sender: "ai", text: "Merhaba Mert Bey! Elbette, Nornia On-Premise ISO veya Ubuntu 24.04 kurulumuyla 15 dakikada kendi sunucunuzda devreye alınır. Şubeleriniz arasında güvenlik duvarında tek bir port bile açmadan Nornia Connect tüneliyle HD ses ve uzak IP telefon bağlantısı kurabilirsiniz.", timestamp: minsAgo(10) },
      { id: "m3", direction: "inbound", sender: "customer", text: "Süper! Yerel Ollama + Whisper ile verilerin dışarı çıkmadan çalışması bizim için kritik. Yarın 14:30'da canlı teknik demo planlayabilir miyiz?", timestamp: minsAgo(4) },
      { id: "m4", direction: "system", sender: "system", text: "AI Asistan • PostgreSQL Randevu Aracı çalıştırıldı (#RND-2048)", timestamp: minsAgo(3) },
      { id: "m5", direction: "outbound", sender: "ai", text: "Harika, yarın saat 14:30 için 50 dahili On-Premise + Nornia Connect demo randevunuz oluşturuldu. Takvim daveti ve 12 sayfalık teknik kataloğumuz e-posta adresinize iletildi. Canlı bir uzmanımıza bağlanmak isterseniz yazmanız yeterli!", timestamp: minsAgo(2) },
    ],
  };

  const queueSlaData = {
    summary: {
      sla_threshold_seconds: 20,
      sla_pct: 94.2,
      answered_in_sla: 1172,
      total_offered: 1284,
      total_answered: 1244,
      asa_seconds: 11,
      aht_seconds: 198,
      avg_hold_seconds: 14,
      avg_acw_seconds: 22,
      abandon_pct: 3.1,
      total_abandoned: 40,
      short_abandoned: 18,
      awt_seconds: 34,
    },
    buckets: [
      { bucket: "0 - 10 sn", share_pct: 64.5, answered: 828, abandoned: 6 },
      { bucket: "11 - 20 sn", share_pct: 26.8, answered: 344, abandoned: 12 },
      { bucket: "21 - 40 sn", share_pct: 5.4, answered: 52, abandoned: 10 },
      { bucket: "41 - 60 sn", share_pct: 2.1, answered: 14, abandoned: 7 },
      { bucket: "60+ sn", share_pct: 1.2, answered: 6, abandoned: 5 },
    ],
    queues: [
      { queue_extension: "2000", queue_name: "Kurumsal Satış Kuyruğu", offered: 486, answered: 474, answered_in_sla: 456, abandoned: 12, short_abandoned: 6, sla_pct: 96.2, asa_seconds: 9, avg_talk_seconds: 174, avg_hold_seconds: 11, avg_acw_seconds: 19, aht_seconds: 204 },
      { queue_extension: "2001", queue_name: "Teknik Destek & Operasyon", offered: 412, answered: 396, answered_in_sla: 368, abandoned: 16, short_abandoned: 7, sla_pct: 92.9, asa_seconds: 14, avg_talk_seconds: 218, avg_hold_seconds: 19, avg_acw_seconds: 26, aht_seconds: 263 },
      { queue_extension: "2002", queue_name: "VIP Öncelikli Müşteri Hattı", offered: 218, answered: 215, answered_in_sla: 211, abandoned: 3, short_abandoned: 2, sla_pct: 98.1, asa_seconds: 6, avg_talk_seconds: 148, avg_hold_seconds: 8, avg_acw_seconds: 16, aht_seconds: 172 },
      { queue_extension: "2003", queue_name: "Fatura & Sözleşme Hattı", offered: 168, answered: 159, answered_in_sla: 137, abandoned: 9, short_abandoned: 3, sla_pct: 86.2, asa_seconds: 16, avg_talk_seconds: 132, avg_hold_seconds: 12, avg_acw_seconds: 21, aht_seconds: 165 },
    ],
    daily_volume: [
      { date: "08 Ara", offered: 268, answered: 261, abandoned: 7, answer_rate: 97.4, sla_pct: 95.1 },
      { date: "07 Ara", offered: 244, answered: 236, abandoned: 8, answer_rate: 96.7, sla_pct: 93.8 },
      { date: "06 Ara", offered: 259, answered: 252, abandoned: 7, answer_rate: 97.3, sla_pct: 94.6 },
    ],
    weekly_volume: [
      { week: "49. Hafta", offered: 1284, answered: 1244, abandoned: 40, answer_rate: 96.9, sla_pct: 94.2 },
    ],
  };

  const qaTriageRadar = {
    digest: {
      total_calls_processed: 4862,
      tier1_clean_count: 4327,
      tier1_clean_pct: 89.0,
      tier2_flagged_count: 535,
      pending_cases: 14,
      critical_cases: 4,
      compliance_breaches: 2,
      avg_qa_score: 91.4,
      precision_pct: 96,
      estimated_llm_calls_saved: 4327,
      estimated_cost_saved_usd: 216,
    },
    spikes: [
      {
        tag: "Kargo / Teslimat Gecikmesi",
        current_count: 28,
        baseline_count: 6,
        ratio: 4.7,
        severity: "critical",
        sample_quote: "Siparişim 3 gündür dağıtım merkezinde bekliyor, acil çözüm istiyorum.",
      },
      {
        tag: "Mobil Uygulama Giriş Hatası",
        current_count: 14,
        baseline_count: 4,
        ratio: 3.5,
        severity: "high",
        sample_quote: "QR kod okuttuktan sonra doğrulama ekranında bekliyor.",
      },
    ],
    agent_outliers: [
      {
        agent_name: "Burak Şahin",
        agent_ext: "1003",
        case_count: 5,
        avg_risk: 74,
        team_avg_risk: 28,
        z_score: 2.6,
        top_issue: "KVKK Aydınlatma Atlandı",
      },
    ],
    root_causes: [
      { tag: "KVKK / Kimlik Doğrulama Eksikliği", count: 4 },
      { tag: "İptal / Churn Tehdidi", count: 5 },
      { tag: "Teslimat Gecikmesi Eskalasyonu", count: 3 },
      { tag: "Fatura İtirazı", count: 2 },
    ],
  };

  const qaTriageInbox = {
    counts: {
      pending: 14,
      in_review: 3,
      resolved: 42,
      dismissed: 9,
      critical: 4,
      high: 10,
      compliance: 2,
      critical_pending: 4,
      compliance_pending: 2,
      coached: 18,
      callback_scheduled: 9,
    },
    items: [
      {
        id: 901,
        call_id: "call-qa-901",
        status: "pending",
        severity: "critical",
        final_risk_score: 92,
        qa_score: 54,
        churn_risk: 86,
        compliance_breach: true,
        root_cause_tag: "KVKK Doğrulama Eksikliği & İptal Tehdidi",
        caller_number: "0532 555 12 34",
        agent_name: "Burak Şahin",
        agent_ext: "1003",
        queue_name: "Teknik Destek",
        call_duration: 248,
        evidence_quote: "Kimlik teyidi yapmadan yeni adresimi ve fatura tutarımı paylaştınız, aboneliğimi iptal etmek istiyorum!",
        evidence_sec: 142,
        call_started_at: minsAgo(14),
        created_at: minsAgo(13),
        tier1_signals: ["Öfke / Yüksek Ses", "İptal Kelimesi", "KVKK Anahtar Kelime"],
      },
      {
        id: 902,
        call_id: "call-qa-902",
        status: "pending",
        severity: "critical",
        final_risk_score: 84,
        qa_score: 62,
        churn_risk: 78,
        compliance_breach: false,
        root_cause_tag: "Tekrarlayan Arıza Eskalasyonu",
        caller_number: "0533 412 88 90",
        agent_name: "Zeynep Kaya",
        agent_ext: "1002",
        queue_name: "Kurumsal Satış",
        call_duration: 312,
        evidence_quote: "Bu hafta üçüncü kez arıyorum, sözleşme yenilemeden önce yönetici ile görüşmek istiyorum.",
        evidence_sec: 186,
        call_started_at: minsAgo(32),
        created_at: minsAgo(31),
        tier1_signals: ["Yönetici Talebi", "Tekrarlayan Arayan (3x)"],
      },
      {
        id: 903,
        call_id: "call-qa-903",
        status: "pending",
        severity: "high",
        final_risk_score: 76,
        qa_score: 71,
        churn_risk: 52,
        compliance_breach: true,
        root_cause_tag: "Açılış KVKK Anonsu Eksik",
        caller_number: "0542 789 33 10",
        agent_name: "Ahmet Yılmaz",
        agent_ext: "1001",
        queue_name: "Fatura Hattı",
        call_duration: 165,
        evidence_quote: "Görüşme kayıt uyarısı ve doğrulama sorusu sorulmadan kart son 4 hanesi teyit edildi.",
        evidence_sec: 28,
        call_started_at: minsAgo(55),
        created_at: minsAgo(54),
        tier1_signals: ["KVKK Kural İhlali"],
      },
      {
        id: 904,
        call_id: "call-qa-904",
        status: "in_review",
        severity: "high",
        final_risk_score: 71,
        qa_score: 74,
        churn_risk: 45,
        compliance_breach: false,
        root_cause_tag: "Uzun Sessizlik & Bekletme (>45sn)",
        caller_number: "0535 610 44 22",
        agent_name: "Murat Öztürk",
        agent_ext: "1005",
        queue_name: "Teknik Destek",
        call_duration: 418,
        evidence_quote: "Alo, orada mısınız? Yaklaşık bir dakikadır kimse yanıt vermiyor.",
        evidence_sec: 205,
        call_started_at: minsAgo(78),
        created_at: minsAgo(77),
        tier1_signals: ["Sessizlik %31", "Müşteri Memnuniyetsizliği"],
      },
    ],
  };

  const qaCaseDetail901 = {
    case: {
      ...qaTriageInbox.items[0],
      compliance_reason: "Kimlik doğrulaması (TCKN son 4 hane / kayıtlı e-posta) tamamlanmadan müşteri adresi ve fatura tutarı paylaşıldı.",
      evidence_offset_sec: 142,
      risk_flags: [
        { label: "KVKK Kimlik Doğrulama Eksik", weight: 40 },
        { label: "İptal / Churn Tehdidi", weight: 32 },
        { label: "Müşteri Öfke & Ses Yükselmesi", weight: 20 },
      ],
      ai_summary: "Müşteri fatura adresi değişikliği için aramış; temsilci standart KVKK 2 faktörlü kimlik doğrulamasını tamamlamadan hesap bilgisini paylaşmıştır. Müşteri bu durum üzerine güvenlik endişesi ve abonelik iptal talebi dile getirmiştir.",
      ai_coaching: "1) Hesap veya adres detayı paylaşmadan önce mutlaka TCKN son 4 hane + kayıtlı e-posta doğrulaması yapın.\n2) Müşteri tepki gösterdiğinde savunmaya geçmeden özür dileyip güvenlik ekibine aktarım önerin.",
      risk_breakdown: {
        compliance_score: 95,
        sentiment_score: 88,
        churn_score: 86,
        silence_score: 22,
      },
      evidence_start_sec: 142,
      recommended_action: "Acil geri arama planla + Temsilciye KVKK koçluk notu gönder",
    },
    recording_url: "",
    transcripts: [
      { id: 1, speaker: "agent", text: "Nornia Teknik Destek, ben Burak. Size nasıl yardımcı olabilirim?", timestamp_sec: 4 },
      { id: 2, speaker: "customer", text: "Merhaba, kurumsal hattımızın fatura adresini güncellemek istiyordum.", timestamp_sec: 12 },
      { id: 3, speaker: "agent", text: "Tabii Mert Bey, sistemde kayıtlı mevcut adresiniz Levent Plaza olarak görünüyor, son faturanız da 14.800 TL.", timestamp_sec: 128 },
      { id: 4, speaker: "customer", text: "Kimlik teyidi yapmadan yeni adresimi ve fatura tutarımı paylaştınız, aboneliğimi iptal etmek istiyorum!", timestamp_sec: 142, flagged: true },
      { id: 5, speaker: "agent", text: "Çok haklısınız Mert Bey, hemen süpervizörümüzün size geri dönüş sağlaması için öncelikli kayıt açıyorum.", timestamp_sec: 164 },
    ],
  };

  const callFlowWorkflows = [
    {
      id: "wf-main-ivr",
      name: "Kurumsal Ana IVR & AI Karşılama Akışı",
      status: "active",
      trunk_id: 1,
      nodes: [
        { id: "n1", type: "start", title: "Akış Başlangıcı", x: 50, y: 175, value: "908503607390" },
        { id: "n2", type: "timerule", title: "Mesai & Tatil Kontrolü", x: 315, y: 155, value: "08:30 - 18:30" },
        { id: "n3", type: "menu", title: "IVR Tuşlama Menüsü", x: 615, y: 60, value: "Kurumsal Karşılama Anonsu", options: ["1", "2", "0"] },
        { id: "n4", type: "ai_agent", title: "7/24 AI Sesli Asistan", x: 615, y: 310, value: "Kurumsal Satış & Randevu Asistanı", agent_id: "ai-satis", options: ["Takip"] },
        { id: "n5", type: "transfer", title: "Satış Kuyruğu", x: 935, y: 40, value: "2000", target_type: "queue" },
        { id: "n6", type: "transfer", title: "Teknik Destek", x: 935, y: 175, value: "2001", target_type: "queue" },
        { id: "n7", type: "whatsapp_notify", title: "WhatsApp Otomatik Bilgi", x: 935, y: 320, value: "Cevapsızda 0850 WhatsApp Dönüşü" },
      ],
      connections: [
        { id: "c1", fromNode: "n1", fromPort: "out", toNode: "n2", toPort: "in" },
        { id: "c2", fromNode: "n2", fromPort: "active", toNode: "n3", toPort: "in" },
        { id: "c3", fromNode: "n2", fromPort: "inactive", toNode: "n4", toPort: "in" },
        { id: "c4", fromNode: "n2", fromPort: "holiday", toNode: "n4", toPort: "in" },
        { id: "c5", fromNode: "n3", fromPort: "1", toNode: "n5", toPort: "in" },
        { id: "c6", fromNode: "n3", fromPort: "2", toNode: "n6", toPort: "in" },
        { id: "c7", fromNode: "n3", fromPort: "0", toNode: "n4", toPort: "in" },
        { id: "c8", fromNode: "n4", fromPort: "Takip", toNode: "n7", toPort: "in" },
      ],
    },
    {
      id: "wf-vip",
      name: "VIP Müşteri Doğrudan Yönlendirme",
      status: "active",
      trunk_id: 1,
      nodes: [
        { id: "v1", type: "start", title: "VIP Hat", x: 60, y: 120, value: "902129990001" },
        { id: "v2", type: "transfer", title: "VIP Kuyruğu", x: 340, y: 120, value: "2002" },
      ],
      connections: [{ id: "vc1", fromNode: "v1", fromPort: "out", toNode: "v2", toPort: "in" }],
    },
  ];

  const autoprovisionData = {
    devices: [
      { mac: "80:5E:C0:23:71:7A", brand: "Yealink", model: "T46U", extension: "1000", assigned_user: "admin", assigned_extension: "1000", assigned_user_name: "Selin Demir", ip: "10.20.4.112", network_mode: "lan", online: true, status: "online", last_provisioned: minsAgo(18), sip_username: "1000_d1", label: "Masa Telefonu 1" },
      { mac: "00:A3:8E:4B:19:C2", brand: "Cisco", model: "CP-8845", extension: "1001", assigned_user: "u1001", assigned_extension: "1001", assigned_user_name: "Ahmet Yılmaz", ip: "185.122.44.90", network_mode: "wan", online: true, status: "online", last_provisioned: minsAgo(42), sip_username: "1001_d1", label: "Uzak Şube Telefonu" },
      { mac: "0C:38:3E:51:88:1F", brand: "Fanvil", model: "X6U Pro", extension: "1002", assigned_user: "u1002", assigned_extension: "1002", assigned_user_name: "Zeynep Kaya", ip: "10.20.4.118", network_mode: "lan", online: true, status: "online", last_provisioned: minsAgo(65), sip_username: "1002_d1", label: "Yönetici Masa Telefonu" },
      { mac: "C0:74:AD:92:10:4E", brand: "Grandstream", model: "GRP2615", extension: "1003", assigned_user: "u1003", assigned_extension: "1003", assigned_user_name: "Burak Şahin", ip: "185.122.44.91", network_mode: "wan", online: true, status: "online", last_provisioned: minsAgo(110), sip_username: "1003_d1", label: "Çağrı Merkezi İstasyonu" },
    ],
    model_catalog: [
      { brand: "Yealink", models: ["T42S", "T46U", "T54W"] },
      { brand: "Cisco", models: ["CP-8845", "CP-7841", "CP-6945"] },
      { brand: "Fanvil", models: ["X6U Pro", "X4U"] },
      { brand: "Grandstream", models: ["GRP2615", "GXP2170"] },
    ],
    recent_logs: [],
  };

  const autoprovisionNetwork = {
    token: "nornia_prov_k9X2mQ7v",
    lan_prov_url: "http://10.20.4.10:8000/api/prov/nornia_prov_k9X2mQ7v/lan/",
    wan_prov_url: "https://sirketiniz.nornia.com.tr/api/prov/nornia_prov_k9X2mQ7v/wan/",
    network: {
      local_ip: "10.20.4.10",
      detected_local_ip: "10.20.4.10",
      configured_local_ip: "10.20.4.10",
      local_port: 8000,
      wan_sip_host: "sirketiniz.nornia.com.tr",
      sip_edge_active: true,
      public_host: "sirketiniz.nornia.com.tr",
    },
  };

  const rasStatus = {
    hardware_id: "HW-94F2-C81A",
    hostname: "nornia-pbx-prod",
    config: {
      enabled: true,
      hub_url: "https://connect.nornia.com.tr",
      subdomain: "sirketiniz",
      subdomain_locked: true,
      locked_subdomain: "sirketiniz",
      secret_token: "",
      remote_ssh_enabled: true,
      emergency_ssh_override: false,
      turn_enabled: true,
      turn_server: "turn:turn.nornia.com.tr:3478",
      turn_username: "nornia",
      turn_password: "",
    },
    runtime: {
      status: "connected",
      connected: true,
      latency_ms: 18.4,
      last_connected_at: nowIso,
      last_error: "",
      public_ras_url: "https://sirketiniz.nornia.com.tr",
      mobile_ras_url: "https://sirketiniz.nornia.com.tr",
      wss_sip_url: "wss://sirketiniz.nornia.com.tr/ras-wss",
      sip_edge_host: "sirketiniz.nornia.com.tr",
      wireguard_active: true,
      wireguard_ip: "10.200.0.2",
      active_streams: 14,
      bytes_tx: 48291020,
      bytes_rx: 91827410,
    },
  };

  const agentStats = {
    inbound: 47,
    outbound: 18,
    missed: 1,
    inbound_count: 47,
    outbound_count: 18,
    missed_count: 1,
    total_calls: 66,
    answered_count: 65,
    total_talk_seconds: 11240,
    avg_talk_seconds: 173,
    break_seconds: 1500,
    total_break_seconds: 1500,
    total_break_minutes: 25,
    breaks: {
      "Yemek Molası": 1200,
      "Kısa İhtiyaç Molası": 300,
    },
    breaks_by_type: {
      "Yemek Molası": 1200,
      "Kısa İhtiyaç Molası": 300,
    },
    break_breakdown: [
      { reason: "Yemek Molası", name: "Yemek Molası", total_seconds: 1200, seconds: 1200, count: 1 },
      { reason: "Kısa İhtiyaç Molası", name: "Kısa İhtiyaç Molası", total_seconds: 300, seconds: 300, count: 1 },
    ],
    break_logs: [
      { id: 1, break_name: "Yemek Molası", reason: "Yemek Molası", start_time: "12:15", end_time: "12:35", started_at: minsAgo(190), ended_at: minsAgo(170), duration_seconds: 1200, is_active: false },
      { id: 2, break_name: "Kısa İhtiyaç Molası", reason: "Kısa İhtiyaç Molası", start_time: "15:10", end_time: "15:15", started_at: minsAgo(68), ended_at: minsAgo(63), duration_seconds: 300, is_active: false },
    ],
  };

  const recentCalls = [
    { id: "rc-1", caller_number: "05325551234", caller_name: "Mert Arslan", destination: "1000", direction: "inbound", status: "answered", duration: 242, started_at: minsAgo(8), created_at: minsAgo(8) },
    { id: "rc-2", caller_number: "05334128890", caller_name: "Deniz Çelik", destination: "1000", direction: "outbound", status: "answered", duration: 185, started_at: minsAgo(24), created_at: minsAgo(24) },
    { id: "rc-3", caller_number: "1001", caller_name: "Ahmet Yılmaz", destination: "1000", direction: "inbound", status: "answered", duration: 94, started_at: minsAgo(41), created_at: minsAgo(41) },
    { id: "rc-4", caller_number: "05427893310", caller_name: "Kaan Yıldırım", destination: "1000", direction: "inbound", status: "missed", duration: 0, started_at: minsAgo(63), created_at: minsAgo(63) },
    { id: "rc-5", caller_number: "05356104422", caller_name: "Ayşe Aksoy", destination: "1000", direction: "outbound", status: "answered", duration: 318, started_at: minsAgo(95), created_at: minsAgo(95) },
    { id: "rc-6", caller_number: "1002", caller_name: "Zeynep Kaya", destination: "1000", direction: "inbound", status: "answered", duration: 64, started_at: minsAgo(120), created_at: minsAgo(120) },
  ];

  return {
    users,
    contacts,
    aiAgents,
    omnichannelChats,
    omnichannelMessages,
    queueSlaData,
    qaTriageRadar,
    qaTriageInbox,
    qaCaseDetail901,
    callFlowWorkflows,
    autoprovisionData,
    autoprovisionNetwork,
    rasStatus,
    agentStats,
    recentCalls,
  };
}

function startMockProxy() {
  const db = buildMockData();

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url || "/";
      if (!url.startsWith("/api/")) {
        const proxyReq = http.request(
          {
            hostname: "127.0.0.1",
            port: NEXT_PORT,
            path: url,
            method: req.method,
            headers: { ...req.headers, host: `127.0.0.1:${NEXT_PORT}` },
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
            proxyRes.pipe(res);
          }
        );
        proxyReq.on("error", (err) => {
          res.writeHead(502);
          res.end(String(err));
        });
        req.pipe(proxyReq);
        return;
      }

      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Access-Control-Allow-Origin", "*");
        const send = (obj, code = 200) => {
          res.writeHead(code);
          res.end(JSON.stringify(obj));
        };

        if (url.startsWith("/api/setup/status")) return send({ setup_completed: true });
        if (url.startsWith("/api/settings/version")) return send({ version: "v3.15.56", commit_hash: "552a70eb", release_date: "8 Aralık 2026" });
        if (url.startsWith("/api/system/update/check")) return send({ update_available: false, current_version: "v3.15.56" });
        if (url.startsWith("/api/settings/license/status")) {
          return send({
            status: "active",
            valid: true,
            plan: "enterprise",
            tenant_name: "Nornia Teknoloji A.Ş.",
            features: ["*"],
            modules: { ai_voice: true, omnichannel: true, call_center: true, qa_triage: true, live_translate: true, ras: true },
          });
        }
        if (url.startsWith("/api/settings/theme")) return send({ theme_color: THEME_COLOR, ui_template: UI_TEMPLATE, mode: "light" });
        if (url.startsWith("/api/settings/roles")) return send([{ id: "admin", name: "Sistem Yöneticisi", permissions: ["*"] }]);
        if (url.startsWith("/api/tenants")) return send([{ id: "tenant-default", name: "Nornia Teknoloji A.Ş.", status: "active" }]);

        // AI Agents
        if (url.startsWith("/api/settings/ai-agents")) return send(db.aiAgents);

        // QA Triage Center
        if (url.startsWith("/api/qa-triage/radar")) return send(db.qaTriageRadar);
        if (url.startsWith("/api/qa-triage/inbox")) return send(db.qaTriageInbox);
        if (url.startsWith("/api/qa-triage/cases/")) return send(db.qaCaseDetail901);
        if (url.startsWith("/api/qa-triage/config")) return send({ enabled: true, risk_threshold: 65, sample_rate_pct: 5, kvkk_guard: true });
        if (url.startsWith("/api/supervisor/screen/captures")) return send({ items: [] });

        // Omnichannel
        if (url.match(/^\/api\/omnichannel\/chats\/[^/]+\/messages/)) return send(db.omnichannelMessages["chat-wa-1"]);
        if (url.startsWith("/api/omnichannel/chats")) return send(db.omnichannelChats);
        if (url.startsWith("/api/canned-responses")) return send([{ id: 1, title: "Demo Daveti", content: "Demo talebiniz oluşturuldu." }]);
        if (url.startsWith("/api/settings/channels")) {
          return send({
            whatsapp_enabled: true,
            instagram_enabled: true,
            telegram_enabled: true,
            email_enabled: true,
            whatsapp_accounts: [{ id: "wa1", name: "Satış Hattı", phone: "0850 360 73 90" }],
          });
        }

        // Queue SLA Report
        if (url.startsWith("/api/reports/enterprise/queue-sla")) return send(db.queueSlaData);

        // Call Flow
        if (url.startsWith("/api/settings/call-flow/workflows")) return send(db.callFlowWorkflows);
        if (url.startsWith("/api/settings/trunks")) return send([{ id: 1, name: "Kurumsal SIP Trunk (0850)", host: "sip.operator.com.tr", status: "registered" }]);
        if (url.startsWith("/api/settings/queues")) {
          return send([
            { id: "q1", extension: "2000", name: "Kurumsal Satış Kuyruğu", members: ["1000", "1001"] },
            { id: "q2", extension: "2001", name: "Teknik Destek", members: ["1002", "1003"] },
            { id: "q3", extension: "2002", name: "VIP Müşteri Hattı", members: ["1000", "1004"] },
          ]);
        }
        if (url.startsWith("/api/settings/inbound_rules")) return send([{ id: 1, did: "908503607390", target_type: "workflow", target_value: "wf-main-ivr" }]);
        if (url.startsWith("/api/settings/ring-groups")) return send([]);
        if (url.startsWith("/api/settings/announcements")) return send([{ id: 1, name: "Kurumsal Karşılama Anonsu" }]);
        if (url.startsWith("/api/settings/work-hours")) return send({ timezone: "Europe/Istanbul", schedule: {} });

        // Autoprovision
        if (url.startsWith("/api/settings/autoprovision/network")) return send(db.autoprovisionNetwork);
        if (url.startsWith("/api/settings/autoprovision_templates")) return send([{ id: 1, name: "Yealink Kurumsal Şablon", brand: "Yealink" }]);
        if (url.startsWith("/api/settings/autoprovision")) return send(db.autoprovisionData);

        // Nornia Connect (RAS)
        if (url.startsWith("/api/settings/ras/status")) return send(db.rasStatus);

        // Call Center & WebPhone
        if (url.startsWith("/api/agent/stats")) return send(db.agentStats);
        if (url.startsWith("/api/calls/active")) return send([]);
        if (url.startsWith("/api/calls/my-active-flip-status")) return send({ active: false });
        if (url.startsWith("/api/calls")) return send(db.recentCalls);
        if (url.startsWith("/api/contacts")) return send(db.contacts);
        if (url.startsWith("/api/agent/directory") || url.startsWith("/api/directory")) {
          return send(
            db.users.map((u) => ({
              ...u,
              type: "user",
              is_registered: u.is_online,
              call_state: u.agent_status === "on_call" ? "busy" : u.is_online ? "online" : "offline",
            }))
          );
        }
        if (url.startsWith("/api/settings/users")) return send(db.users);
        if (url.startsWith("/api/settings/breaks")) {
          return send([
            { id: 1, name: "Yemek Molası", duration_minutes: 45 },
            { id: 2, name: "Kısa İhtiyaç Molası", duration_minutes: 10 },
            { id: 3, name: "Eğitim / Koçluk", duration_minutes: 30 },
          ]);
        }
        if (url.startsWith("/api/voicemails")) return send([]);
        if (url.startsWith("/api/settings/dispositions") || url.startsWith("/api/dispositions")) {
          return send(["Satış Yapıldı", "Bilgi Verildi", "Tekrar Aranacak", "Teknik Destek", "İptal / Şikayet"]);
        }
        if (url.startsWith("/api/webrtc/config")) return send({ enabled: false });
        if (url.startsWith("/api/supervisor/broadcast/active")) return send({ items: [] });

        // General settings fallback
        if (url === "/api/settings" || url.startsWith("/api/settings?")) {
          return send({
            theme_color: THEME_COLOR,
            ui_template: UI_TEMPLATE,
            company_name: "Nornia Teknoloji A.Ş.",
            dispositions: ["Satış Yapıldı", "Bilgi Verildi", "Tekrar Aranacak", "Teknik Destek", "İptal / Şikayet"],
          });
        }

        return send({ status: "ok", items: [] });
      });
    });
    server.listen(PROXY_PORT, "127.0.0.1", () => resolve(server));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(e));
      this.ws.addEventListener("message", (evt) => {
        const msg = JSON.parse(String(evt.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        }
      });
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r?.result?.value;
  }
  async screenshotJpeg(destPath, clip = null) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const params = { format: "jpeg", quality: 90, fromSurface: true };
    if (clip) params.clip = clip;
    const { data } = await this.send("Page.captureScreenshot", params);
    const buf = Buffer.from(data, "base64");
    fs.writeFileSync(destPath, buf);
    return Math.round(buf.length / 1024);
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function applyThemeAndClean(cdp) {
  await cdp.eval(`(() => {
    const html = document.documentElement;
    html.classList.remove("dark");
    html.setAttribute("data-ui-template", ${JSON.stringify(UI_TEMPLATE)});
    html.style.setProperty("--color-primary", ${JSON.stringify(THEME_COLOR)});
    if (!document.getElementById('nornia-shot-lock')) {
      const st = document.createElement('style');
      st.id = 'nornia-shot-lock';
      st.textContent = ':root, html { --color-primary: ${THEME_COLOR} !important; } *, *::before, *::after { transition-duration: 0s !important; }';
      document.head.appendChild(st);
    }
    const closeDiag = Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Anladım / Kapat');
    if (closeDiag) closeDiag.click();
    Array.from(document.querySelectorAll('button, div')).forEach((el) => {
      const cls = typeof el.className === 'string' ? el.className : '';
      const txt = (el.innerText || '');
      if (cls.includes('fixed') && (txt.includes('Web Telefon (') || txt.includes('Web Telefon Uyarısı') || txt.includes('Bağlı Değil'))) {
        el.style.display = 'none';
      }
    });
    Array.from(document.querySelectorAll('input[type="password"]')).forEach((el) => { el.value = ""; });
  })()`);
}

async function clickSidebarPath(cdp, labels) {
  for (const label of labels) {
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside');
      if (!aside) return;
      const target = ${JSON.stringify(label)}.toLocaleLowerCase('tr-TR');
      const btns = Array.from(aside.querySelectorAll('button'));
      let btn = btns.find((b) => {
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        const t = (b.innerText || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
        return t === target || t.startsWith(target + ' ');
      });
      if (!btn) {
        btn = btns.find((b) => {
          const r = b.getBoundingClientRect();
          if (!r.width || !r.height) return false;
          const t = (b.innerText || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
          return t.includes(target);
        });
      }
      if (btn) { btn.scrollIntoView({ block: 'center' }); btn.click(); }
    })()`);
    await sleep(450);
  }
}

async function waitForText(cdp, needle, maxTries = 30) {
  for (let i = 0; i < maxTries; i++) {
    const ok = await cdp.eval(`((document.body?.innerText) || '').includes(${JSON.stringify(needle)})`);
    if (ok) return true;
    await sleep(250);
  }
  return false;
}

async function injectWebphoneState(cdp, { wpPatch, acwPatch, audioPatch }) {
  return await cdp.eval(`(() => {
    function findWebphoneFiber() {
      const all = document.querySelectorAll('main *, #__next *');
      for (const el of all) {
        const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
        if (!fk) continue;
        let f = el[fk];
        let depth = 0;
        while (f && depth < 65) {
          let h = f.memoizedState;
          let hasWp = false, hasAcw = false;
          while (h) {
            const s = h.memoizedState;
            if (s && typeof s === 'object' && 'callStatus' in s && 'registered' in s && 'isWebphoneScreenActive' in s) hasWp = true;
            if (s && typeof s === 'object' && 'active' in s && 'remaining' in s && 'queueName' in s && 'duration' in s) hasAcw = true;
            h = h.next;
          }
          if (hasWp && hasAcw) return f;
          f = f.return;
          depth++;
        }
      }
      return null;
    }

    const fiber = findWebphoneFiber();
    if (!fiber) return 'ERR:WebphoneFiberNotFound';
    const hooks = [];
    let h = fiber.memoizedState;
    while (h) { hooks.push(h); h = h.next; }

    const wpHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'callStatus' in x.memoizedState && 'registered' in x.memoizedState);
    const acwHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'active' in x.memoizedState && 'remaining' in x.memoizedState && 'queueName' in x.memoizedState);
    const audioHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'micLevel' in x.memoizedState && 'speakerLevel' in x.memoizedState);

    const wpPatch = ${JSON.stringify(wpPatch || null)};
    const acwPatch = ${JSON.stringify(acwPatch || null)};
    const audioPatch = ${JSON.stringify(audioPatch || null)};

    if (wpPatch && wpHook?.queue) {
      if (!window.__origWpDispatch) { window.__origWpDispatch = wpHook.queue.dispatch; wpHook.queue.dispatch = () => {}; }
      window.__origWpDispatch(prev => ({ ...prev, ...wpPatch }));
    }
    if (acwPatch && acwHook?.queue) {
      if (!window.__origAcwDispatch) { window.__origAcwDispatch = acwHook.queue.dispatch; acwHook.queue.dispatch = () => {}; }
      window.__origAcwDispatch(prev => ({ ...prev, ...acwPatch }));
    }
    if (audioPatch && audioHook?.queue) {
      if (!window.__origAudioDispatch) { window.__origAudioDispatch = audioHook.queue.dispatch; audioHook.queue.dispatch = () => {}; }
      window.__origAudioDispatch(prev => ({ ...prev, ...audioPatch }));
    }
    return 'OK';
  })()`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const chromeBin = findChromeBinary();
  if (!chromeBin) throw new Error("Google Chrome bulunamadı.");

  console.log("[1/4] Yerel Nornia production sunucusu + mock proxy başlatılıyor...");
  const nextProc = startNextServer();
  const proxyServer = await startMockProxy();
  let chromeProc = null;
  let cdp = null;
  const userDataDir = `/tmp/nornia_web_local_cdp_${Date.now()}`;
  const BASE = `http://127.0.0.1:${PROXY_PORT}`;

  try {
    await waitForHttp(`http://127.0.0.1:${NEXT_PORT}/`);
    await waitForHttp(`${BASE}/api/settings/version`);

    chromeProc = spawn(
      chromeBin,
      [
        "--headless=new",
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        "--window-size=1440,900",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        "about:blank",
      ],
      { stdio: ["ignore", "ignore", "ignore"] }
    );

    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json`);
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    try {
      await cdp.send("Browser.grantPermissions", { origin: BASE, permissions: ["audioCapture", "notifications"] });
    } catch (_) {}

    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1.5,
      mobile: false,
    });

    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        localStorage.setItem("is_logged_in", "true");
        localStorage.setItem("current_user_id", "admin");
        localStorage.setItem("nornia_auth_token", "mock-web-portal-jwt");
        localStorage.setItem("active_tenant_id", "tenant-default");
        localStorage.setItem("active_tenant_name", "Nornia Teknoloji A.Ş.");
        localStorage.setItem("aida_theme_mode", "light");
        localStorage.setItem("theme", "light");
        localStorage.setItem("aida_ui_template", ${JSON.stringify(UI_TEMPLATE)});
        localStorage.setItem("aida_theme_color", ${JSON.stringify(THEME_COLOR)});
        localStorage.setItem("theme_color", ${JSON.stringify(THEME_COLOR)});
        localStorage.setItem("aida_cached_user_profile", JSON.stringify({
          id: "admin", username: "selin.demir", full_name: "Selin Demir", role: "admin", extension: "1000", permissions: ["*"]
        }));
        sessionStorage.setItem("is_logged_in", "true");
        sessionStorage.setItem("current_user_id", "admin");
        sessionStorage.setItem("is_nornia_root", "true");
        document.addEventListener("DOMContentLoaded", () => {
          const st = document.createElement("style");
          st.id = "nornia-shot-lock";
          st.textContent = ":root, html { --color-primary: ${THEME_COLOR} !important; } *, *::before, *::after { transition-duration: 0s !important; }";
          document.head.appendChild(st);
          document.documentElement.setAttribute("data-ui-template", ${JSON.stringify(UI_TEMPLATE)});
        });
      `,
    });

    console.log(`[2/4] 8 tam ekran modül yakalanıyor (Tema: ${UI_TEMPLATE} / RGB ${THEME_COLOR})...`);

    // 1. AI Agents
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=yapay-zeka-temsilcileri` });
    await waitForText(cdp, "Kurumsal Satış & Randevu Asistanı");
    await applyThemeAndClean(cdp);
    await sleep(900);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] 08-ai-agents.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "08-ai-agents.jpg"))} KB)`);

    // 2. AI Kalite Triyaj & Anomali Merkezi
    await clickSidebarPath(cdp, ["YAPAY ZEKA (AI)", "AI Kalite Triyaj"]);
    await waitForText(cdp, "KVKK Doğrulama Eksikliği");
    await sleep(900);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] qa-triage.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "qa-triage.jpg"))} KB)`);

    // 3. Omnichannel (with first WhatsApp thread selected & rich chat visible)
    await clickSidebarPath(cdp, ["İLETİŞİM", "Ortak Gelen Kutusu"]);
    await waitForText(cdp, "Mert Arslan");
    await sleep(600);
    await cdp.eval(`(() => {
      const items = Array.from(document.querySelectorAll('main div.cursor-pointer, main button'));
      const first = items.find((el) => (el.innerText || '').includes('Mert Arslan'));
      if (first) first.click();
    })()`);
    await waitForText(cdp, "PostgreSQL Randevu Aracı");
    await sleep(700);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] 05-omnichannel.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "05-omnichannel.jpg"))} KB)`);

    // 4. Queue SLA Report (direct URL so sidebar logo stays crisp at top!)
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=kuyruk-sla-ve-hiz-dilimleri` });
    await waitForText(cdp, "Kurumsal Satış Kuyruğu");
    await sleep(1000);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] 35-reports-queue-sla.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "35-reports-queue-sla.jpg"))} KB)`);

    // 5. Visual Call Flow Editor (open the visual IVR canvas!)
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=arama-akislari` });
    await waitForText(cdp, "Kurumsal Ana IVR");
    await sleep(700);
    await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('main button'));
      const editBtn = btns.find((b) => {
        const r = b.getBoundingClientRect();
        const t = (b.getAttribute('title') || '').toLowerCase();
        return r.width > 0 && r.top > 180 && (t.includes('düzenle') || b.querySelector('svg.lucide-pencil, svg.lucide-edit, svg.lucide-edit-2'));
      });
      if (editBtn) editBtn.click();
    })()`);
    await waitForText(cdp, "Mesai & Tatil Kontrolü");
    await sleep(1000);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] 26-call-flow.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "26-call-flow.jpg"))} KB)`);

    // 6. Auto Provisioning (direct URL since CallFlow canvas hid sidebar!)
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=otomatik-kurulum` });
    await waitForText(cdp, "80:5E:C0:23:71:7A");
    await sleep(900);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] 14-autoprovision.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "14-autoprovision.jpg"))} KB)`);

    // 7. Nornia Connect Tunnel
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=ayarlar&subtab=nornia-connect` });
    await waitForText(cdp, "TÜNEL AKTİF");
    await sleep(900);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] nornia-connect-tunnel.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "nornia-connect-tunnel.jpg"))} KB)`);

    // 8. Call Center Panel (Performance Dashboard)
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=cagri-merkezi` });
    await waitForText(cdp, "Performans Panosu");
    await sleep(900);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] 04-call-center.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "04-call-center.jpg"))} KB)`);

    // [3/4] Runa Desktop & Runa Mobile (Web Telefon Idle)
    console.log("\n[3/4] Runa Masaüstü ve Runa Mobil gerçek ekranları yakalanıyor...");
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').trim().includes('Web Telefon'));
      if (b) b.click();
    })()`);
    await waitForText(cdp, "SON GÖRÜŞMELER");
    await sleep(900);

    // Collapse outer sidebar
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside');
      if (!aside) return;
      const btns = Array.from(aside.querySelectorAll('button'));
      const toggleBtn = btns.find((b) => {
        const t = (b.getAttribute('title') || '').toLowerCase();
        return t.includes('daralt') || t.includes('gizle') || b.querySelector('svg.lucide-panel-left-close');
      }) || btns[0];
      if (toggleBtn) toggleBtn.click();
    })()`);
    await sleep(700);

    // Ensure Web Telefon Ready state (green dot + "WEB TELEFON HAZIR (1000)")
    await injectWebphoneState(cdp, {
      wpPatch: { registered: true, isWebphoneScreenActive: true, callStatus: "Idle" },
      acwPatch: { active: false, remaining: 0 },
    });
    await sleep(600);
    await applyThemeAndClean(cdp);

    const boxes = await cdp.eval(`(() => {
      const main = document.querySelector('main');
      const mr = main ? main.getBoundingClientRect() : { x: 92, y: 0, width: 1348, height: 900 };
      const topbar = document.querySelector('.aida-app-topbar, header');
      const tr = topbar ? topbar.getBoundingClientRect() : { bottom: 76 };
      const innerY = Math.max(0, Math.round(tr.bottom + 4));

      let dialRect = null;
      const inputs = Array.from(document.querySelectorAll('main input'));
      const dialInput = inputs.find((i) => (i.placeholder || '').includes('Numara veya Dahili'));
      if (dialInput) {
        let card = dialInput.parentElement;
        for (let k = 0; k < 6 && card; k++) {
          const r = card.getBoundingClientRect();
          if (r.height > 480 && r.width > 220 && r.width < 460) {
            dialRect = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
            break;
          }
          card = card.parentElement;
        }
      }
      return {
        innerWorkspace: { x: Math.max(0, Math.round(mr.x)), y: innerY, width: Math.round(mr.width), height: Math.max(400, 900 - innerY) },
        dialpad: dialRect,
      };
    })()`);

    console.log(`  [SHOT] runa-desktop-real.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "runa-desktop-real.jpg"), { ...boxes.innerWorkspace, scale: 1.5 })} KB)`);
    if (boxes.dialpad) {
      console.log(`  [SHOT] runa-mobile-real.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "runa-mobile-real.jpg"), { ...boxes.dialpad, scale: 1.5 })} KB)`);
    }

    // [4/4] Active Call Panel + Live Translate
    console.log("\n[4/4] Aktif Görüşme ve AI Canlı Çeviri ekranları yakalanıyor...");
    await cdp.eval(`(() => {
      const maxId = setTimeout(() => {}, 0);
      for (let i = 1; i <= maxId; i++) { clearInterval(i); clearTimeout(i); }
      window.setInterval = () => 0;
    })()`);

    await injectWebphoneState(cdp, {
      wpPatch: {
        registered: true,
        isWebphoneScreenActive: true,
        callStatus: "InCall",
        remoteNumber: "05325551234",
        remoteDisplayName: "Mert Arslan",
        queueName: "Kurumsal Satış Kuyruğu",
        callDuration: 134,
        isMuted: false,
        isOnHold: false,
        noiseSuppressionMode: "ai",
        activeLineId: "line-1",
        lines: [
          {
            id: "line-1",
            lineNumber: 1,
            callStatus: "InCall",
            remoteNumber: "05325551234",
            remoteDisplayName: "Mert Arslan",
            queueName: "Kurumsal Satış Kuyruğu",
            callDuration: 134,
            isMuted: false,
            isOnHold: false,
          },
        ],
      },
      acwPatch: { active: false, remaining: 0 },
      audioPatch: { micLevel: 48, speakerLevel: 74 },
    });
    await sleep(600);

    // Select "Bilgi Verildi" + fill call note
    await cdp.eval(`(() => {
      const dispBtn = Array.from(document.querySelectorAll('main button')).find((b) => (b.innerText || '').trim() === 'Bilgi Verildi');
      if (dispBtn) dispBtn.click();
      const ta = document.querySelector('main textarea');
      if (ta) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(ta, "Müşteri 50 dahili On-Premise Nornia AI Santral, Nornia Connect tüneli ve AI Kalite Triyaj paketi hakkında bilgi aldı. Demo toplantısı yarın 14:30 için planlandı.");
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`);
    await sleep(500);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] active-call-panel.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "active-call-panel.jpg"), { ...boxes.innerWorkspace, scale: 1.5 })} KB)`);

    // Open Live Translate panel & inject rich EN<->TR live bilingual dialogue
    await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('main button'));
      const btn = btns.find((b) => (b.getAttribute('title') || '').includes('Canlı Konuşma') || (b.innerText || '').trim() === 'Çeviri');
      if (btn) btn.click();
    })()`);
    await sleep(800);
    await applyThemeAndClean(cdp);

    const transInj = await cdp.eval(`(() => {
      // Enable "Oto. Sesli Çeviri" pill for a live active state
      const autoBtn = Array.from(document.querySelectorAll('main button')).find((b) => (b.innerText || '').includes('Oto. Sesli Çeviri'));
      if (autoBtn && (autoBtn.innerText || '').includes('Kapalı')) autoBtn.click();

      const all = Array.from(document.querySelectorAll('main *'));
      const marker = all.find((el) => (el.textContent || '').trim() === 'Görüşme sırasındaki konuşmalar burada sohbet akışı olarak görünür.');
      if (!marker) return 'NO_EMPTY_PLACEHOLDER_DOM';
      const fk = Object.keys(marker).find((k) => k.startsWith('__reactFiber$'));
      if (!fk) return 'NO_FIBER_KEY';
      let f = marker[fk];
      for (let d = 0; d < 25 && f; d++) {
        if (f.memoizedState) {
          const hooks = [];
          let h = f.memoizedState;
          while (h) { hooks.push(h); h = h.next; }
          const hasAgentTr = hooks.some((x) => x.memoizedState === 'tr');
          const itemsHook = hooks.find((x) => Array.isArray(x.memoizedState) && x.queue?.dispatch);
          if (hasAgentTr && itemsHook) {
            itemsHook.queue.dispatch([
              {
                id: 'tr-1',
                direction: 'customer_to_agent',
                originalText: 'Hello, we would like to deploy Nornia AI PBX across our 3 European branch offices.',
                translatedText: 'Merhaba, Nornia Yapay Zeka Santralini Avrupa’daki 3 şubemizde devreye almak istiyoruz.',
                sourceLang: 'en',
                targetLang: 'tr',
                timestamp: '14:22:08',
              },
              {
                id: 'tr-2',
                direction: 'agent_to_customer',
                originalText: 'Harika! Nornia Connect tüneliyle şubelerinizi port açmadan tek merkezden dakikalar içinde bağlayabiliriz.',
                translatedText: 'Great! With Nornia Connect tunnel, we can connect all your branches centrally in minutes without opening any firewall ports.',
                sourceLang: 'tr',
                targetLang: 'en',
                timestamp: '14:22:19',
              },
              {
                id: 'tr-3',
                direction: 'customer_to_agent',
                originalText: 'Does it also include 0850 WhatsApp Business and real-time AI quality triage for supervisors?',
                translatedText: '0850 WhatsApp Business ve süpervizörler için gerçek zamanlı AI kalite triyajı da dahil mi?',
                sourceLang: 'en',
                targetLang: 'tr',
                timestamp: '14:22:31',
              },
            ]);
            for (const x of hooks) {
              if (x.memoizedState && typeof x.memoizedState === 'object' && 'type' in x.memoizedState && 'text' in x.memoizedState && x.queue?.dispatch) {
                x.queue.dispatch(null);
              }
            }
            return 'OK:INJECTED_3_MSGS hooks=' + hooks.length;
          }
        }
        f = f.return;
      }
      return 'MISS_TRANSLATOR_FIBER';
    })()`);
    console.log("  → Translator inject:", transInj);
    await sleep(600);
    await applyThemeAndClean(cdp);
    console.log(`  [SHOT] live-translate.jpg (${await cdp.screenshotJpeg(path.join(OUT_DIR, "live-translate.jpg"), { ...boxes.innerWorkspace, scale: 1.5 })} KB)`);

    console.log("\n[OK] Tüm 12 kurumsal web portalı görseli üretildi ->", OUT_DIR);
  } finally {
    if (cdp) cdp.close();
    try { chromeProc?.kill("SIGKILL"); } catch {}
    try { nextProc?.kill("SIGKILL"); } catch {}
    try { proxyServer?.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error("[HATA]", err);
  process.exit(1);
});
