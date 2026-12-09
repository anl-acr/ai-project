#!/usr/bin/env node
/**
 * Nornia Docs — Full Audited Defects Clean Recapture Engine
 * =========================================================
 * Recaptures ALL ~95 defective/duplicate/rate-limited/modal-obscured screenshots
 * discovered during the full 293-image visual audit using the local `frontend/`
 * production build (Apple Bento + Orman Green `21, 128, 61`, zero auto-popup
 * diagnostics modal, zero rate limits, rich enterprise mock data).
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

const NEXT_PORT = 13271;
const PROXY_PORT = 13272;
const CDP_PORT = 9287;

const THEME_COLOR = "21, 128, 61";
const UI_TEMPLATE = "bento";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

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
  const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

  const users = [
    {
      id: "u1000", username: "anil.acar", name: "Anıl ACAR", full_name: "Anıl ACAR", email: "anl.acr@gmail.com",
      extension: "1000", role: "admin", status: "active", is_active: true, is_online: true, is_registered: true,
      ip_address: "10.20.4.18", agent_status: "available", department: "Yönetim", location: "İstanbul Merkez",
      cti_enabled: true, cti_url: "https://crm.nornia.com.tr/caller/{caller_num}",
      two_factor_enabled: true, voicemail_enabled: true, record_calls: true,
      sip_devices: [
        {
          id: "dev-1", device_type: "ip_phone", brand: "Yealink", model: "T46U", mac: "80:5E:C0:23:71:7A",
          sip_username: "1000_d1", sip_password: "••••••••", is_online: true, is_active: true, online: true,
          label: "Masa Telefonu 1", network_mode: "lan", ip: "10.20.4.112", ip_address: "10.20.4.112",
          user_agent: "Yealink SIP-T46U 108.86.0.130", codecs: ["g722", "alaw", "ulaw"],
          blf_keys: [
            { key: 1, type: "line", value: "1000", label: "Anıl ACAR" },
            { key: 2, type: "blf", value: "1001", label: "Ahmet Yılmaz" },
            { key: 3, type: "blf", value: "1002", label: "Zeynep Kaya" },
          ],
        },
      ],
    },
    { id: "u1001", username: "ahmet.yilmaz", name: "Ahmet Yılmaz", full_name: "Ahmet Yılmaz", email: "ahmet@nornia.com.tr", extension: "1001", role: "agent", status: "active", is_active: true, is_online: true, is_registered: true, ip_address: "10.20.4.21", agent_status: "available", department: "Satış", location: "İstanbul Merkez", sip_devices: [] },
    { id: "u1002", username: "zeynep.kaya", name: "Zeynep Kaya", full_name: "Zeynep Kaya", email: "zeynep@nornia.com.tr", extension: "1002", role: "agent", status: "active", is_active: true, is_online: true, is_registered: true, ip_address: "10.20.4.24", agent_status: "on_call", department: "Destek", location: "İstanbul Merkez", sip_devices: [] },
    { id: "u1003", username: "burak.sahin", name: "Burak Şahin", full_name: "Burak Şahin", email: "burak@nornia.com.tr", extension: "1003", role: "supervisor", status: "active", is_active: true, is_online: true, is_registered: true, ip_address: "10.20.4.30", agent_status: "available", department: "Operasyon", location: "Ankara Şube", sip_devices: [] },
    { id: "u1004", username: "elif.aydin", name: "Elif Aydın", full_name: "Elif Aydın", email: "elif@nornia.com.tr", extension: "1004", role: "agent", status: "active", is_active: true, is_online: false, is_registered: false, ip_address: "", agent_status: "offline", department: "Destek", location: "İzmir Şube", sip_devices: [] },
  ];

  const roles = [
    { id: "admin", name: "Sistem Yöneticisi", description: "Tüm santral, AI, rapor ve sistem ayarlarına tam yetki.", is_system: true, permissions: ["*"], user_count: 1 },
    { id: "supervisor", name: "Çağrı Merkezi Süpervizörü", description: "Canlı izleme, Whisper/Barge, kalite triyaj ve ekip raporları.", is_system: false, permissions: ["dashboard:access", "wallboard:access", "realtime_calls:access", "qa_triage:access", "reports:access", "call_panel:access"], user_count: 1 },
    { id: "agent", name: "Müşteri Temsilcisi", description: "Temsilci Çağrı Paneli, Web Telefon ve Ortak Gelen Kutusu.", is_system: false, permissions: ["call_panel:access", "omnichannel:access"], user_count: 3 },
  ];

  const aiAgents = [
    {
      id: "ai-sales-1", name: "Selin — Kurumsal Satış & Randevu Asistanı", extension: "2900",
      is_active: true, status: "active", role: "Satış & Randevu", language: "tr",
      voice: "Aoede", model: "gemini-2.5-flash-native-audio-latest",
      system_prompt: "Nazik, kurumsal ve çözüm odaklı müşteri temsilcisi.",
      greeting: "Merhaba, Nornia Kurumsal İletişim Merkezi'ne hoş geldiniz. Size nasıl yardımcı olabilirim?",
      scenario_flow: { nodes: [{ id: "n1", type: "greeting", label: "Karşılama", x: 80, y: 120 }], edges: [] },
    },
    {
      id: "ai-support-2", name: "Eren — 7/24 Teknik Destek & Arıza Asistanı", extension: "2901",
      is_active: true, status: "active", role: "Teknik Destek", language: "tr",
      voice: "Puck", model: "gemini-2.5-flash-native-audio-latest",
      system_prompt: "Teknik sorunları hızlıca sınıflandır ve kayıt aç.",
      greeting: "Merhaba, teknik destek hattına hoş geldiniz.",
      scenario_flow: { nodes: [], edges: [] },
    },
  ];

  const queues = [
    { id: "q-2000", name: "Kurumsal Satış", extension: "2000", strategy: "ringall", timeout: 20, members: ["1001", "1002"], is_active: true },
    { id: "q-2001", name: "Teknik Destek", extension: "2001", strategy: "rrmemory", timeout: 25, members: ["1002", "1004"], is_active: true },
  ];

  const trunks = [
    { id: 1, name: "Ikon Telekom (0850 360 73 90)", trunk_name: "Ikon Telekom", host: "sip.ikontelekom.com.tr", port: 5060, transport: "udp", username: "908503607390", caller_id: "908503607390", is_active: true, registration_status: "Registered", vlan_routing_enabled: true, transit_trunk_enabled: true },
    { id: 2, name: "Yedek Operatör SIP Trunk", trunk_name: "Yedek Trunk", host: "sip.netgsm.com.tr", port: 5060, transport: "udp", username: "908503607391", caller_id: "908503607391", is_active: true, registration_status: "Registered" },
  ];

  const conferences = [
    { id: "conf-8000", room_number: "8000", name: "Haftalık Yönetim Toplantısı", pin: "2026", admin_pin: "9900", max_members: 25, record: true, is_active: true, participants: ["1000", "1003"] },
    { id: "conf-8001", room_number: "8001", name: "Müşteri Demo Odası", pin: "", admin_pin: "4411", max_members: 10, record: false, is_active: true, participants: ["1001"] },
  ];

  const speedDials = [
    { id: "sd-1", code: "100", short_code: "100", number: "08503607390", target_number: "08503607390", description: "Merkez Santral Hattı", name: "Merkez Santral Hattı" },
    { id: "sd-2", code: "101", short_code: "101", number: "05325551234", target_number: "05325551234", description: "Acil Teknik Nöbetçi", name: "Acil Teknik Nöbetçi" },
  ];

  const blacklist = [
    { id: "bl-1", value: "05559998877", number: "05559998877", type: "phone", reason: "Spam / Otomatik robot arama", created_at: minsAgo(480) },
    { id: "bl-2", value: "02129990011", number: "02129990011", type: "phone", reason: "Tekrarlayan suistimal çağrısı", created_at: minsAgo(1440) },
  ];

  const blockWords = [
    { id: "bw-1", word: "hakaret_ornek", severity: "high", action: "warn_and_flag", created_at: minsAgo(720) },
    { id: "bw-2", word: "rakip_fiyat_sizdirma", severity: "medium", action: "flag", created_at: minsAgo(2400) },
  ];

  const dialerCampaigns = [
    { id: "camp-1", name: "Aralık Yenileme Hatırlatma Kampanyası", status: "paused", mode: "progressive", trunk_id: 1, target_type: "ai_agent", target_id: "ai-sales-1", total_leads: 240, dialed_leads: 118, answered_leads: 89, concurrency: 5, start_hour: "09:00", end_hour: "18:00" },
  ];

  const eventLogs = [
    { id: 1, timestamp: minsAgo(5), user: "Anıl ACAR", username: "anil.acar", action: "SETTINGS_UPDATE", category: "settings", module: "Sistem Ayarları", ip_address: "10.20.4.18", details: "NAT ve Dış IP ayarları güncellendi.", status: "success" },
    { id: 2, timestamp: minsAgo(18), user: "Burak Şahin", username: "burak.sahin", action: "CALL_WHISPER", category: "supervisor", module: "Canlı Çağrı İzleme", ip_address: "10.20.4.30", details: "Dahili 1002 aktif görüşmesine sufle (Whisper) bağlantısı.", status: "success" },
    { id: 3, timestamp: minsAgo(42), user: "Anıl ACAR", username: "anil.acar", action: "USER_LOGIN", category: "auth", module: "Oturum", ip_address: "10.20.4.18", details: "Web arayüzüne 2FA doğrulama ile giriş yapıldı.", status: "success" },
  ];

  const breaks = [
    { id: "brk-1", name: "Yemek Molası", max_duration_minutes: 60, max_daily_count: 1, icon: "utensils", is_active: true },
    { id: "brk-2", name: "İhtiyaç / Çay Molası", max_duration_minutes: 15, max_daily_count: 3, icon: "coffee", is_active: true },
    { id: "brk-3", name: "Eğitim & Koçluk", max_duration_minutes: 30, max_daily_count: 2, icon: "book", is_active: true },
  ];

  const autoprovisionDevices = [
    {
      id: "ap-1", mac: "80:5E:C0:23:71:7A", brand: "Yealink", model: "T46U",
      extension: "1000", assigned_user: "u1000", assigned_extension: "1000", assigned_user_name: "Anıl ACAR",
      ip: "10.20.4.112", ip_address: "10.20.4.112", network_mode: "lan", online: true, status: "online",
      sip_username: "1000_d1", user_agent: "Yealink SIP-T46U 108.86.0.130", last_provisioned: minsAgo(35),
      blf_keys: [{ key: 1, type: "line", value: "1000", label: "Anıl ACAR" }, { key: 2, type: "blf", value: "1001", label: "Ahmet Yılmaz" }],
    },
    {
      id: "ap-2", mac: "00:A3:8E:4B:19:C2", brand: "Cisco", model: "CP-8845",
      extension: "1001", assigned_user: "u1001", assigned_extension: "1001", assigned_user_name: "Ahmet Yılmaz",
      ip: "185.122.44.90", ip_address: "185.122.44.90", network_mode: "wan", online: true, status: "online",
      sip_username: "1001_d1", user_agent: "Cisco-CP8845/14.2.1", last_provisioned: minsAgo(120),
      blf_keys: [],
    },
  ];

  const systemOverview = {
    device: {
      device_name: "Nornia Kurumsal AI Santral", hostname: "nornia-pbx-prod", product_model: "Nornia Enterprise AI PBX",
      hardware_id: "HW-94F2-C81A", os_name: "Ubuntu 24.04.2 LTS", firmware_version: "v3.15.56",
      uptime_formatted: "14 gün 6 sa 22 dk", max_extensions: 50, used_extensions: 5,
      max_concurrent_calls: 20, tolerance_concurrent_calls: 5, used_concurrent_calls: 3,
    },
    network: {
      nornia_fqdn: "app.nornia.com.tr", ras_connected: true,
      lan: { interface: "eth0", ip: "172.20.5.252", netmask: "255.255.255.0", gateway: "172.20.5.1", dns1: "8.8.8.8", dns2: "1.1.1.1" },
      wan: { interface: "wg0", ip: "185.122.44.90", public_ip: "185.122.44.90", tunnel_status: "Bağlı (Aktif)" },
      nat: { enabled: true, extern_ip: "185.122.44.90", local_nets: ["172.20.5.0/24"] },
    },
    network_quality: { rtt_ms: 14, jitter_ms: 1.2, packet_loss_pct: 0, mos: 4.4 },
    license: { valid: true, is_unlimited: false, plan_tier: "enterprise", plan_label: "Enterprise", days_left: 342, used_users: 5, max_users: 50, used_channels: 3, max_concurrent_calls: 20, tolerance_concurrent_calls: 5 },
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
        if (url.startsWith("/api/settings/version") || url.startsWith("/api/version")) {
          return send({
            version: "v3.15.56", current_version: "v3.15.56", commit_hash: "5bf618ec", release_date: "9 Aralık 2026",
            changelog: [
              { version: "v3.15.56", date: "2026-12-09", title: "Üst Bar İkaz İkonu, Ekran İzleme & Santral Panosu", changes: ["Web Telefon sistem uyarısı üst bar soluna alındı.", "Santral Panosu lisans kota ve Dış IP göstergeleri eklendi."] },
              { version: "v3.15.40", date: "2026-12-02", title: "AI Kalite Triyaj & Merkezi Firmware Yönetimi", changes: ["AI Kalite Triyaj merkezi eklendi.", "IP telefon toplu firmware dağıtım modülü eklendi."] },
            ],
          });
        }
        if (url.startsWith("/api/system/update/check")) return send({ update_available: false, current_version: "v3.15.56" });
        if (url.startsWith("/api/system/overview") || url.startsWith("/api/system/info")) return send(systemOverview);
        if (url.startsWith("/api/system/stats")) return send({ cpu_percent: 24, memory_percent: 38, disk_percent: 54, cpu: 24, ram: 38, disk: 54 });
        if (url.startsWith("/api/system/logs")) return send({ logs: eventLogs, items: eventLogs, total: eventLogs.length });
        if (url.startsWith("/api/settings/license/status")) {
          return send({
            status: "active", valid: true, plan: "enterprise", plan_label: "Enterprise", is_unlimited: false, days_left: 342,
            hardware_id: "HW-94F2-C81A", license_key: "AIDA-NORNIA-20271231-94F2C81A-••••", expiry_date: "2027-12-31",
            features: ["*"], limits: { max_users: 50, users: 50, max_concurrent_calls: 20, max_channels: 20, tolerance_concurrent_calls: 5 },
          });
        }
        if (url.startsWith("/api/settings/theme")) return send({ theme_color: THEME_COLOR, ui_template: UI_TEMPLATE, mode: "light" });
        if (url.startsWith("/api/settings/roles")) return send(roles);
        if (url.startsWith("/api/settings/breaks")) return send(breaks);
        if (url.startsWith("/api/settings/users")) return send(users);
        if (url.startsWith("/api/settings/ai-agents") && url.includes("/scenario")) return send({ nodes: [], edges: [] });
        if (url.startsWith("/api/settings/ai-agents")) return send(aiAgents);
        if (url.startsWith("/api/settings/queues")) return send(queues);
        if (url.startsWith("/api/settings/trunks/status")) return send({ "1": "registered", "2": "registered" });
        if (url.startsWith("/api/settings/trunks")) return send(trunks);
        if (url.startsWith("/api/settings/conferences")) return send(conferences);
        if (url.startsWith("/api/settings/speed_dials")) return send(speedDials);
        if (url.startsWith("/api/settings/dialer/campaigns")) return send(dialerCampaigns);
        if (url.startsWith("/api/settings/locations")) return send([{ id: "loc-1", name: "İstanbul Merkez" }, { id: "loc-2", name: "Ankara Şube" }]);
        if (url.startsWith("/api/settings/departments")) return send([{ id: "dep-1", name: "Satış" }, { id: "dep-2", name: "Teknik Destek" }, { id: "dep-3", name: "Yönetim" }]);
        if (url.startsWith("/api/settings/subscriber_groups")) return send([{ id: "sg-1", name: "Yönetim Grubu", members: ["1000", "1003"] }]);
        if (url.startsWith("/api/settings/call_pickup_groups")) return send([{ id: "pg-1", name: "Satış Toplama Grubu", members: ["1001", "1002"] }]);
        if (url.startsWith("/api/settings/outbound_rules")) return send([{ id: "or-1", name: "Standart GSM & Sabit Hat", pattern: "0XXXXXXXXXX", trunk_id: 1 }]);
        if (url.startsWith("/api/settings/bulk-config/metadata")) {
          return send({
            history: [
              { id: "bh-1", timestamp: minsAgo(180), actor: "Anıl ACAR", target_type: "users", affected_count: 12, summary: "Ses kaydı & ACW süresi toplu güncellendi", can_undo: true },
              { id: "bh-2", timestamp: minsAgo(1440), actor: "Anıl ACAR", target_type: "queues", affected_count: 4, summary: "Kuyruk RONA eşiği 20 sn olarak uygulandı", can_undo: false },
            ],
          });
        }
        if (url.startsWith("/api/tenants") || url.startsWith("/api/settings/tenants")) {
          return send([
            { id: "tenant-default", code: "NORNIA", name: "Nornia Teknoloji A.Ş.", company_name: "Nornia Teknoloji A.Ş.", status: "active", plan: "enterprise", max_users: 50, max_concurrent_calls: 20, expiry_date: "2027-12-31" },
          ]);
        }
        if (url.startsWith("/api/blacklist")) return send(blacklist);
        if (url.startsWith("/api/block-words")) return send(blockWords);
        if (url.startsWith("/api/contacts")) {
          return send([
            { id: "c1", name: "Mert Arslan", full_name: "Mert Arslan", first_name: "Mert", last_name: "Arslan", phone: "05325551234", phone_number: "05325551234", email: "mert@anadolulojistik.com.tr" },
            { id: "c2", name: "Deniz Çelik", full_name: "Deniz Çelik", first_name: "Deniz", last_name: "Çelik", phone: "05334128890", phone_number: "05334128890", email: "deniz@egemedikal.com.tr" },
          ]);
        }
        if (url.startsWith("/api/agent/speed-dials") || url.startsWith("/api/speed-dials")) return send(speedDials);
        if (url.startsWith("/api/agent/status")) return send({ status: "available", logged_in: true, session_active: true, extension: "1000", queues: ["2000", "2001"], break_type: null });
        if (url.startsWith("/api/agent/directory") || url.startsWith("/api/directory")) return send(users.map((u) => ({ ...u, type: "user" })));

        // AutoProvision + Inspect + Logs + Scan
        if (url.startsWith("/api/settings/autoprovision/logs")) {
          return send([
            { id: 1, timestamp: minsAgo(12), mac: "80:5E:C0:23:71:7A", ip: "10.20.4.112", model: "Yealink T46U", status: 200, file: "805ec023717a.cfg" },
            { id: 2, timestamp: minsAgo(48), mac: "00:A3:8E:4B:19:C2", ip: "185.122.44.90", model: "Cisco CP-8845", status: 200, file: "SEP00A38E4B19C2.cnf.xml" },
          ]);
        }
        if (url.startsWith("/api/settings/autoprovision/scan")) {
          return send({
            discovered: [
              { mac: "80:5E:C0:99:11:22", ip: "10.20.4.145", vendor: "Yealink", model: "T42S", status: "unassigned" },
              { mac: "0C:38:3E:44:55:66", ip: "10.20.4.146", vendor: "Fanvil", model: "X4U", status: "unassigned" },
            ],
          });
        }
        if (url.startsWith("/api/settings/autoprovision/inspect")) {
          return send({
            mac: "80:5E:C0:23:71:7A", brand: "Yealink", model: "T46U", extension: "1000", user_name: "Anıl ACAR",
            online: true, ip: "10.20.4.112", user_agent: "Yealink SIP-T46U 108.86.0.130", rtt_ms: 4.2,
            pjsip: { endpoint: "1000_d1", state: "Avail", contact_uri: "sip:1000_d1@10.20.4.112:5060", transport: "transport-udp", qualify_rtt: "4.2 ms" },
            codecs: ["g722", "alaw", "ulaw"], dtmf_mode: "rfc4733", blf_keys: autoprovisionDevices[0].blf_keys,
          });
        }
        if (url.startsWith("/api/settings/autoprovision_templates")) {
          return send([{ id: "tpl-yealink", name: "Yealink Kurumsal T4x Şablonu", brand: "Yealink", model: "T46U", is_default: true, content: "#!version:1.0.0.1\nlang.gui = Turkish\nlocal_time.time_zone = +3\n" }]);
        }
        if (url.startsWith("/api/settings/autoprovision/network")) {
          return send({ token: "PROV_TOKEN_DEMO", lan_prov_url: "http://172.20.5.252:8000/api/prov/<TOKEN>/lan/", wan_prov_url: "https://app.nornia.com.tr/api/prov/<TOKEN>/wan/" });
        }
        if (url.startsWith("/api/settings/autoprovision")) {
          return send({ devices: autoprovisionDevices, model_catalog: [{ brand: "Yealink", models: ["T46U", "T42S"] }, { brand: "Cisco", models: ["CP-8845"] }] });
        }

        // Settings subpanels
        if (url.startsWith("/api/settings/network")) {
          return send({
            interfaces: [{ name: "eth0", mode: "static", primary_cidr: "172.20.5.252/24", gateway: "172.20.5.1", mac: "00:50:56:9A:21:44", up: true }],
            dns_servers: ["8.8.8.8", "1.1.1.1"], hosts_entries: [{ ip: "127.0.0.1", hostnames: "localhost nornia-pbx" }],
            static_routes: [{ destination: "10.50.0.0/16", gateway: "172.20.5.1", interface: "eth0", metric: 100 }],
            backups: [{ id: "net-bak-1", filename: "01-netcfg-20261209.yaml", created_at: minsAgo(120), size_bytes: 1024 }],
          });
        }
        if (url.startsWith("/api/settings/nat")) return send({ enabled: true, extern_ip: "185.122.44.90", local_nets: ["172.20.5.0/24", "10.20.0.0/16"] });
        if (url.startsWith("/api/settings/recording-retention") || url.startsWith("/api/settings/storage")) {
          return send({
            retention_days: 180, auto_cleanup: true, external_storage_enabled: true, protocol: "smb",
            smb_host: "10.20.5.50", smb_share: "nornia-recordings", mount_path: "/mnt/nas/ai-recordings",
            disk_used_gb: 142.4, disk_total_gb: 500, total_files: 18420,
          });
        }
        if (url.startsWith("/api/settings/channels")) {
          return send({
            whatsapp_enabled: true, whatsapp_verify_token: "ai_pbx_whatsapp_verify_token_secure",
            whatsapp_accounts: [{ id: "wa-1", label: "Kurumsal Satış Hattı", phone: "+90 850 360 73 90", phone_number_id: "1391907340666153", persona: "satis", active: true }],
          });
        }
        if (url.startsWith("/api/settings/canned-responses")) {
          return send([
            { id: "cr-1", shortcut: "/merhaba", title: "Karşılama Mesajı", content: "Merhaba, Nornia Destek Ekibi'ne hoş geldiniz. Size nasıl yardımcı olabilirim?", category: "Genel" },
            { id: "cr-2", shortcut: "/fiyat", title: "Kurumsal Teklif Bilgisi", content: "Kurumsal paketlerimiz hakkında detaylı bilgi ve demo talebiniz için ekibimiz sizinle iletişime geçecektir.", category: "Satış" },
          ]);
        }
        if (url.startsWith("/api/settings/restore-points")) {
          return send({ items: [{ id: "rp-1", name: "Aralık Sürüm Güncellemesi Öncesi", created_at: minsAgo(360), size_mb: 14.2, type: "manual" }] });
        }
        if (url.startsWith("/api/settings/backup")) {
          return send({ backups: [{ id: "bk-1", filename: "nornia-full-2026-12-09.tar.gz", created_at: minsAgo(480), size_mb: 68.4 }], schedule: { enabled: true, cron: "0 3 * * *" } });
        }
        if (url.startsWith("/api/security/")) {
          return send({
            fail2ban_active: true, ufw_active: true, collective_shield_active: true,
            banned_ips: [{ ip: "185.220.101.44", jail: "asterisk", reason: "SIP Brute Force (50+ başarısız REGISTER)", banned_at: minsAgo(25) }],
            whitelist: [{ ip: "10.20.0.0/16", note: "Merkez Ofis LAN Bloğu" }, { ip: "185.122.44.90", note: "Kurumsal Statik Çıkış IP" }],
            geoip: { enabled: true, mode: "allow", countries: ["TR", "DE", "GB", "NL"] },
          });
        }
        if (url.startsWith("/api/budgets") || url.startsWith("/api/api-budgets")) {
          return send({
            monthly_limit_usd: 150, current_spend_usd: 42.8, alert_threshold_pct: 80,
            providers: [
              { id: "gemini", name: "Google Gemini Live (STT / TTS / LLM)", spend_usd: 34.2, limit_usd: 100, balance_usd: 65.8, threshold_pct: 80 },
              { id: "elevenlabs", name: "ElevenLabs Premium TTS", spend_usd: 8.6, limit_usd: 50, balance_usd: 41.4, threshold_pct: 85 },
            ],
          });
        }
        if (url.startsWith("/api/omnichannel/sessions") || url.startsWith("/api/chat/sessions")) {
          return send([
            { id: "s1", channel: "whatsapp", customer_name: "Mert Arslan", customer_phone: "+90 532 555 12 34", last_message: "Kurumsal santral teklifi hakkında bilgi alabilir miyim?", unread_count: 2, status: "open", assigned_agent: "ai", updated_at: minsAgo(3) },
          ]);
        }
        if (url.startsWith("/api/reports/")) {
          return send({
            summary: {
              total_calls: 1284, answered: 1218, missed: 66, sla_pct: 94.2, fcr_pct: 86.4, avg_mos: 4.38,
              avg_talk_sec: 174, avg_wait_sec: 11, avg_csat: 4.7, total_responses: 312,
              total_minutes: 4280, quota_minutes: 10000, remaining_minutes: 5720,
              total_transfers: 94, total_holds: 142, total_blocked: 18, total_voicemails: 24,
              total_conferences: 16, total_forwarded: 52, total_audits: 29,
            },
            items: [], rows: [], queues: [], agents: [], data: [], daily_volume: [], weekly_volume: [], buckets: [], calls: [],
            trunks: [{ name: "Ikon Telekom", peak_channels: 14, max_channels: 20, minutes_used: 3420, quota_minutes: 10000 }],
          });
        }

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
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message));
          else res(msg.result);
        }
      });
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const res = await this.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
    return res.result?.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

async function waitForChrome() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome CDP timeout");
}

async function shot(cdp, relPath) {
  await sleep(350);
  const check = await cdp.eval(`(() => {
    const txt = (document.body?.innerText || '').slice(0, 400);
    if (txt.includes('Uygulama Çalışma Zamanı Hatası')) return 'CRASH:' + txt.replace(/\\s+/g, ' ').slice(0, 140);
    return 'OK';
  })()`);
  if (check && check.startsWith('CRASH:')) {
    console.log(`  [CRASH!] ${relPath} -> ${check}`);
  }
  const abs = path.join(OUT_ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 90, fromSurface: true });
  fs.writeFileSync(abs, Buffer.from(data, "base64"));
  console.log(`  [OK] ${relPath} (${Math.round(Buffer.from(data, "base64").length / 1024)} KB)`);
}

async function go(cdp, urlPath, waitMs = 1700) {
  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PROXY_PORT}${urlPath}` });
  await sleep(waitMs);
  await cdp.eval(`(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.setAttribute("data-ui-template", ${JSON.stringify(UI_TEMPLATE)});
    document.documentElement.style.setProperty("--color-primary", ${JSON.stringify(THEME_COLOR)});
  })()`);
  await sleep(250);
}

async function clickText(cdp, textMatch, scope = "main", exact = false) {
  return await cdp.eval(`(() => {
    const root = document.querySelector(${JSON.stringify(scope)}) || document.body;
    const btns = Array.from(root.querySelectorAll('button, a, [role="button"], [role="tab"]')).filter(b => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !b.disabled;
    });
    const t = ${JSON.stringify(textMatch)}.toLowerCase();
    const b = ${exact ? "btns.find(x => (x.innerText||'').trim().toLowerCase() === t)" : "btns.find(x => (x.innerText||'').trim().toLowerCase() === t) || btns.find(x => (x.getAttribute('title')||'').trim().toLowerCase() === t) || btns.find(x => (x.innerText||'').trim().toLowerCase().includes(t)) || btns.find(x => (x.getAttribute('title')||'').trim().toLowerCase().includes(t))"};
    if (!b) return "NOT_FOUND:" + t;
    b.scrollIntoView({ block: "center" });
    b.click();
    return "OK:" + (b.innerText || b.getAttribute("title") || "").trim().replace(/\\s+/g, " ").slice(0, 60);
  })()`);
}

async function main() {
  const nextProc = startNextServer();
  const proxyServer = await startMockProxy();
  let chrome = null;
  const userDataDir = `/tmp/nornia_audit_fix_${Date.now()}`;

  try {
    await waitForHttp(`http://127.0.0.1:${NEXT_PORT}/`);
    chrome = spawn(CHROME, [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      "--window-size=1600,1000",
      "--disable-gpu",
      "--no-sandbox",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ], { stdio: "ignore" });

    const wsUrl = await waitForChrome();
    const cdp = new CDP(wsUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });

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
        localStorage.setItem("aida_ui_motion", "off");
        localStorage.setItem("aida_cached_user_profile", JSON.stringify({
          id: "u1000", username: "anil.acar", name: "Anıl ACAR", full_name: "Anıl ACAR",
          first_name: "Anıl", last_name: "ACAR", email: "anl.acr@gmail.com",
          role: "admin", extension: "1000", permissions: ["*"]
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

    // =========================================================================
    // BATCH 1: 25 Broken Reports (Direct Turkish URL slugs)
    // =========================================================================
    console.log("\n=== BATCH 1: 25 Reports ===");
    const REPORTS = [
      ["reports/rapor-aktarma-bekletme.jpg", "aktarma-ve-bekletme-raporu"],
      ["reports/rapor-anket-csat.jpg", "anket-raporlari"],
      ["reports/rapor-departman-toplama.jpg", "departman-ve-cagri-toplama-raporu"],
      ["reports/rapor-did.jpg", "did-raporu"],
      ["reports/rapor-engellenen-ihlal.jpg", "engellenen-cagri-ve-ihlal-raporu"],
      ["reports/rapor-fcr.jpg", "ilk-aramada-cozum-fcr-raporu"],
      ["reports/rapor-hat-kapasite.jpg", "hat-kapasite-raporu"],
      ["reports/rapor-hatali-cagri.jpg", "hatali-ve-eslesmeyen-cagri-raporu"],
      ["reports/rapor-ivr-terk.jpg", "ivr-terk-orani-raporu"],
      ["reports/rapor-kacan-cagri.jpg", "kacan-cagri-analizi-raporu"],
      ["reports/rapor-kampanya-geri-arama.jpg", "kampanya-ve-geri-arama-raporu"],
      ["reports/rapor-konferans-kullanim.jpg", "konferans-odasi-kullanim-raporu"],
      ["reports/rapor-kuyruk-sla.jpg", "kuyruk-sla-ve-hiz-dilimleri"],
      ["reports/rapor-mola-puantaj.jpg", "mola-ve-puantaj-raporu"],
      ["reports/rapor-omnichannel-sla.jpg", "omnichannel-kanal-sla-raporu"],
      ["reports/rapor-operator-dakika.jpg", "operator-dakika-paket-raporu"],
      ["reports/rapor-sesli-posta.jpg", "sesli-posta-voicemail-raporu"],
      ["reports/rapor-sonuc-kodlari.jpg", "cagri-sonuc-kodlari-raporu"],
      ["reports/rapor-supervizor-denetim.jpg", "supervizor-dinleme-mudahale-raporu"],
      ["reports/rapor-tekrar-arayanlar.jpg", "tekrar-eden-arayanlar-raporu"],
      ["reports/rapor-temsilci-kronolojisi.jpg", "temsilci-kronolojisi-raporu"],
      ["reports/rapor-temsilci-performans.jpg", "temsilci-performans-kpi-raporu"],
      ["reports/rapor-voip-kalite-mos.jpg", "voip-ses-kalitesi-mos-raporu"],
      ["reports/rapor-yogunluk.jpg", "yogunluk-raporu"],
      ["reports/rapor-yonlendirme-gsm.jpg", "yonlendirme-ve-gsm-raporu"],
    ];
    for (const [rel, slug] of REPORTS) {
      await go(cdp, `/?tab=${slug}`, 1600);
      await shot(cdp, rel);
    }

    // =========================================================================
    // BATCH 2: All 32 Broken Settings Sub-Tabs + Modals/Toggles inside Settings
    // =========================================================================
    console.log("\n=== BATCH 2: Settings Sub-Tabs ===");
    const SETTINGS_TABS = [
      ["tabs/settings/02-sunucu-ag.jpg", "sunucu-ag-ayarlari"],
      ["tabs/settings/03-nornia-connect.jpg", "nornia-connect"],
      ["tabs/settings/04-cok-subeli.jpg", "cok-subeli-santral"],
      ["tabs/settings/05-web-ssh.jpg", "sunucu-web-ssh-terminali"],
      ["tabs/settings/06-nat.jpg", "nat-ayarlari"],
      ["tabs/settings/07-numara-plani.jpg", "numara-plani"],
      ["tabs/settings/08-otoprovizyon-sablon.jpg", "otoprovizyon-sablonlari"],
      ["tabs/settings/09-ssl.jpg", "ssl-sertifikalari"],
      ["tabs/settings/10-roller.jpg", "rol-ve-yetkiler"],
      ["tabs/settings/11-kvkk.jpg", "kvkk-gizlilik-onayi"],
      ["tabs/settings/12-active-directory.jpg", "active-directory-ldap"],
      ["tabs/settings/13-lokasyon-departman.jpg", "lokasyon-ve-departmanlar"],
      ["tabs/settings/14-mola-tanimlari.jpg", "mola-tanimlari"],
      ["tabs/settings/15-musteri-tenant.jpg", "musteri-lisanslari"],
      ["tabs/settings/16-lisans-key.jpg", "lisans-ve-anahtar"],
      ["tabs/settings/18-ai-task-routing.jpg", "ai-gorev-yonlendirme"],
      ["tabs/settings/19-qa.jpg", "cagri-kalite-kontrol"],
      ["tabs/settings/20-dil-algilama.jpg", "otomatik-dil-algilama"],
      ["tabs/settings/21-duygu.jpg", "dinamik-duygu-yonetimi"],
      ["tabs/settings/22-ai-fisildama.jpg", "ai-fisildama-yonetimi"],
      ["tabs/settings/23-biyometrik-ses.jpg", "biyometrik-ses-analizi"],
      ["tabs/settings/24-roi.jpg", "roi-rapor-ayarlari"],
      ["tabs/settings/26-hazir-crm.jpg", "hazir-crm-entegrasyonlari"],
      ["tabs/settings/27-hizli-cevaplar.jpg", "hizli-cevaplar"],
      ["tabs/settings/28-evrensel-api.jpg", "evrensel-api-sihirbazi"],
      ["tabs/settings/29-dis-api.jpg", "dis-api-ve-anahtar-yonetimi"],
      ["tabs/settings/30-email-bildirim.jpg", "email-bildirimleri"],
      ["tabs/settings/32-sistem-yedekleme.jpg", "sistem-yedekleme"],
      ["tabs/settings/33-geri-yukleme.jpg", "geri-yukleme-noktasi"],
      ["tabs/settings/34-kayit-saklama.jpg", "kayit-ve-saklama-sistemi"],
      ["tabs/settings/35-sistem-versiyonu.jpg", "sistem-versiyonu"],
    ];
    for (const [rel, sub] of SETTINGS_TABS) {
      await go(cdp, `/?tab=ayarlar&subtab=${sub}`, 1700);
      await shot(cdp, rel);
      if (sub === "rol-ve-yetkiler") {
        await shot(cdp, "40-settings-roles.jpg");
        // Also capture Role Edit modal!
        const rRole = await clickText(cdp, "Düzenle", "main");
        console.log("   Role Edit:", rRole);
        await sleep(700);
        await shot(cdp, "tabs/deep/role-edit-modal.jpg");
      }
      if (sub === "kayit-ve-saklama-sistemi") {
        await shot(cdp, "44-settings-retention.jpg");
        await shot(cdp, "tabs/toggled/storage-external-smb-expanded.jpg");
      }
      if (sub === "otoprovizyon-sablonlari") {
        const rTpl = await cdp.eval(`(() => {
          const btn = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').includes('Şablon') || (b.innerText||'').includes('Düzenle') || (b.innerText||'').includes('Kopyala'));
          if (btn) { btn.click(); return "OK"; }
          const plus = Array.from(document.querySelectorAll('main button')).find(b => b.className.includes('h-8 w-8'));
          if (plus) { plus.click(); return "OK_PLUS"; }
          return "NONE";
        })()`);
        console.log("   Autoprov Template Edit:", rTpl);
        await sleep(700);
        await shot(cdp, "tabs/toggled/autoprov-template-edit.jpg");
      }
    }

    // Channel WA account modal
    await go(cdp, "/?tab=ayarlar&subtab=kanal-ayarlari", 1600);
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('hat') || (b.getAttribute('title')||'').toLowerCase().includes('whatsapp') || (b.innerText||'').toLowerCase().includes('yeni hat'));
      if (btn) btn.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/deep/channel-wa-account-modal.jpg");

    // =========================================================================
    // BATCH 3: Bulk Config + Main Screens + Crash Modals
    // =========================================================================
    console.log("\n=== BATCH 3: Bulk Config & Main Lists ===");
    await go(cdp, "/?tab=toplu-konfigurasyon", 1800);
    await shot(cdp, "19-bulk-config.jpg");
    await shot(cdp, "tabs/modals/bulk-users.jpg");
    console.log("   Bulk Queues:", await clickText(cdp, "ACD", "main"));
    await sleep(600);
    await shot(cdp, "tabs/modals/bulk-queues.jpg");
    console.log("   Bulk Outbound:", await clickText(cdp, "Giden Arama", "main"));
    await sleep(600);
    await shot(cdp, "tabs/modals/bulk-outbound.jpg");
    console.log("   Bulk Subgroups:", await clickText(cdp, "Abone Grubu", "main"));
    await sleep(600);
    await shot(cdp, "tabs/modals/bulk-subgroups.jpg");
    console.log("   Bulk History:", await clickText(cdp, "Geçmiş", "main"));
    await sleep(600);
    await shot(cdp, "tabs/deep/bulk-history-drawer.jpg");

    // Conferences & Conference Edit
    await go(cdp, "/?tab=konferans-odalari", 1600);
    await shot(cdp, "22-conferences.jpg");
    await cdp.eval(`(() => {
      const plus = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('konferans') || (b.getAttribute('title')||'').toLowerCase().includes('yeni') || b.className.includes('h-8 w-8'));
      if (plus) plus.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/modals/conference-edit.jpg");

    // Speed Dial
    await go(cdp, "/?tab=hizli-arama", 1500);
    await shot(cdp, "23-speed-dial.jpg");

    // Blacklist & Word Modal
    await go(cdp, "/?tab=karaliste", 1600);
    await shot(cdp, "24-blacklist.jpg");
    console.log("   Blacklist Words tab:", await clickText(cdp, "Yasaklı Kelime", "main"));
    await sleep(600);
    await cdp.eval(`(() => {
      const plus = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('kelime') || (b.getAttribute('title')||'').toLowerCase().includes('ekle') || b.className.includes('h-8 w-8'));
      if (plus) plus.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/deep/blacklist-word-modal.jpg");

    // Event Logs
    await go(cdp, "/?tab=olay-gunlukleri", 1600);
    await shot(cdp, "45-event-logs.jpg");

    // Dialer Upload Modal
    await go(cdp, "/?tab=dis-arama-dialer", 1600);
    console.log("   Dialer Upload:", await clickText(cdp, "Liste Yükle", "main"));
    await sleep(700);
    await shot(cdp, "tabs/deep/dialer-upload-modal.jpg");

    // AI Agents + Scenario Assistant
    await go(cdp, "/?tab=yapay-zeka-temsilcileri", 1600);
    await shot(cdp, "08-ai-agents.jpg");
    console.log("   Open AI Agent:", await clickText(cdp, "Düzenle", "main"));
    await sleep(900);
    console.log("   Open Visual Scenario:", await clickText(cdp, "Görsel Senaryo", "main"));
    await sleep(900);
    console.log("   Open AI Scenario Assistant:", await clickText(cdp, "AI ile Otomatik", "body"));
    await sleep(800);
    await shot(cdp, "tabs/deep/ai-scenario-assistant.jpg");

    // =========================================================================
    // BATCH 4: Users, AutoProvision, Budgets, Omni, Security, Trunk, Profile, Call Panel
    // =========================================================================
    console.log("\n=== BATCH 4: Deep Modals & Subtabs ===");
    await go(cdp, "/?tab=kullanicilar", 1700);
    await shot(cdp, "11-users.jpg");
    // Open Edit modal for Anıl ACAR (real existing user -> shows all tabs including Rapor Filtre & Tenant!)
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('düzenle'));
      if (btn) btn.click();
    })()`);
    await sleep(900);
    console.log("   User Profiller:", await clickText(cdp, "Profiller", "body"));
    await sleep(600);
    await shot(cdp, "tabs/toggled/user-profiller-expanded.jpg");
    console.log("   User Özellikler:", await clickText(cdp, "Özellikler", "body"));
    await sleep(600);
    await shot(cdp, "tabs/toggled/user-ozellikler-expanded.jpg");
    console.log("   User Güvenlik:", await clickText(cdp, "Güvenlik", "body"));
    await sleep(600);
    await shot(cdp, "tabs/toggled/user-guvenlik-2fa-expanded.jpg");
    console.log("   User CTI:", await clickText(cdp, "CTI", "body"));
    await sleep(600);
    await shot(cdp, "tabs/toggled/user-cti-expanded.jpg");
    console.log("   User Rapor Filtre:", await clickText(cdp, "Rapor", "body"));
    await sleep(600);
    await shot(cdp, "tabs/users/10-rapor-filtre.jpg");
    console.log("   User Tenant:", await clickText(cdp, "Müşteri", "body"));
    await sleep(600);
    await shot(cdp, "tabs/users/11-musteri-tenant.jpg");
    console.log("   User SIP:", await clickText(cdp, "SIP", "body"));
    await sleep(600);
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('incele') || (b.innerText||'').toLowerCase().includes('incele'));
      if (btn) btn.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/deep/user-sip-device-inspect.jpg");

    // AutoProvision: Edit, Logs, Scan, Deskphone Inspect (4 tabs)
    await go(cdp, "/?tab=otomatik-kurulum", 1700);
    await shot(cdp, "14-autoprovision.jpg");
    await cdp.eval(`(() => {
      const plus = Array.from(document.querySelectorAll('main button')).find(b => b.className.includes('h-8 w-8'));
      if (plus) plus.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/modals/autoprovision-edit.jpg");
    await go(cdp, "/?tab=otomatik-kurulum", 1400);
    console.log("   Autoprov Logs:", await clickText(cdp, "Log", "main"));
    await sleep(700);
    await shot(cdp, "tabs/deep/autoprov-logs.jpg");
    await go(cdp, "/?tab=otomatik-kurulum", 1400);
    console.log("   Autoprov Scan:", await clickText(cdp, "Tara", "main"));
    await sleep(900);
    await shot(cdp, "tabs/deep/autoprov-scan.jpg");
    await go(cdp, "/?tab=otomatik-kurulum", 1400);
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('incele') || (b.innerText||'').toLowerCase().includes('incele'));
      if (btn) btn.click();
    })()`);
    await sleep(900);
    await shot(cdp, "tabs/deep/deskphone-inspect-overview.jpg");
    console.log("   Inspect BLF:", await clickText(cdp, "BLF", "body"));
    await sleep(500);
    await shot(cdp, "tabs/deep/deskphone-inspect-blf.jpg");
    console.log("   Inspect Ayarlar:", await clickText(cdp, "Ayarlar", "body"));
    await sleep(500);
    await shot(cdp, "tabs/deep/deskphone-inspect-settings.jpg");
    console.log("   Inspect PJSIP:", await clickText(cdp, "PJSIP", "body"));
    await sleep(500);
    await shot(cdp, "tabs/deep/deskphone-inspect-pjsip.jpg");

    // API Budgets: Add Credit + Edit Threshold
    await go(cdp, "/?tab=api-butce-ve-tuketim", 1600);
    console.log("   Budget Add Credit:", await clickText(cdp, "Yükleme", "main"));
    await sleep(700);
    await shot(cdp, "tabs/deep/budget-add-credit.jpg");
    await go(cdp, "/?tab=api-butce-ve-tuketim", 1400);
    console.log("   Budget Edit:", await clickText(cdp, "Düzenle", "main"));
    await sleep(700);
    await shot(cdp, "tabs/deep/budget-edit-threshold.jpg");

    // Omnichannel: Compose + Broadcast
    await go(cdp, "/?tab=coklu-kanal", 1600);
    await cdp.eval(`(() => {
      const plus = Array.from(document.querySelectorAll('main button')).find(b => b.className.includes('h-8 w-8'));
      if (plus) plus.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/deep/omni-compose.jpg");
    console.log("   Omni Broadcast tab:", await clickText(cdp, "Toplu", "body"));
    await sleep(600);
    await shot(cdp, "tabs/deep/omni-broadcast.jpg");

    // Security: Ban Modal + Whitelist Modal
    await go(cdp, "/?tab=guvenlik-kalkani", 1600);
    await cdp.eval(`(() => {
      const plus = Array.from(document.querySelectorAll('main button')).find(b => b.className.includes('h-8 w-8'));
      if (plus) plus.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/deep/security-ban-modal.jpg");
    await go(cdp, "/?tab=guvenlik-kalkani", 1400);
    console.log("   Security Whitelist tab:", await clickText(cdp, "Güvenli IP", "main"));
    await sleep(600);
    await cdp.eval(`(() => {
      const plus = Array.from(document.querySelectorAll('main button')).find(b => b.className.includes('h-8 w-8'));
      if (plus) plus.click();
    })()`);
    await sleep(700);
    await shot(cdp, "tabs/deep/security-whitelist-modal.jpg");

    // Live Dashboard Customize
    await go(cdp, "/?tab=pano", 1600);
    console.log("   Dashboard Customize:", await clickText(cdp, "Panoyu Özelleştir", "main"));
    await sleep(700);
    await shot(cdp, "tabs/deep/live-dashboard-customize.jpg");

    // Trunk VLAN + Transit Expanded
    await go(cdp, "/?tab=dis-hatlar-sip-trunk", 1600);
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('main button')).find(b => (b.getAttribute('title')||'').toLowerCase().includes('düzenle'));
      if (btn) btn.click();
    })()`);
    await sleep(800);
    await cdp.eval(`(() => {
      const modal = document.querySelector('.overflow-y-auto');
      if (modal) modal.scrollTop = modal.scrollHeight;
    })()`);
    await sleep(400);
    await shot(cdp, "tabs/toggled/trunk-vlan-transit-expanded.jpg");

    // Profile -> Canlı İzleme Paneli (Tab 11)
    await go(cdp, "/?tab=pano", 1400);
    await cdp.eval(`(() => {
      const av = Array.from(document.querySelectorAll('header button')).find(b => (b.innerText||'').includes('Anıl ACAR'));
      if (av) av.click();
    })()`);
    await sleep(500);
    console.log("   Open Profile Modal:", await clickText(cdp, "Profil Ayarları", "body"));
    await sleep(800);
    console.log("   Profile Canlı İzleme:", await clickText(cdp, "Canlı İzleme", "body"));
    await sleep(600);
    await shot(cdp, "tabs/profile/11-canli-izleme.jpg");

    // Call Panel -> Hızlı Arama (clean, no rate-limit banner) + Mola Dropdown + Molada Sayaç
    await go(cdp, "/?tab=cagri-merkezi", 1800);
    console.log("   CP Hızlı Arama:", await clickText(cdp, "Hızlı Arama", "main"));
    await sleep(700);
    await shot(cdp, "tabs/call-panel/04-hizli-arama.jpg");

    console.log("   CP Pano:", await clickText(cdp, "Pano", "main", true));
    await sleep(700);
    // Click Mola dropdown if logged in, or click Sistem Girişi Yap first
    await clickText(cdp, "Sistem Girişi Yap", "main");
    await sleep(700);
    console.log("   CP Mola Dropdown:", await clickText(cdp, "Mola", "main"));
    await sleep(600);
    await shot(cdp, "tabs/call-panel/active/01-session-mola-dropdown.jpg");
    console.log("   CP Select Yemek Molası:", await clickText(cdp, "Yemek Molası", "body"));
    await sleep(800);
    await shot(cdp, "tabs/call-panel/active/01b-session-molada-sayac.jpg");

    cdp.close();
    console.log("\n[ALL DONE] Audited defect screenshots recaptured cleanly!");
  } finally {
    if (chrome) chrome.kill("SIGTERM");
    nextProc.kill("SIGTERM");
    proxyServer.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
