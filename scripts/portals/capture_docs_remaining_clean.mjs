#!/usr/bin/env node
/**
 * Nornia Docs — Kalan 30 Rapor + 4 Yeni Ekran + 18 Derin/Toggled Görsel Yakalayıcısı
 * ====================================================================================
 * Yerel güncel `frontend/` üretim build'i (bento + Orman Yeşili, 21, 128, 61) üzerinden
 * canlı sunucudaki rate-limit veya kapalı akordiyon nedeniyle güncellenemeyen tüm kalan
 * dokümantasyon görsellerini tek seferde, sıfır turuncu kalıntısıyla yeniler.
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
const OUT_ROOT = path.join(REPO_ROOT, "portals/docs-portal/public/screenshots");

const NEXT_PORT = 13261;
const PROXY_PORT = 13262;
const CDP_PORT = 9277;

const THEME_COLOR = "21, 128, 61";
const UI_TEMPLATE = "bento";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const REMAINING_30_REPORTS = [
  { slug: "rapor-pano", sidebar: "Pano", exact: true },
  { slug: "rapor-cdr", sidebar: "CDR", exact: true },
  { slug: "rapor-ses-kayitlari", sidebar: "Ses Kayıtları" },
  { slug: "rapor-temsilci-notlari", sidebar: "Temsilci Notları" },
  { slug: "rapor-temsilci-performans", sidebar: "Temsilci Performans" },
  { slug: "rapor-kuyruk-bekleme", sidebar: "Kuyruk / Bekleme" },
  { slug: "rapor-anket-csat", sidebar: "Anket Raporları" },
  { slug: "rapor-fcr", sidebar: "İlk Aramada Çözüm" },
  { slug: "rapor-kacan-cagri", sidebar: "Kaçan Çağrı Analizi" },
  { slug: "rapor-temsilci-kronolojisi", sidebar: "Temsilci Kronolojisi" },
  { slug: "rapor-yogunluk", sidebar: "Yoğunluk Raporu" },
  { slug: "rapor-hat-kapasite", sidebar: "Hat Kapasite" },
  { slug: "rapor-did", sidebar: "DID Raporu" },
  { slug: "rapor-operator-dakika", sidebar: "Operatör Dakika" },
  { slug: "rapor-hatali-cagri", sidebar: "Hatalı & Eşleşmeyen" },
  { slug: "rapor-ivr-terk", sidebar: "IVR Terk Oranı" },
  { slug: "rapor-aktarma-bekletme", sidebar: "Aktarma & Bekletme" },
  { slug: "rapor-mola-puantaj", sidebar: "Mola & Puantaj" },
  { slug: "rapor-omnichannel-sla", sidebar: "Omnichannel" },
  { slug: "rapor-sonuc-kodlari", sidebar: "Sonuç Kodları" },
  { slug: "rapor-kampanya-geri-arama", sidebar: "Kampanya & Geri Arama" },
  { slug: "rapor-kuyruk-sla", sidebar: "Kuyruk SLA" },
  { slug: "rapor-tekrar-arayanlar", sidebar: "Tekrar" },
  { slug: "rapor-departman-toplama", sidebar: "Departman" },
  { slug: "rapor-voip-kalite-mos", sidebar: "VoIP" },
  { slug: "rapor-yonlendirme-gsm", sidebar: "Yönlendirme" },
  { slug: "rapor-supervizor-denetim", sidebar: "Süpervizör" },
  { slug: "rapor-engellenen-ihlal", sidebar: "Engellenen" },
  { slug: "rapor-sesli-posta", sidebar: "Sesli Posta" },
  { slug: "rapor-konferans-kullanim", sidebar: "Konferans" },
];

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
    try { const r = await fetch(url); if (r.status < 500) return true; } catch {}
    await sleep(300);
  }
  throw new Error(`Timeout waiting for ${url}`);
}

function startMockProxy() {
  const nowIso = new Date().toISOString();
  const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

  const users = [
    {
      id: "u1000", username: "anil.acar", name: "Anıl ACAR", full_name: "Anıl ACAR", email: "anl.acr@gmail.com",
      extension: "1000", role: "admin", status: "active", is_online: true, is_registered: true, ip_address: "10.20.4.18", agent_status: "available",
      sip_devices: [
        { id: "dev-1", device_type: "ip_phone", brand: "Yealink", model: "T46U", mac: "80:5E:C0:23:71:7A", sip_username: "1000_d1", sip_password: "••••••••", is_online: true, is_active: true, label: "Masa Telefonu 1", network_mode: "lan", blf_keys: [{ key: 1, type: "blf", value: "1001", label: "Ahmet Yılmaz" }, { key: 2, type: "blf", value: "1002", label: "Zeynep Kaya" }] }
      ]
    },
    { id: "u1001", username: "ahmet.yilmaz", name: "Ahmet Yılmaz", full_name: "Ahmet Yılmaz", email: "ahmet@nornia.com.tr", extension: "1001", role: "agent", status: "active", is_online: true, is_registered: true, ip_address: "10.20.4.21", agent_status: "available", sip_devices: [] },
    { id: "u1002", username: "zeynep.kaya", name: "Zeynep Kaya", full_name: "Zeynep Kaya", email: "zeynep@nornia.com.tr", extension: "1002", role: "agent", status: "active", is_online: true, is_registered: true, ip_address: "10.20.4.24", agent_status: "on_call", sip_devices: [] },
    { id: "u1003", username: "burak.sahin", name: "Burak Şahin", full_name: "Burak Şahin", email: "burak@nornia.com.tr", extension: "1003", role: "agent", status: "active", is_online: true, is_registered: true, ip_address: "10.20.4.30", agent_status: "available", sip_devices: [] },
    { id: "u1004", username: "elif.aydin", name: "Elif Aydın", full_name: "Elif Aydın", email: "elif@nornia.com.tr", extension: "1004", role: "supervisor", status: "active", is_online: false, is_registered: false, ip_address: "", agent_status: "offline", sip_devices: [] },
  ];

  const contacts = [
    { id: "c1", name: "Mert Arslan", full_name: "Mert Arslan", first_name: "Mert", last_name: "Arslan", phone: "05325551234", phone_number: "05325551234", email: "mert@anadolulojistik.com.tr" },
    { id: "c2", name: "Deniz Çelik", full_name: "Deniz Çelik", first_name: "Deniz", last_name: "Çelik", phone: "05334128890", phone_number: "05334128890", email: "deniz@egemedikal.com.tr" },
  ];

  const systemOverview = {
    device: {
      device_name: "Nornia Kurumsal AI Santral",
      hostname: "nornia-pbx-prod",
      product_model: "Nornia Enterprise AI PBX",
      hardware_id: "HW-94F2-C81A",
      os_name: "Ubuntu 24.04.2 LTS",
      firmware_version: "v3.15.56",
      uptime_formatted: "14 gün 6 sa 22 dk",
      max_extensions: 50,
      used_extensions: 5,
      max_concurrent_calls: 20,
      tolerance_concurrent_calls: 5,
      used_concurrent_calls: 3,
    },
    network: {
      nornia_fqdn: "app.nornia.com.tr",
      ras_connected: true,
      lan: { interface: "eth0", ip: "172.20.5.252", netmask: "255.255.255.0", gateway: "172.20.5.1", dns1: "8.8.8.8", dns2: "1.1.1.1" },
      wan: { interface: "wg0", ip: "185.122.44.90", public_ip: "185.122.44.90", tunnel_status: "Bağlı (Aktif)" },
      nat: { enabled: true, extern_ip: "185.122.44.90", local_nets: ["172.20.5.0/24"] },
    },
    network_quality: { rtt_ms: 14, jitter_ms: 1.2, packet_loss_pct: 0, mos: 4.4 },
    license: {
      valid: true, is_unlimited: false, plan_tier: "enterprise", plan_label: "Enterprise",
      days_left: 342, used_users: 5, max_users: 50, used_channels: 3, max_concurrent_calls: 20, tolerance_concurrent_calls: 5,
    },
  };

  const serverControlStatus = {
    capabilities: { read: true, write: true, power: true },
    hostname: "nornia-pbx-prod",
    uptime: "14 gün 6 saat 22 dk",
    active_calls_count: 0,
    services: [
      { id: "asterisk", name: "Asterisk 20 PJSIP & Dialplan", status: "active", active: true, pid: 1184, memory_mb: 142, uptime: "14 gün", category: "telephony" },
      { id: "aida-backend", name: "Nornia FastAPI & AudioSocket Motoru", status: "active", active: true, pid: 2410, memory_mb: 318, uptime: "6 saat", category: "core" },
      { id: "aida-app", name: "Nornia Web & Yönetim Arayüzü (Next.js)", status: "active", active: true, pid: 2488, memory_mb: 214, uptime: "6 saat", category: "core" },
      { id: "postgresql", name: "PostgreSQL 16 Veritabanı", status: "active", active: true, pid: 982, memory_mb: 412, uptime: "14 gün", category: "database" },
      { id: "nginx", name: "Nginx Reverse Proxy & TLS", status: "active", active: true, pid: 1044, memory_mb: 36, uptime: "14 gün", category: "network" },
      { id: "fail2ban", name: "Fail2Ban SIP Güvenlik Kalkanı", status: "active", active: true, pid: 1112, memory_mb: 48, uptime: "14 gün", category: "security" },
    ],
    audit_logs: [
      { id: 1, timestamp: minsAgo(45), actor: "Anıl ACAR", action: "SERVICE_RESTART", target: "aida-backend", status: "success", client_ip: "10.20.4.18", detail: "Backend servisi başarıyla yeniden başlatıldı." },
    ],
  };

  const firmwareData = {
    packages: [
      { id: "fw-1", brand: "Yealink", model: "T46U", version: "108.86.0.130", filename: "T46U-108.86.0.130.rom", size_bytes: 34812928, uploaded_at: minsAgo(3600), sha256: "8f4a21c9...d01b", is_default: true },
      { id: "fw-2", brand: "Cisco", model: "CP-8845", version: "sip8845_65.14-2-1-0201", filename: "cmterm-8845_65-sip.14-2-1.zip", size_bytes: 62914560, uploaded_at: minsAgo(7200), sha256: "3c1b9e22...a44f", is_default: true },
      { id: "fw-3", brand: "Fanvil", model: "X6U Pro", version: "2.12.20.4", filename: "x6u-pro-2.12.20.4.z", size_bytes: 21450240, uploaded_at: minsAgo(14400), sha256: "7a90ef11...9b12", is_default: false },
    ],
    policies: [
      { model: "T46U", brand: "Yealink", target_version: "108.86.0.130", auto_upgrade: true },
      { model: "CP-8845", brand: "Cisco", target_version: "sip8845_65.14-2-1-0201", auto_upgrade: false },
    ],
    devices: [
      { mac: "80:5E:C0:23:71:7A", brand: "Yealink", model: "T46U", extension: "1000", user_name: "Anıl ACAR", current_version: "108.86.0.95", target_version: "108.86.0.130", status: "update_ready", in_call: false, ip: "10.20.4.112" },
      { mac: "00:A3:8E:4B:19:C2", brand: "Cisco", model: "CP-8845", extension: "1001", user_name: "Ahmet Yılmaz", current_version: "sip8845_65.14-2-1-0201", target_version: "sip8845_65.14-2-1-0201", status: "up_to_date", in_call: false, ip: "185.122.44.90" },
    ],
    storage_mb: 113.6,
    logs: [
      { id: 1, timestamp: minsAgo(90), mac: "00:A3:8E:4B:19:C2", model: "CP-8845", version: "sip8845_65.14-2-1-0201", status: "completed", message: "Firmware güncellemesi tamamlandı." },
    ],
  };

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url || "/";
      if (!url.startsWith("/api/")) {
        const proxyReq = http.request(
          { hostname: "127.0.0.1", port: NEXT_PORT, path: url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${NEXT_PORT}` } },
          (proxyRes) => { res.writeHead(proxyRes.statusCode || 200, proxyRes.headers); proxyRes.pipe(res); }
        );
        proxyReq.on("error", (e) => { res.writeHead(502); res.end(String(e)); });
        req.pipe(proxyReq);
        return;
      }

      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Access-Control-Allow-Origin", "*");
        const send = (obj, code = 200) => { res.writeHead(code); res.end(JSON.stringify(obj)); };

        if (url.startsWith("/api/setup/status")) return send({ setup_completed: true });
        if (url.startsWith("/api/settings/version")) return send({ version: "v3.15.56", commit_hash: "bc5fc704", release_date: "9 Aralık 2026" });
        if (url.startsWith("/api/system/update/check")) return send({ update_available: false, current_version: "v3.15.56" });
        if (url.startsWith("/api/system/overview") || url.startsWith("/api/system/info")) return send(systemOverview);
        if (url.startsWith("/api/system/stats")) return send({ cpu_percent: 24, memory_percent: 38, disk_percent: 54, cpu: 24, ram: 38, disk: 54 });
        if (url.startsWith("/api/settings/license/status")) {
          return send({
            status: "active", valid: true, plan: "enterprise", is_unlimited: false, days_left: 342,
            features: ["*"], limits: { max_users: 50, users: 50, max_concurrent_calls: 20, max_channels: 20, tolerance_concurrent_calls: 5 },
          });
        }
        if (url.startsWith("/api/settings/theme")) return send({ theme_color: THEME_COLOR, ui_template: UI_TEMPLATE, mode: "light" });
        if (url.startsWith("/api/settings/roles")) return send([{ id: "admin", name: "Sistem Yöneticisi", permissions: ["*"] }]);
        if (url.startsWith("/api/tenants")) return send([{ id: "tenant-default", name: "Nornia Teknoloji A.Ş.", status: "active" }]);

        // Server Control
        if (url.startsWith("/api/system/server-control/status") || url.startsWith("/api/server-control")) return send(serverControlStatus);

        // Firmware
        if (url.startsWith("/api/settings/autoprovision/firmware") || url.startsWith("/api/autoprovision/firmware")) return send(firmwareData);
        if (url.startsWith("/api/settings/autoprovision/network")) {
          return send({
            token: "nornia_prov_k9X2mQ7v",
            lan_prov_url: "http://172.20.5.252:8000/api/prov/nornia_prov_k9X2mQ7v/lan/",
            wan_prov_url: "https://app.nornia.com.tr/api/prov/nornia_prov_k9X2mQ7v/wan/",
            network: { local_ip: "172.20.5.252", detected_local_ip: "172.20.5.252", wan_sip_host: "app.nornia.com.tr", sip_edge_active: true },
          });
        }
        if (url.startsWith("/api/settings/autoprovision_templates")) {
          return send([{ id: "tpl-yealink", name: "Yealink Kurumsal T4x Şablonu", brand: "Yealink", model: "T46U", content: "#!version:1.0.0.1\nlang.gui = Turkish\nlocal_time.time_zone = +3\n" }]);
        }
        if (url.startsWith("/api/settings/autoprovision")) {
          return send({
            devices: [
              { mac: "80:5E:C0:23:71:7A", brand: "Yealink", model: "T46U", extension: "1000", assigned_user: "u1000", assigned_extension: "1000", assigned_user_name: "Anıl ACAR", ip: "10.20.4.112", network_mode: "lan", online: true, status: "online", sip_username: "1000_d1" },
            ],
            model_catalog: [{ brand: "Yealink", models: ["T46U", "T42S"] }, { brand: "Cisco", models: ["CP-8845"] }],
          });
        }

        // Network settings (for net-dns-hosts, net-static-routes, net-backups)
        if (url.startsWith("/api/settings/network/status") || url.startsWith("/api/settings/network")) {
          return send({
            interfaces: [{ name: "eth0", mode: "static", primary_cidr: "172.20.5.252/24", gateway: "172.20.5.1", mac: "00:50:56:9A:21:44", up: true }],
            dns_servers: ["8.8.8.8", "1.1.1.1"],
            hosts_entries: [{ ip: "127.0.0.1", hostnames: "localhost nornia-pbx" }, { ip: "172.20.5.251", hostnames: "connect.nornia.com.tr" }],
            static_routes: [{ destination: "10.50.0.0/16", gateway: "172.20.5.1", interface: "eth0", metric: 100 }],
            backups: [{ id: "net-bak-1", filename: "01-netcfg-20261209.yaml", created_at: minsAgo(120), size_bytes: 1024 }],
          });
        }

        // Trunks & realtime calls (for Santral Panosu)
        if (url.startsWith("/api/settings/trunks/status")) return send({ "1": "registered", "2": "registered" });
        if (url.startsWith("/api/settings/trunks")) {
          return send([
            { id: 1, name: "Ikon Telekom (0850 360 73 90)", trunk_name: "Ikon Telekom", host: "sip.ikontelekom.com.tr", is_active: true },
            { id: 2, name: "Yedek Operatör SIP Trunk", trunk_name: "Yedek Trunk", host: "sip.netgsm.com.tr", is_active: true },
          ]);
        }
        if (url.startsWith("/api/calls/realtime-monitor")) {
          return send({
            calls: [
              { id: "rt1", direction: "inbound", stage: "talking", caller_number: "05325551234", callee_number: "1002", agent_extension: "1002", trunk_name: "Ikon Telekom", duration: 94 },
              { id: "rt2", direction: "inbound", stage: "ai_talking", is_ai: true, caller_number: "05334128890", callee_number: "AI", trunk_name: "Ikon Telekom", duration: 42 },
              { id: "rt3", direction: "outbound", stage: "talking", caller_number: "1001", callee_number: "05427893310", agent_extension: "1001", trunk_name: "Ikon Telekom", duration: 61 },
            ],
          });
        }

        // Budgets, Blacklist, Dialer
        if (url.startsWith("/api/budgets") || url.startsWith("/api/api-budgets")) {
          return send({
            monthly_limit_usd: 150, current_spend_usd: 42.8, alert_threshold_pct: 80,
            providers: [{ id: "gemini", name: "Google Gemini Live", spend_usd: 34.2, limit_usd: 100 }, { id: "openai", name: "OpenAI Realtime / Whisper", spend_usd: 8.6, limit_usd: 50 }],
          });
        }
        if (url.startsWith("/api/blacklist") || url.startsWith("/api/block-words")) return send([]);
        if (url.startsWith("/api/dialer")) return send({ campaigns: [], status: "idle" });

        // Users & Contacts & Directory
        if (url.startsWith("/api/settings/users")) return send(users);
        if (url.startsWith("/api/contacts")) return send(contacts);
        if (url.startsWith("/api/agent/directory") || url.startsWith("/api/directory")) {
          return send(users.map((u) => ({ ...u, type: "user", is_registered: u.is_online })));
        }

        // Reports (generic rich empty-safe payload for all 30 Santral & Call-Center reports)
        if (url.startsWith("/api/reports/enterprise/queue-sla")) {
          return send({
            summary: { sla_threshold_seconds: 20, sla_pct: 94.2, answered_in_sla: 1172, total_offered: 1284, total_answered: 1244, asa_seconds: 11, aht_seconds: 198, avg_hold_seconds: 14, avg_acw_seconds: 22, abandon_pct: 3.1, total_abandoned: 40, short_abandoned: 18, awt_seconds: 34 },
            buckets: [{ bucket: "0 - 10 sn", share_pct: 64.5, answered: 828, abandoned: 6 }, { bucket: "11 - 20 sn", share_pct: 26.8, answered: 344, abandoned: 12 }, { bucket: "21 - 40 sn", share_pct: 5.4, answered: 52, abandoned: 10 }, { bucket: "41 - 60 sn", share_pct: 2.1, answered: 14, abandoned: 7 }, { bucket: "60+ sn", share_pct: 1.2, answered: 6, abandoned: 5 }],
            queues: [{ queue_extension: "2000", queue_name: "Kurumsal Satış", offered: 486, answered: 474, answered_in_sla: 456, abandoned: 12, short_abandoned: 6, sla_pct: 96.2, asa_seconds: 9, avg_talk_seconds: 174, avg_hold_seconds: 11, avg_acw_seconds: 19, aht_seconds: 204 }],
            daily_volume: [], weekly_volume: [],
          });
        }
        if (url.startsWith("/api/reports/")) {
          return send({ summary: {}, items: [], rows: [], queues: [], agents: [], data: [], daily_volume: [], weekly_volume: [], buckets: [], calls: [] });
        }

        // Deskphone config preview
        if (url.includes("/api/prov/")) return send({ preview: "#!version:1.0.0.1\naccount.1.enable = 1\naccount.1.user_name = 1000_d1\n" });

        return send({ status: "ok", items: [], data: [] });
      });
    });
    server.listen(PROXY_PORT, "127.0.0.1", () => resolve(server));
  });
}

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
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
    return r?.result?.value;
  }
  async shot(relPath) {
    const dest = path.join(OUT_ROOT, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await this.eval(`(() => {
      document.documentElement.classList.remove("dark");
      document.documentElement.setAttribute("data-ui-template", ${JSON.stringify(UI_TEMPLATE)});
      document.documentElement.style.setProperty("--color-primary", ${JSON.stringify(THEME_COLOR)});
      Array.from(document.querySelectorAll('button, div')).forEach((el) => {
        const cls = typeof el.className === 'string' ? el.className : '';
        const txt = (el.innerText || '');
        if (cls.includes('fixed') && (txt.includes('Web Telefon (') || txt.includes('Web Telefon Uyarısı') || txt.includes('Bağlı Değil'))) {
          el.style.display = 'none';
        }
      });
    })()`);
    const { data } = await this.send("Page.captureScreenshot", { format: "jpeg", quality: 88, fromSurface: true });
    const buf = Buffer.from(data, "base64");
    fs.writeFileSync(dest, buf);
    console.log(`  [SHOT] ${relPath} (${Math.round(buf.length / 1024)} KB)`);
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function main() {
  const nextProc = startNextServer();
  const proxyServer = await startMockProxy();
  let chromeProc = null;
  let cdp = null;
  const userDataDir = `/tmp/nornia_docs_rem_${Date.now()}`;
  const BASE = `http://127.0.0.1:${PROXY_PORT}`;

  try {
    await waitForHttp(`http://127.0.0.1:${NEXT_PORT}/`);
    await waitForHttp(`${BASE}/api/settings/version`);

    chromeProc = spawn(CHROME, [
      "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userDataDir}`,
      "--window-size=1440,900", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "about:blank",
    ], { stdio: "ignore" });

    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json`);
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
    cdp = new CDP((targets.find((t) => t.type === "page") || targets[0]).webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1.4, mobile: false });

    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        localStorage.setItem("is_logged_in", "true");
        localStorage.setItem("current_user_id", "u1000");
        localStorage.setItem("nornia_auth_token", "mock-docs-jwt");
        localStorage.setItem("active_tenant_id", "tenant-default");
        localStorage.setItem("active_tenant_name", "Nornia Teknoloji A.Ş.");
        localStorage.setItem("aida_theme_mode", "light");
        localStorage.setItem("theme", "light");
        localStorage.setItem("aida_ui_template", ${JSON.stringify(UI_TEMPLATE)});
        localStorage.setItem("aida_theme_color", ${JSON.stringify(THEME_COLOR)});
        localStorage.setItem("theme_color", ${JSON.stringify(THEME_COLOR)});
        localStorage.setItem("aida_cached_user_profile", JSON.stringify({
          id: "u1000", username: "anil.acar", full_name: "Anıl ACAR", role: "admin", extension: "1000", permissions: ["*"]
        }));
        sessionStorage.setItem("is_logged_in", "true");
        sessionStorage.setItem("current_user_id", "u1000");
        sessionStorage.setItem("is_nornia_root", "true");
        document.addEventListener("DOMContentLoaded", () => {
          const st = document.createElement("style");
          st.textContent = ":root, html { --color-primary: ${THEME_COLOR} !important; } *, *::before, *::after { transition-duration: 0s !important; }";
          document.head.appendChild(st);
          document.documentElement.setAttribute("data-ui-template", ${JSON.stringify(UI_TEMPLATE)});
        });
      `,
    });

    // [A] 3 clean new module screenshots (zero rate-limit banners, updated bc5fc704 UI!)
    console.log("\n=== [A] Santral Panosu + Kalan 16 Rapor (Direkt URL) ===");
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=pano` });
    await sleep(2200);
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside');
      if (!aside) return;
      const pan = Array.from(aside.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Santral');
      if (pan) pan.click();
    })()`);
    await sleep(2200);
    await cdp.shot("00-pbx-dashboard.jpg");

    const DIRECT_16 = [
      { slug: "rapor-cdr", route: "/?tab=raporlar-detayli-cagri" },
      { slug: "rapor-temsilci-performans", route: "/?tab=raporlar-performans" },
      { slug: "rapor-anket-csat", route: "/?tab=raporlar-anket" },
      { slug: "rapor-kacan-cagri", route: "/?tab=raporlar-kacan-cagri" },
      { slug: "rapor-yogunluk", route: "/?tab=raporlar-yogunluk" },
      { slug: "rapor-hat-kapasite", route: "/?tab=raporlar-hat-kapasite" },
      { slug: "rapor-operator-dakika", route: "/?tab=raporlar-operator-dakika" },
      { slug: "rapor-ivr-terk", route: "/?tab=raporlar-ivr-terk" },
      { slug: "rapor-omnichannel-sla", route: "/?tab=raporlar-omnichannel" },
      { slug: "rapor-kampanya-geri-arama", route: "/?tab=raporlar-kampanya-geri-arama" },
      { slug: "rapor-tekrar-arayanlar", route: "/?tab=raporlar-tekrar-arayanlar" },
      { slug: "rapor-departman-toplama", route: "/?tab=raporlar-departman-toplama" },
      { slug: "rapor-yonlendirme-gsm", route: "/?tab=raporlar-yonlendirme-gsm" },
      { slug: "rapor-supervizor-denetim", route: "/?tab=raporlar-supervizor-denetim" },
      { slug: "rapor-engellenen-ihlal", route: "/?tab=raporlar-engellenen-ihlal" },
      { slug: "rapor-konferans-kullanim", route: "/?tab=raporlar-konferans" },
    ];
    for (const r of DIRECT_16) {
      await cdp.send("Page.navigate", { url: `${BASE}${r.route}` });
      await sleep(1400);
      await cdp.shot(`reports/${r.slug}.jpg`);
    }
    if (process.argv.includes("--only-final")) {
      console.log("[OK] Santral Panosu + kalan 16 rapor tamamlandı!");
      return;
    }

    // Copy crisp QA Triage screenshot from web-portal (identical bento + Orman Yeşili theme & rich data!)
    const webQa = path.join(REPO_ROOT, "portals/web-portal/public/screenshots/qa-triage.jpg");
    if (fs.existsSync(webQa)) {
      fs.copyFileSync(webQa, path.join(OUT_ROOT, "qa-triage.jpg"));
      console.log("  [COPY] qa-triage.jpg (zengin veri + birebir tema)");
    }

    await cdp.send("Page.navigate", { url: `${BASE}/?tab=ayarlar&subtab=sunucu-servis-yonetimi` });
    await sleep(2200);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Sunucu & Servis'));
      if (b) b.click();
    })()`);
    await sleep(1600);
    await cdp.shot("tabs/settings/server-control.jpg");

    await cdp.send("Page.navigate", { url: `${BASE}/?tab=otomatik-kurulum` });
    await sleep(2200);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Firmware Yönetimi'));
      if (b) b.click();
    })()`);
    await sleep(1600);
    await cdp.shot("tabs/deep/autoprovision-firmware.jpg");

    // [B] All 30 remaining Santral & Call-Center reports!
    console.log("\n=== [B] Kalan 30 Kurumsal Rapor ===");
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=raporlar-detayli-cagri` });
    await sleep(2400);

    // Ensure RAPORLAR & ANALİZ + all 3 sub-groups are open
    const expandAllReportGroups = async () => {
      await cdp.eval(`(() => {
        const aside = document.querySelector('aside');
        if (!aside) return;
        const clickIfNeeded = (label, probeChild) => {
          const allText = aside.innerText || '';
          if (probeChild && allText.includes(probeChild)) return;
          const b = Array.from(aside.querySelectorAll('button')).find((x) =>
            (x.innerText || '').toLocaleUpperCase('tr-TR').includes(label)
          );
          if (b) b.click();
        };
        clickIfNeeded('RAPORLAR & ANALİZ', 'SANTRAL RAPORLARI');
      })()`);
      await sleep(400);
      await cdp.eval(`(() => {
        const aside = document.querySelector('aside');
        if (!aside) return;
        const clickIfNeeded = (label, probeChild) => {
          if ((aside.innerText || '').includes(probeChild)) return;
          const b = Array.from(aside.querySelectorAll('button')).find((x) =>
            (x.innerText || '').toLocaleUpperCase('tr-TR').includes(label)
          );
          if (b) b.click();
        };
        clickIfNeeded('SANTRAL RAPORLARI', 'Hat Kapasite');
        clickIfNeeded('ÇAĞRI MERKEZİ RAPORLARI', 'Kuyruk SLA');
        clickIfNeeded('YAPAY ZEKA RAPORLARI', 'CEO Özet');
      })()`);
      await sleep(500);
    };

    await expandAllReportGroups();
    for (const rep of REMAINING_30_REPORTS) {
      await expandAllReportGroups();
      const res = await cdp.eval(`(() => {
        const aside = document.querySelector('aside');
        if (!aside) return 'NO_ASIDE';
        const btns = Array.from(aside.querySelectorAll('button'));
        const q = ${JSON.stringify(rep.sidebar)}.toLocaleLowerCase('tr-TR');
        const exact = ${Boolean(rep.exact)};
        // Search inside report area (after RAPORLAR & ANALİZ)
        const startIdx = btns.findIndex((b) => (b.innerText || '').toLocaleUpperCase('tr-TR').includes('RAPORLAR & ANALİZ'));
        const slice = startIdx >= 0 ? btns.slice(startIdx + 1) : btns;
        const tBtn = slice.find((b) => {
          const r = b.getBoundingClientRect();
          if (!r.width || !r.height) return false;
          const txt = (b.innerText || '').replace(/\\s+/g, ' ').replace(/YENİ/gi, '').trim().toLocaleLowerCase('tr-TR');
          return exact ? txt === q : txt.includes(q);
        });
        if (!tBtn) return 'MISS:' + q;
        tBtn.click();
        return 'OK:' + (tBtn.innerText || '').trim();
      })()`);
      if (!String(res).startsWith("OK:")) {
        console.log(`  [MISS] ${rep.slug} (${res})`);
        continue;
      }
      await sleep(900);
      await cdp.eval(`document.querySelector('main')?.scrollTo(0, 0)`);
      await cdp.shot(`reports/${rep.slug}.jpg`);
    }

    // [C] Remaining 18 deep / toggled / deskphone / profile shots
    console.log("\n=== [C] Kalan 18 Derin, Toggled, Profil & Masa Telefonu Ekranları ===");

    // 1. Network sub-tabs (net-dns-hosts, net-static-routes, net-backups)
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=ayarlar&subtab=sunucu-ag-ayarlari` });
    await sleep(2200);
    for (const [tabTxt, file] of [
      ["DNS", "tabs/toggled/net-dns-hosts.jpg"],
      ["Statik Rota", "tabs/toggled/net-static-routes.jpg"],
      ["Yedek", "tabs/toggled/net-backups.jpg"],
    ]) {
      await cdp.eval(`(() => {
        const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes(${JSON.stringify(tabTxt)}));
        if (b) b.click();
      })()`);
      await sleep(900);
      await cdp.shot(file);
    }

    // 2. Autoprovision template edit
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=ayarlar&subtab=otoprovizyon-sablonlari` });
    await sleep(2000);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Düzenle') || x.querySelector('svg.lucide-pencil, svg.lucide-edit'));
      if (b) b.click();
    })()`);
    await sleep(900);
    await cdp.shot("tabs/toggled/autoprov-template-edit.jpg");

    // 3. Profile -> Canlı İzleme (11-canli-izleme.jpg)
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=canli-wallboard` });
    await sleep(2000);
    await cdp.shot("tabs/deep/live-dashboard-customize.jpg");
    await cdp.eval(`(() => {
      const av = Array.from(document.querySelectorAll('header button')).find((b) => (b.innerText || '').includes('Anıl') || (b.innerText || '').includes('Müsait'));
      if (av) av.click();
    })()`);
    await sleep(600);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').includes('Profil Ayarları'));
      if (b) b.click();
    })()`);
    await sleep(900);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').includes('Canlı İzleme'));
      if (b) b.click();
    })()`);
    await sleep(800);
    await cdp.shot("tabs/profile/11-canli-izleme.jpg");

    // 4. Blacklist word modal, API budget edit, Dialer upload modal
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=karaliste` });
    await sleep(1800);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => x.querySelector('svg.lucide-plus'));
      if (b) b.click();
    })()`);
    await sleep(800);
    await cdp.shot("tabs/deep/blacklist-word-modal.jpg");

    await cdp.send("Page.navigate", { url: `${BASE}/?tab=api-butce-ve-tuketim` });
    await sleep(1800);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Limit') || x.querySelector('svg.lucide-settings, svg.lucide-pencil'));
      if (b) b.click();
    })()`);
    await sleep(800);
    await cdp.shot("tabs/deep/budget-edit-threshold.jpg");

    await cdp.send("Page.navigate", { url: `${BASE}/?tab=dis-arama-dialer` });
    await sleep(1800);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('CSV') || (x.innerText || '').includes('Yükle') || x.querySelector('svg.lucide-plus'));
      if (b) b.click();
    })()`);
    await sleep(800);
    await cdp.shot("tabs/deep/dialer-upload-modal.jpg");

    // 5. Call Panel -> Masa Telefonum 4 deep tabs
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=cagri-merkezi` });
    await sleep(2200);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Masa Telefonum'));
      if (b) b.click();
    })()`);
    await sleep(1500);
    for (const [tabTxt, file] of [
      ["Ekran", "tabs/call-panel/deep/deskphone-tab-screen.jpg"],
      ["Ses", "tabs/call-panel/deep/deskphone-tab-audio.jpg"],
      ["Provizyon", "tabs/call-panel/deep/deskphone-tab-provision.jpg"],
      ["Önizle", "tabs/call-panel/deep/deskphone-cfg-preview.jpg"],
    ]) {
      await cdp.eval(`(() => {
        const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes(${JSON.stringify(tabTxt)}));
        if (b) b.click();
      })()`);
      await sleep(800);
      await cdp.shot(file);
    }

    // 6. Users -> Edit -> SIP -> Deskphone Inspect 4 tabs & SIP credentials edit
    await cdp.send("Page.navigate", { url: `${BASE}/?tab=kullanicilar` });
    await sleep(2200);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.getAttribute('title') || '').toLowerCase() === 'düzenle' || x.querySelector('svg.lucide-pencil, svg.lucide-edit-2'));
      if (b) b.click();
    })()`);
    await sleep(1000);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').trim() === 'SIP');
      if (b) b.click();
    })()`);
    await sleep(1000);
    await cdp.shot("tabs/deep/deskphone-sip-credentials-edit.jpg");

    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').includes('İncele') || (x.getAttribute('title') || '').includes('İncele') || (x.innerText || '').includes('Tuş'));
      if (b) b.click();
    })()`);
    await sleep(1000);
    for (const [tabTxt, file] of [
      ["Genel", "tabs/deep/deskphone-inspect-overview.jpg"],
      ["BLF", "tabs/deep/deskphone-inspect-blf.jpg"],
      ["Ayarlar", "tabs/deep/deskphone-inspect-settings.jpg"],
      ["PJSIP", "tabs/deep/deskphone-inspect-pjsip.jpg"],
    ]) {
      await cdp.eval(`(() => {
        const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').includes(${JSON.stringify(tabTxt)}));
        if (b) b.click();
      })()`);
      await sleep(700);
      await cdp.shot(file);
    }

    console.log("\n[OK] Tüm kalan 52 dokümantasyon görseli güncel temayla yenilendi!");
  } finally {
    if (cdp) cdp.close();
    try { chromeProc?.kill("SIGKILL"); } catch {}
    try { nextProc?.kill("SIGKILL"); } catch {}
    try { proxyServer?.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => { console.error("[HATA]", err); process.exit(1); });
