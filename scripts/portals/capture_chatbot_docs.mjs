#!/usr/bin/env node
/**
 * Nornia Docs — Omnichannel Chatbot Stüdyosu Ekran Görüntüsü Yakalayıcı
 * =====================================================================
 * Gerçek frontend (`/?tab=omnichannel-chatbot`) ekranlarını yerel mock API proxy
 * ile ayağa kaldırır ve 5 yüksek çözünürlüklü ekran görüntüsünü
 * `portals/docs-portal/public/screenshots/chatbot/` altına kaydeder.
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
const OUT_DIR = path.join(
  REPO_ROOT,
  "portals/docs-portal/public/screenshots/chatbot"
);

const NEXT_PORT = 13121;
const PROXY_PORT = 13122;
const CDP_PORT = 9256;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function buildMockData() {
  const templates = [
    {
      id: "tpl_corporate_support",
      name: "Kurumsal Müşteri Hizmetleri & Randevu Botu",
      category: "Genel & Klinik / Hizmet",
      description:
        "Karşılama, 3 butonlu menü, KVKK onayı, ad/telefon toplama (CRM kaydı), AI Bilgi Bankası yanıtı, canlı temsilci aktarımı ve CSAT anketi.",
      channels: ["whatsapp", "webchat", "instagram", "telegram"],
      nodes: Array.from({ length: 9 }, (_, i) => ({ id: `t1_${i}` })),
      highlights: ["KVKK Onayı", "Otomatik CRM Kaydı", "AI + RAG", "CSAT 1-5"],
    },
    {
      id: "tpl_ecommerce_order",
      name: "E-Ticaret & Sipariş Takip Asistanı",
      category: "E-Ticaret & Perakende",
      description:
        "Sipariş durumu sorgulama (ERP/Webhook), kargo/iade rehberi, ürün AI danışmanı ve müşteri temsilcisi aktarımı.",
      channels: ["whatsapp", "webchat", "instagram"],
      nodes: Array.from({ length: 8 }, (_, i) => ({ id: `t2_${i}` })),
      highlights: ["Sipariş No Doğrulama", "Harici ERP Webhook", "İade Rehberi"],
    },
    {
      id: "tpl_sales_lead",
      name: "Satış & Teklif Toplama Botu (Lead Gen)",
      category: "B2B Satış & Pazarlama",
      description:
        "Web sitesi ve WhatsApp ziyaretçilerinden KVKK onaylı ad, telefon, e-posta ve şirket bilgisi toplayıp otomatik CRM'e kaydeder.",
      channels: ["webchat", "whatsapp", "facebook"],
      nodes: Array.from({ length: 8 }, (_, i) => ({ id: `t3_${i}` })),
      highlights: ["Otomatik Lead Kaydı", "E-posta Doğrulama", "Satış Kuyruğu"],
    },
    {
      id: "tpl_tech_support",
      name: "7/24 Teknik Destek & Arıza Kayıt Botu",
      category: "BT & Teknik Servis",
      description:
        "Mesai saati kontrolü yapar, önce AI Bilgi Bankası ile sorun çözmeyi dener, çözülmezse arıza özeti alıp destek kuyruğuna aktarır.",
      channels: ["whatsapp", "webchat", "telegram", "email"],
      nodes: Array.from({ length: 9 }, (_, i) => ({ id: `t4_${i}` })),
      highlights: ["Mesai Kontrolü", "AI İlk Müdahale", "Arıza Kaydı"],
    },
  ];

  const chatbots = [
    {
      id: "bot_corporate_01",
      name: "Nornia Kurumsal Asistan",
      description: "7/24 WhatsApp, Web Sohbet ve Instagram müşteri karşılama, randevu ve bilgi bankası botu.",
      status: "active",
      channels: ["whatsapp", "webchat", "instagram", "telegram"],
      whatsapp_account_id: "wa_main_0850",
      ai_agent_id: "agent_def",
      use_rag: true,
      persona: "samimi",
      fallback_to_ai: true,
      handoff_keywords: ["temsilci", "canlı destek", "müşteri hizmetleri", "şikayet", "operatör"],
      work_hours_enabled: true,
      work_hours_start: "09:00",
      work_hours_end: "18:30",
      after_hours_message:
        "Şu an mesai saatlerimiz dışındayız (Hafta içi 09:00-18:30). Talebinizi yazın, AI asistanımız hemen yanıtlasın veya ilk iş gününde sizi arayalım.",
      web_widget: {
        brand_name: "Nornia Canlı Asistan",
        subtitle: "Genellikle birkaç saniyede yanıt verir",
        primary_color: "#4f46e5",
        position: "right",
        welcome_bubble: "Merhaba! Size nasıl yardımcı olabiliriz? 👋",
      },
      nodes: [
        {
          id: "n_greet",
          type: "greeting",
          title: "Karşılama Mesajı",
          text: "Merhaba! 👋 Nornia Dijital Asistan'a hoş geldiniz. Size 7/24 anında yardımcı olabilirim.",
          next_node_id: "n_menu",
        },
        {
          id: "n_menu",
          type: "menu",
          title: "Ana İşlem Menüsü",
          prompt: "Lütfen yapmak istediğiniz işlemi seçin:",
          options: [
            { id: "o1", label: "Fiyat & Paket Bilgisi", value: "fiyat", keywords: ["fiyat", "paket", "ücret"], next_node_id: "n_ai" },
            { id: "o2", label: "Demo & Randevu Al", value: "randevu", keywords: ["randevu", "demo", "teklif"], next_node_id: "n_kvkk" },
            { id: "o3", label: "Canlı Temsilciye Bağlan", value: "temsilci", keywords: ["temsilci", "canlı", "destek"], next_node_id: "n_transfer" },
          ],
        },
        {
          id: "n_ai",
          type: "ai_rag",
          title: "AI & Bilgi Bankası (RAG)",
          system_prompt: "Şirket bilgi bankasındaki paket, fiyat ve özellik bilgilerini kullanarak net, kibar ve Türkçe yanıt ver.",
          use_rag: true,
          handoff_keywords: ["temsilci", "canlı destek", "şikayet"],
          next_node_id: "n_csat",
        },
        {
          id: "n_kvkk",
          type: "kvkk",
          title: "KVKK / Açık Rıza Onayı",
          prompt: "Demo talebinizi oluşturabilmemiz için iletişim bilgilerinizin KVKK kapsamında işlenmesine onay veriyor musunuz?",
          approve_label: "Evet, Onaylıyorum",
          decline_label: "Hayır, Vazgeç",
          on_approve_node_id: "n_name",
          on_decline_node_id: "n_end",
        },
        {
          id: "n_name",
          type: "collect_input",
          title: "Ad Soyad Toplama",
          prompt: "Harika! Öncelikle adınızı ve soyadınızı yazar mısınız?",
          field_key: "full_name",
          validation: "text",
          save_to_crm: true,
          next_node_id: "n_phone",
        },
        {
          id: "n_phone",
          type: "collect_input",
          title: "Telefon Numarası (CRM)",
          prompt: "Teşekkürler {{full_name}}. Sizi arayabileceğimiz cep telefonu numaranızı paylaşır mısınız?",
          field_key: "phone",
          validation: "phone",
          save_to_crm: true,
          next_node_id: "n_csat",
        },
        {
          id: "n_transfer",
          type: "transfer",
          title: "Canlı Temsilci Aktarımı",
          target_queue: "Müşteri Hizmetleri",
          transfer_message: "Sizi hemen müsait bir müşteri temsilcimize aktarıyorum, lütfen bekleyin. 🎧",
          include_ai_summary: true,
        },
        {
          id: "n_csat",
          type: "csat",
          title: "Memnuniyet Anketi (CSAT)",
          prompt: "Aldığınız dijital asistan deneyimini 1 ile 5 arasında puanlar mısınız?",
          thank_you_message: "Değerli puanınız için teşekkür ederiz! İyi günler dileriz. 🌟",
        },
        {
          id: "n_end",
          type: "end",
          title: "Sohbet Sonu",
          text: "Görüşmemiz tamamlandı. İstediğiniz zaman tekrar yazabilirsiniz!",
        },
      ],
      stats: {
        sessions: 428,
        bot_resolved: 356,
        handed_off: 72,
        forms_collected: 94,
        avg_csat: 4.8,
      },
      updated_at: "2026-12-07T10:15:00Z",
    },
    {
      id: "bot_sales_02",
      name: "Web Sitesi Satış & Teklif Botu",
      description: "Web ziyaretçilerinden hızlı teklif talebi ve iletişim bilgisi toplayan lead botu.",
      status: "active",
      channels: ["webchat", "whatsapp"],
      whatsapp_account_id: "",
      ai_agent_id: "agent_sales",
      use_rag: true,
      persona: "satis",
      fallback_to_ai: true,
      handoff_keywords: ["temsilci", "satış"],
      work_hours_enabled: false,
      work_hours_start: "09:00",
      work_hours_end: "18:00",
      after_hours_message: "",
      web_widget: {
        brand_name: "Satış & Teklif Asistanı",
        subtitle: "1 dakikada size özel paket önerisi",
        primary_color: "#10b981",
        position: "right",
        welcome_bubble: "Size özel fiyat teklifi ister misiniz?",
      },
      nodes: [
        { id: "s1", type: "greeting", title: "Karşılama", text: "Merhaba! Size özel kurumsal teklif hazırlayabilirim.", next_node_id: "" },
      ],
      stats: {
        sessions: 214,
        bot_resolved: 181,
        handed_off: 33,
        forms_collected: 68,
        avg_csat: 4.7,
      },
      updated_at: "2026-12-06T16:40:00Z",
    },
  ];

  const analytics = {
    total_bots: 2,
    active_bots: 2,
    total_sessions: 642,
    bot_resolved: 537,
    handed_off: 105,
    containment_rate: 83.6,
    forms_collected: 162,
    avg_csat: 4.8,
  };

  return { templates, chatbots, analytics };
}

function startNextServer() {
  const nextBin = path.join(FRONTEND_DIR, "node_modules/.bin/next");
  return spawn(nextBin, ["start", "-p", String(NEXT_PORT), "-H", "127.0.0.1"], {
    cwd: FRONTEND_DIR,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "ignore", "ignore"],
  });
}

function startMockProxy() {
  const mock = buildMockData();
  let simStep = 0;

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
        const bodyRaw = Buffer.concat(chunks).toString("utf8");
        let bodyJson = {};
        try {
          bodyJson = bodyRaw ? JSON.parse(bodyRaw) : {};
        } catch {}

        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Access-Control-Allow-Origin", "*");

        if (url.startsWith("/api/setup/status")) {
          res.writeHead(200);
          res.end(JSON.stringify({ setup_completed: true }));
          return;
        }
        if (url.startsWith("/api/settings/version")) {
          res.writeHead(200);
          res.end(JSON.stringify({ version: "v3.15.53", release_date: "2026-12-07" }));
          return;
        }
        if (url.startsWith("/api/system/update/check")) {
          res.writeHead(200);
          res.end(JSON.stringify({ update_available: false, current_version: "v3.15.53" }));
          return;
        }
        if (url.startsWith("/api/settings/license/status")) {
          res.writeHead(200);
          res.end(
            JSON.stringify({
              status: "active",
              valid: true,
              plan: "enterprise",
              tenant_code: "ACME",
              expiry_date: "2028-12-31",
              features: ["*"],
              quotas: { max_users: 500, max_concurrent_calls: 100 },
            })
          );
          return;
        }
        if (url.startsWith("/api/settings/roles")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "admin", name: "Sistem Yöneticisi", permissions: ["*"] },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/users")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "admin", username: "admin", full_name: "Sistem Yöneticisi", email: "admin@nornia.com.tr", role: "admin", extension: "1000", status: "active", is_registered: true },
            ])
          );
          return;
        }
        if (url.startsWith("/api/omnichannel/chatbots/") && url.includes("/simulate")) {
          if (bodyJson.reset) {
            simStep = 1;
            res.writeHead(200);
            res.end(
              JSON.stringify({
                reply_text:
                  "Merhaba! 👋 Nornia Dijital Asistan'a hoş geldiniz. Size 7/24 anında yardımcı olabilirim.\n\nLütfen yapmak istediğiniz işlemi seçin:",
                buttons: [
                  { label: "Fiyat & Paket Bilgisi", value: "fiyat" },
                  { label: "Demo & Randevu Al", value: "randevu" },
                  { label: "Canlı Temsilciye Bağlan", value: "temsilci" },
                ],
                action: "reply",
                trace: [
                  { node_id: "n_greet", type: "greeting", title: "Karşılama Mesajı" },
                  { node_id: "n_menu", type: "menu", title: "Ana İşlem Menüsü" },
                ],
                collected_variables: {},
              })
            );
            return;
          }
          if (bodyJson.button_value === "randevu" || simStep === 1) {
            simStep = 2;
            res.writeHead(200);
            res.end(
              JSON.stringify({
                reply_text:
                  "Demo talebinizi oluşturabilmemiz için iletişim bilgilerinizin KVKK kapsamında işlenmesine onay veriyor musunuz?",
                buttons: [
                  { label: "Evet, Onaylıyorum", value: "approve" },
                  { label: "Hayır, Vazgeç", value: "decline" },
                ],
                action: "reply",
                trace: [{ node_id: "n_kvkk", type: "kvkk", title: "KVKK / Açık Rıza Onayı" }],
                collected_variables: { selected_topic: "Demo & Randevu Al" },
              })
            );
            return;
          }
          simStep = 3;
          res.writeHead(200);
          res.end(
            JSON.stringify({
              reply_text: "Harika! Öncelikle adınızı ve soyadınızı yazar mısınız?",
              buttons: [],
              action: "reply",
              trace: [{ node_id: "n_name", type: "collect_input", title: "Ad Soyad Toplama" }],
              collected_variables: { selected_topic: "Demo & Randevu Al", kvkk_approved: "Evet" },
            })
          );
          return;
        }
        if (url.startsWith("/api/omnichannel/chatbots/analytics")) {
          res.writeHead(200);
          res.end(JSON.stringify(mock.analytics));
          return;
        }
        if (url.startsWith("/api/omnichannel/chatbots")) {
          res.writeHead(200);
          res.end(
            JSON.stringify({
              chatbots: mock.chatbots,
              templates: mock.templates,
              analytics: mock.analytics,
            })
          );
          return;
        }
        if (url.startsWith("/api/settings/ai-agents")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "agent_def", name: "Nornia Kurumsal AI Asistan", role: "Müşteri Hizmetleri" },
              { id: "agent_sales", name: "B2B Satış Uzmanı AI", role: "Satış & Demo" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/queues")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "6000", extension: "6000", name: "Müşteri Hizmetleri" },
              { id: "6001", extension: "6001", name: "Kurumsal Satış" },
              { id: "6002", extension: "6002", name: "Teknik Destek" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/channels")) {
          res.writeHead(200);
          res.end(
            JSON.stringify({
              whatsapp_accounts: [
                { id: "wa_main_0850", name: "Kurumsal 0850 Hattı", phone_number: "+90 850 360 7390" },
                { id: "wa_support", name: "Teknik Destek Hattı", phone_number: "+90 850 360 7391" },
              ],
            })
          );
          return;
        }
        if (url.startsWith("/api/settings/branding") || url.startsWith("/api/settings/theme")) {
          res.writeHead(200);
          res.end(JSON.stringify({ theme_color: "indigo", company_name: "Nornia Enterprise" }));
          return;
        }
        if (url.startsWith("/api/tenants")) {
          res.writeHead(200);
          res.end(JSON.stringify([{ id: "tenant-default", name: "Nornia Teknoloji A.Ş.", status: "active" }]));
          return;
        }

        res.writeHead(200);
        res.end(JSON.stringify({ status: "ok" }));
      });
    });

    server.listen(PROXY_PORT, "127.0.0.1", () => resolve(server));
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
    const r = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r?.exceptionDetails) {
      throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
    }
    return r?.result?.value;
  }
  close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function captureViewport(cdp, outFilename, { width = 1520, height = 960 } = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await sleep(400);
  const shot = await cdp.send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 92,
    fromSurface: true,
  });
  const outPath = path.join(OUT_DIR, outFilename);
  fs.writeFileSync(outPath, Buffer.from(shot.data, "base64"));
  console.log(`  [OK] ${outFilename} (${width}x${height}) -> ${outPath}`);
}

async function captureModal(cdp, outFilename, { width = 1480, height = 920 } = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await sleep(350);
  const box = await cdp.eval(`(() => {
    const dialogs = Array.from(document.querySelectorAll('div')).filter(
      el => el.className && typeof el.className === 'string' && el.className.includes('rounded-3xl') && (el.className.includes('max-w-3xl') || el.className.includes('max-w-2xl') || el.className.includes('max-w-4xl'))
    );
    const dlg = dialogs[dialogs.length - 1];
    if (!dlg) return null;
    const r = dlg.getBoundingClientRect();
    return { x: Math.max(0, r.left - 18), y: Math.max(0, r.top - 18), width: r.width + 36, height: r.height + 36 };
  })()`);

  const params = { format: "jpeg", quality: 92, fromSurface: true };
  if (box && box.width > 300 && box.height > 200) {
    params.clip = { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 };
  }
  const shot = await cdp.send("Page.captureScreenshot", params);
  const outPath = path.join(OUT_DIR, outFilename);
  fs.writeFileSync(outPath, Buffer.from(shot.data, "base64"));
  console.log(`  [OK] ${outFilename} -> ${outPath}`);
}

async function clickButtonByText(cdp, textPart) {
  const clicked = await cdp.eval(`(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const match = btns.find(b => b.textContent && b.textContent.includes(${JSON.stringify(textPart)}));
    if (match) { match.click(); return true; }
    return false;
  })()`);
  if (!clicked) {
    console.warn(`  [WARN] Button not found: ${textPart}`);
  }
  await sleep(500);
  return clicked;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const chromeBin = findChromeBinary();
  if (!chromeBin) throw new Error("Google Chrome binary not found.");

  console.log("1) Yerel frontend & mock API proxy başlatılıyor...");
  const nextProc = startNextServer();
  const proxyServer = await startMockProxy();

  let chromeProc = null;
  let cdp = null;
  const userDataDir = `/tmp/nornia_cb_docs_cdp_${Date.now()}`;

  try {
    await waitForHttp(`http://127.0.0.1:${NEXT_PORT}/`);
    await waitForHttp(`http://127.0.0.1:${PROXY_PORT}/api/omnichannel/chatbots`);

    console.log("2) Headless Chrome (CDP) başlatılıyor...");
    chromeProc = spawn(
      chromeBin,
      [
        "--headless=new",
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        "--window-size=1520,980",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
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
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1520,
      height: 980,
      deviceScaleFactor: 2,
      mobile: false,
    });

    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        localStorage.setItem("is_logged_in", "true");
        localStorage.setItem("current_user_id", "admin");
        localStorage.setItem("nornia_auth_token", "mock-docs-jwt");
        localStorage.setItem("active_tenant_id", "tenant-default");
        localStorage.setItem("active_tenant_name", "Nornia Teknoloji A.Ş.");
        localStorage.setItem("aida_theme_mode", "light");
        localStorage.setItem("theme", "light");
        localStorage.setItem("aida_sidebar_collapsed", "true");
        localStorage.setItem("aida_cached_user_profile", JSON.stringify({
          id: "admin", username: "admin", full_name: "Sistem Yöneticisi", role: "admin", extension: "1000", permissions: ["*"]
        }));
        sessionStorage.setItem("is_logged_in", "true");
        sessionStorage.setItem("current_user_id", "admin");
        sessionStorage.setItem("is_nornia_root", "true");
      `,
    });

    console.log("3) Omnichannel Chatbot Stüdyosu açılıyor...");
    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${PROXY_PORT}/?tab=omnichannel-chatbot`,
    });

    for (let i = 0; i < 50; i++) {
      const ok = await cdp.eval(`((document.body && document.body.innerText) || "").includes("Omnichannel Chatbot") && ((document.body && document.body.innerText) || "").includes("Görsel Akış Tasarımcısı")`);
      if (ok) break;
      await sleep(300);
    }

    await cdp.eval(`document.documentElement.classList.remove("dark");`);
    // Hide floating WebPhone pill if present
    await cdp.eval(`(() => {
      Array.from(document.querySelectorAll('div, button')).forEach(el => {
        if (el.textContent && el.textContent.includes('Web Telefon') && el.className && typeof el.className === 'string' && el.className.includes('fixed')) {
          el.style.display = 'none';
        }
      });
    })()`);
    await sleep(500);

    // Start Live Simulator + click Demo & Randevu button so Simulator shows live flow, buttons & trace!
    await clickButtonByText(cdp, "Test Sohbetini Başlat");
    await sleep(500);
    await clickButtonByText(cdp, "Demo & Randevu Al");
    await sleep(500);

    // Select the Menu node in flow designer for rich detail view
    await cdp.eval(`(() => {
      const els = Array.from(document.querySelectorAll('button, div'));
      const nodeCard = els.find(el => el.textContent && el.textContent.includes('Ana İşlem Menüsü') && el.tagName === 'BUTTON');
      if (nodeCard) nodeCard.click();
    })()`);
    await sleep(500);

    // 1. Studio main screen: KPI + Flow Designer + Live Simulator
    await captureViewport(cdp, "01-studio-flow-simulator.jpg", { width: 1520, height: 1020 });

    // 2. Channels & Web Widget tab
    await clickButtonByText(cdp, "Kanallar & Web Widget");
    await sleep(450);
    await cdp.eval(`(() => {
      Array.from(document.querySelectorAll('pre, code')).forEach(el => {
        if (el.textContent && el.textContent.includes('127.0.0.1:13122')) {
          el.textContent = el.textContent.replaceAll('http://127.0.0.1:13122', 'https://firma.nornia.com.tr');
        }
      });
    })()`);
    await sleep(250);
    await captureViewport(cdp, "02-channels-web-widget.jpg", { width: 1520, height: 1040 });

    // 3. AI, Mesai & Genel Ayarlar tab
    await clickButtonByText(cdp, "AI, Mesai & Genel Ayarlar");
    await sleep(450);
    await captureViewport(cdp, "03-ai-workhours-general.jpg", { width: 1520, height: 1080 });

    // 4. AI Generator Modal
    await clickButtonByText(cdp, "AI ile Bot Tasarla");
    await sleep(450);
    await captureModal(cdp, "04-ai-generator-modal.jpg", { width: 1480, height: 920 });

    // Close AI modal
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.trim() === 'Vazgeç');
      if (btn) btn.click();
    })()`);
    await sleep(350);

    // 5. Templates Gallery Modal
    await clickButtonByText(cdp, "Hazır Şablonlar");
    await sleep(450);
    await captureModal(cdp, "05-templates-gallery-modal.jpg", { width: 1480, height: 920 });

    console.log("Tüm 5 Omnichannel Chatbot ekran görüntüsü başarıyla yakalandı!");
  } finally {
    cdp?.close();
    try { chromeProc?.kill("SIGKILL"); } catch {}
    try { nextProc?.kill("SIGKILL"); } catch {}
    try { proxyServer?.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error("HATA:", err);
  process.exit(1);
});
