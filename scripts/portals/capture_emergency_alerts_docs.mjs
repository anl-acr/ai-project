#!/usr/bin/env node
/**
 * Nornia Docs — Acil Durum Bildirim Merkezi & Raporu Eksiksiz Ekran Görüntüsü Yakalayıcı
 * =======================================================================================
 * Gerçek frontend (`/?tab=acil-durum-bildirim-merkezi` ve `/?tab=acil-durum-bildirim-raporu`)
 * ekranlarını yerel mock API proxy ile ayağa kaldırır ve 10 yüksek çözünürlüklü
 * ekran görüntüsünü `portals/docs-portal/public/screenshots/emergency-alerts/` altına kaydeder.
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
  "portals/docs-portal/public/screenshots/emergency-alerts"
);

const NEXT_PORT = 13111;
const PROXY_PORT = 13112;
const CDP_PORT = 9252;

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
  const profiles = [
    {
      id: 1,
      tenant_id: "tenant-default",
      extension: "9000",
      name: "Yangın & Acil Tahliye Bildirimi",
      description: "Fabrika ve merkez bina acil tahliye ekipleri ile İSG sorumlularını eşzamanlı arar ve konum onayı toplar.",
      announcement_type: "recorded",
      announcement_file: "yangin-tahliye-anonsu.wav",
      tts_text: "Dikkat! Acil tahliye bildirimi başlatılmıştır. Onaylamak için 1'e, müsait değilseniz 2'ye, destek için 3'e basınız.",
      targets: [
        { type: "internal", number: "1001", name: "Ahmet Yılmaz" },
        { type: "internal", number: "1002", name: "Zeynep Demir" },
        { type: "gsm", number: "05324189022", name: "Mehmet Kaya (İSG)" },
        { type: "gsm", number: "05071796372", name: "Anıl Acar (Yönetim)" },
      ],
      dtmf_enabled: true,
      dtmf_options: {
        "1": "Onaylıyorum / Yoldayım",
        "2": "Müsait Değilim",
        "3": "Acil Destek Gerekiyor",
      },
      dtmf_actions: {
        "1": { confirm_type: "recorded", confirm_file: "katiliyorum-onay.wav", confirm_text: "", action_type: "hangup", action_target: "" },
        "2": { confirm_type: "tts", confirm_file: "", confirm_text: "Müsait olmadığınız kaydedildi, teşekkür ederiz.", action_type: "hangup", action_target: "" },
        "3": { confirm_type: "recorded", confirm_file: "destek-baglaniyor.wav", confirm_text: "", action_type: "queue", action_target: "8000" },
      },
      dtmf_timeout_sec: 8,
      announcement_repeat: 2,
      ring_timeout_sec: 30,
      max_retries: 3,
      retry_interval_sec: 45,
      retry_on_no_dtmf: true,
      pin_enabled: true,
      pin_code: "2580",
      concurrency_limit_enabled: true,
      max_concurrent_calls: 10,
      outbound_trunk_id: "Operator_Trunk",
      is_active: true,
    },
    {
      id: 2,
      tenant_id: "tenant-default",
      extension: "9001",
      name: "BT Kesinti & Nöbetçi Ekip Çağrısı",
      description: "Veri merkezi kritik alarmı oluştuğunda sistem mühendislerini TTS ile uyarır.",
      announcement_type: "tts",
      announcement_file: "",
      tts_text: "Kritik sunucu kesinti alarmı tespit edildi. Müdahaleye başlıyorsanız 1'e, yedek ekibe devretmek için 2'ye basınız.",
      targets: [
        { type: "internal", number: "1003", name: "Burak Şahin" },
        { type: "gsm", number: "05423104455", name: "Selin Arslan (NOC)" },
      ],
      dtmf_enabled: true,
      dtmf_options: {
        "1": "Müdahaleye Başladım",
        "2": "Yedek Ekibe Devret",
      },
      dtmf_actions: {},
      dtmf_timeout_sec: 10,
      announcement_repeat: 2,
      ring_timeout_sec: 25,
      max_retries: 2,
      retry_interval_sec: 30,
      retry_on_no_dtmf: false,
      pin_enabled: false,
      pin_code: "",
      concurrency_limit_enabled: false,
      max_concurrent_calls: 10,
      outbound_trunk_id: "auto",
      is_active: true,
    },
  ];

  const liveData = {
    active_run: {
      id: 14,
      profile_id: 1,
      profile_name: "Yangın & Acil Tahliye Bildirimi",
      profile_extension: "9000",
      status: "completed",
      trigger_source: "web_panel",
      triggered_by: "Anıl Acar (Dahili: 1000)",
      started_at: "2026-12-03T00:18:10",
      completed_at: "2026-12-03T00:19:42",
      total_targets: 4,
      answered_count: 3,
      unanswered_count: 1,
      dtmf_count: 3,
    },
    recent_runs: [],
    kpis: {
      total: 4,
      ringing: 0,
      answered: 3,
      dtmf_received: 3,
      retry_pending: 0,
      unanswered: 1,
      failed: 0,
    },
    dtmf_breakdown: [
      { digit: "1", label: "Onaylıyorum / Yoldayım", count: 2 },
      { digit: "3", label: "Acil Destek Gerekiyor", count: 1 },
    ],
    targets: [
      { attempt_id: 101, target_number: "1001", target_name: "Ahmet Yılmaz", target_type: "internal", status: "dtmf_received", attempt_no: 1, max_attempts: 3, dtmf_digit: "1", dtmf_label: "Onaylıyorum / Yoldayım", talk_duration_sec: 6, duration_sec: 6 },
      { attempt_id: 102, target_number: "1002", target_name: "Zeynep Demir", target_type: "internal", status: "dtmf_received", attempt_no: 1, max_attempts: 3, dtmf_digit: "3", dtmf_label: "Acil Destek Gerekiyor", talk_duration_sec: 9, duration_sec: 9 },
      { attempt_id: 103, target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", status: "dtmf_received", attempt_no: 2, max_attempts: 3, dtmf_digit: "1", dtmf_label: "Onaylıyorum / Yoldayım", talk_duration_sec: 11, duration_sec: 11 },
      { attempt_id: 104, target_number: "05071796372", target_name: "Anıl Acar (Yönetim)", target_type: "gsm", status: "no_answer", attempt_no: 3, max_attempts: 3, dtmf_digit: "", dtmf_label: "", talk_duration_sec: 0, duration_sec: 0 },
    ],
  };

  const reportsData = {
    summary: { total_runs: 4, total_targets: 14, total_answered: 11, total_unanswered: 3, answer_rate: 79 },
    runs: [
      {
        id: 14,
        profile_id: 1,
        profile_name: "Yangın & Acil Tahliye Bildirimi",
        profile_extension: "9000",
        status: "completed",
        trigger_source: "web_panel",
        triggered_by: "Anıl Acar (1000)",
        started_at: "2026-12-03 00:18:10",
        completed_at: "2026-12-03 00:19:42",
        total_targets: 4,
        answered_count: 3,
        missed_count: 1,
        dtmf_count: 3,
        dtmf_breakdown: [
          { digit: "1", label: "Onaylıyorum / Yoldayım", count: 2 },
          { digit: "3", label: "Acil Destek Gerekiyor", count: 1 },
        ],
        targets: [
          { attempt_id: 201, attempt_no: 1, max_attempts: 3, target_number: "1001", target_name: "Ahmet Yılmaz", target_type: "internal", status: "dtmf_received", dtmf_digit: "1", dtmf_label: "Onaylıyorum / Yoldayım", duration_sec: 6 },
          { attempt_id: 202, attempt_no: 1, max_attempts: 3, target_number: "1002", target_name: "Zeynep Demir", target_type: "internal", status: "dtmf_received", dtmf_digit: "3", dtmf_label: "Acil Destek Gerekiyor", duration_sec: 9 },
          { attempt_id: 203, attempt_no: 1, max_attempts: 3, target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", status: "no_answer", dtmf_digit: "", dtmf_label: "", duration_sec: 0 },
          { attempt_id: 204, attempt_no: 2, max_attempts: 3, target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", status: "dtmf_received", dtmf_digit: "1", dtmf_label: "Onaylıyorum / Yoldayım", duration_sec: 11 },
          { attempt_id: 205, attempt_no: 1, max_attempts: 3, target_number: "05071796372", target_name: "Anıl Acar (Yönetim)", target_type: "gsm", status: "no_answer", dtmf_digit: "", dtmf_label: "", duration_sec: 0 },
          { attempt_id: 206, attempt_no: 2, max_attempts: 3, target_number: "05071796372", target_name: "Anıl Acar (Yönetim)", target_type: "gsm", status: "busy", dtmf_digit: "", dtmf_label: "", duration_sec: 0 },
          { attempt_id: 207, attempt_no: 3, max_attempts: 3, target_number: "05071796372", target_name: "Anıl Acar (Yönetim)", target_type: "gsm", status: "no_answer", dtmf_digit: "", dtmf_label: "", duration_sec: 0 },
        ],
      },
      {
        id: 13,
        profile_id: 2,
        profile_name: "BT Kesinti & Nöbetçi Ekip Çağrısı",
        profile_extension: "9001",
        status: "completed",
        trigger_source: "internal_call",
        triggered_by: "Dahili 1003",
        started_at: "2026-12-02 22:14:05",
        completed_at: "2026-12-02 22:14:48",
        total_targets: 2,
        answered_count: 2,
        missed_count: 0,
        dtmf_count: 2,
        dtmf_breakdown: [{ digit: "1", label: "Müdahaleye Başladım", count: 2 }],
        targets: [],
      },
      {
        id: 12,
        profile_id: 1,
        profile_name: "Yangın & Acil Tahliye Bildirimi",
        profile_extension: "9000",
        status: "completed",
        trigger_source: "did_inbound",
        triggered_by: "DID 08503607390",
        started_at: "2026-12-01 14:30:00",
        completed_at: "2026-12-01 14:31:20",
        total_targets: 4,
        answered_count: 4,
        missed_count: 0,
        dtmf_count: 4,
        dtmf_breakdown: [{ digit: "1", label: "Onaylıyorum / Yoldayım", count: 4 }],
        targets: [],
      },
    ],
    rankings: {
      top_answered: [
        { target_number: "1001", target_name: "Ahmet Yılmaz", target_type: "internal", answered_calls: 4, missed_calls: 0, total_calls: 4, answer_rate: 100 },
        { target_number: "1002", target_name: "Zeynep Demir", target_type: "internal", answered_calls: 4, missed_calls: 0, total_calls: 4, answer_rate: 100 },
        { target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", answered_calls: 3, missed_calls: 1, total_calls: 4, answer_rate: 75 },
      ],
      top_missed: [
        { target_number: "05071796372", target_name: "Anıl Acar (Yönetim)", target_type: "gsm", answered_calls: 2, missed_calls: 2, total_calls: 4, answer_rate: 50 },
        { target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", answered_calls: 3, missed_calls: 1, total_calls: 4, answer_rate: 75 },
      ],
      fastest_responders: [
        { target_number: "1001", target_name: "Ahmet Yılmaz", target_type: "internal", avg_ring_sec: 3.2 },
        { target_number: "1002", target_name: "Zeynep Demir", target_type: "internal", avg_ring_sec: 4.5 },
        { target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", avg_ring_sec: 6.8 },
      ],
    },
    recipient_stats: [
      { target_number: "1001", target_name: "Ahmet Yılmaz", target_type: "internal", total_calls: 4, total_attempts: 4, answered_calls: 4, missed_calls: 0, answer_rate: 100, avg_ring_sec: 3.2, top_dtmf: "1 — Onaylıyorum / Yoldayım" },
      { target_number: "1002", target_name: "Zeynep Demir", target_type: "internal", total_calls: 4, total_attempts: 4, answered_calls: 4, missed_calls: 0, answer_rate: 100, avg_ring_sec: 4.5, top_dtmf: "3 — Acil Destek Gerekiyor" },
      { target_number: "05324189022", target_name: "Mehmet Kaya (İSG)", target_type: "gsm", total_calls: 4, total_attempts: 5, answered_calls: 3, missed_calls: 1, answer_rate: 75, avg_ring_sec: 6.8, top_dtmf: "1 — Onaylıyorum / Yoldayım" },
      { target_number: "05071796372", target_name: "Anıl Acar (Yönetim)", target_type: "gsm", total_calls: 4, total_attempts: 7, answered_calls: 2, missed_calls: 2, answer_rate: 50, avg_ring_sec: 8.1, top_dtmf: "2 — Müsait Değilim" },
    ],
  };

  return { profiles, liveData, reportsData };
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

        if (url.startsWith("/api/setup/status")) {
          res.writeHead(200);
          res.end(JSON.stringify({ setup_completed: true }));
          return;
        }
        if (url.startsWith("/api/settings/version")) {
          res.writeHead(200);
          res.end(JSON.stringify({ version: "v3.14.0", release_date: "2026-12-03" }));
          return;
        }
        if (url.startsWith("/api/system/update/check")) {
          res.writeHead(200);
          res.end(JSON.stringify({ update_available: false, current_version: "v3.14.0" }));
          return;
        }
        if (url.startsWith("/api/settings/users")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "9999", username: "admin", full_name: "Sistem Yöneticisi", email: "admin@nornia.com.tr", role: "admin", extension: "1000", status: "active", is_registered: true },
              { id: "1001", username: "ahmet", full_name: "Ahmet Yılmaz", role: "agent", extension: "1001", status: "active", is_registered: true },
              { id: "1002", username: "zeynep", full_name: "Zeynep Demir", role: "agent", extension: "1002", status: "active", is_registered: true },
              { id: "1003", username: "burak", full_name: "Burak Şahin", role: "agent", extension: "1003", status: "active", is_registered: true },
              { id: "1004", username: "elif", full_name: "Elif Aydın", role: "agent", extension: "1004", status: "active", is_registered: false },
            ])
          );
          return;
        }
        if (url.startsWith("/api/contacts")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: 1, first_name: "Mehmet", last_name: "Kaya (İSG)", phone_number: "05324189022", company: "İSG Ekibi" },
              { id: 2, first_name: "Anıl", last_name: "Acar (Yönetim)", phone_number: "05071796372", company: "Yönetim" },
              { id: 3, first_name: "Selin", last_name: "Arslan (NOC)", phone_number: "05423104455", company: "BT Operasyon" },
              { id: 4, first_name: "Can", last_name: "Yıldız (Güvenlik)", phone_number: "05336221100", company: "Tesis Güvenlik" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/announcements")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "yangin-tahliye-anonsu.wav", filename: "yangin-tahliye-anonsu.wav", name: "Yangın & Acil Tahliye Anonsu", type: "ivr" },
              { id: "katiliyorum-onay.wav", filename: "katiliyorum-onay.wav", name: "Katılıyorum / Onay Alındı", type: "ivr" },
              { id: "destek-baglaniyor.wav", filename: "destek-baglaniyor.wav", name: "Acil Destek Ekibine Bağlanıyor", type: "ivr" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/trunks")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "Operator_Trunk", name: "Ikon Telekom 0850 Ana Hat", host: "sip.ikontelekom.com.tr", status: "active" },
              { id: "Yedek_Trunk", name: "Türk Telekom Yedek SIP Trunk", host: "sip.tt.com.tr", status: "active" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/queues")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "8000", extension: "8000", name: "Acil Destek & İSG Kuyruğu" },
              { id: "8001", extension: "8001", name: "Teknik Operasyon Kuyruğu" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/ring-groups")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: "6000", extension: "6000", name: "Nöbetçi Mühendisler Grubu" },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/roles")) {
          res.writeHead(200);
          res.end(
            JSON.stringify([
              { id: 1, role_code: "admin", name: "Sistem Yöneticisi", permissions: ["*"] },
            ])
          );
          return;
        }
        if (url.startsWith("/api/settings/license/status")) {
          res.writeHead(200);
          res.end(
            JSON.stringify({
              status: "active",
              valid: true,
              tenant_code: "ACME",
              company_name: "Acme Teknoloji A.Ş.",
              plan_tier: "enterprise",
              plan_label: "Enterprise Paket",
              allowed_features: ["*"],
              allowed_sub_features: ["*"],
              limits: { max_users: 250, max_concurrent_calls: 80, max_emergency_alerts: 10 },
              usage: { used_users: 12, used_concurrent_calls: 3, used_emergency_alerts: 2 },
            })
          );
          return;
        }
        if (url.startsWith("/api/settings/tenants")) {
          res.writeHead(200);
          res.end(JSON.stringify([{ id: "tenant-default", name: "Acme Teknoloji A.Ş.", status: "active" }]));
          return;
        }
        if (url.startsWith("/api/emergency-alerts/profiles")) {
          res.writeHead(200);
          res.end(JSON.stringify(mock.profiles));
          return;
        }
        if (url.startsWith("/api/emergency-alerts/live")) {
          res.writeHead(200);
          res.end(JSON.stringify(mock.liveData));
          return;
        }
        if (url.startsWith("/api/emergency-alerts/reports")) {
          res.writeHead(200);
          res.end(JSON.stringify(mock.reportsData));
          return;
        }

        res.writeHead(200);
        res.end(JSON.stringify([]));
      });
    });
    server.listen(PROXY_PORT, "127.0.0.1", () => resolve(server));
  });
}

async function waitForHttp(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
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
  async connect() {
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

async function captureViewport(cdp, outFilename, { width = 1480, height = 940 } = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await sleep(350);
  const shot = await cdp.send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 92,
    fromSurface: true,
  });
  const outPath = path.join(OUT_DIR, outFilename);
  fs.writeFileSync(outPath, Buffer.from(shot.data, "base64"));
  console.log(`  [OK] ${outFilename} (${width}x${height}) -> ${outPath}`);
}

async function captureModal(cdp, outFilename, { width = 1480, height = 960 } = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await sleep(350);
  const box = await cdp.eval(`(() => {
    const dlg = Array.from(document.querySelectorAll('div')).find(
      el => el.className && typeof el.className === 'string' && el.className.includes('max-w-5xl') && el.className.includes('rounded-3xl')
    ) || Array.from(document.querySelectorAll('div')).find(
      el => el.className && typeof el.className === 'string' && el.className.includes('max-w-4xl') && el.className.includes('rounded-3xl')
    );
    if (!dlg) return null;
    const r = dlg.getBoundingClientRect();
    return { x: Math.max(0, r.left - 16), y: Math.max(0, r.top - 16), width: r.width + 32, height: r.height + 32 };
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
  await sleep(450);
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
  const userDataDir = `/tmp/nornia_ea_docs_cdp_${Date.now()}`;

  try {
    await waitForHttp(`http://127.0.0.1:${NEXT_PORT}/`);
    await waitForHttp(`http://127.0.0.1:${PROXY_PORT}/api/emergency-alerts/profiles`);

    console.log("2) Headless Chrome (CDP) başlatılıyor...");
    chromeProc = spawn(
      chromeBin,
      [
        "--headless=new",
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        "--window-size=1480,960",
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
      width: 1480,
      height: 960,
      deviceScaleFactor: 2,
      mobile: false,
    });

    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        localStorage.setItem("is_logged_in", "true");
        localStorage.setItem("current_user_id", "admin");
        localStorage.setItem("active_tenant_id", "tenant-default");
        localStorage.setItem("active_tenant_name", "Acme Teknoloji A.Ş.");
        localStorage.setItem("aida_theme_mode", "light");
        localStorage.setItem("theme", "light");
        localStorage.setItem("aida_sidebar_collapsed", "true");
        sessionStorage.setItem("is_logged_in", "true");
        sessionStorage.setItem("current_user_id", "admin");
        sessionStorage.setItem("is_nornia_root", "true");
      `,
    });

    console.log("3) Acil Durum Bildirim Merkezi açılıyor...");
    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${PROXY_PORT}/?tab=emergency-alerts`,
    });

    // Wait for app shell to mount
    for (let i = 0; i < 40; i++) {
      const ok = await cdp.eval(`((document.body && document.body.innerText) || "").includes("IP SANTRAL") || ((document.body && document.body.innerText) || "").includes("Acil Durum Bildirim")`);
      if (ok) break;
      await sleep(300);
    }
    await cdp.eval(`document.documentElement.classList.remove("dark");`);
    await sleep(400);

    // Click sidebar "Acil Durum Bildirim" under IP SANTRAL (PBX)
    await cdp.eval(`(() => {
      const links = Array.from(document.querySelectorAll('a, button'));
      const target = links.find(el => el.textContent && el.textContent.trim() === 'Acil Durum Bildirim');
      if (target) target.click();
    })()`);

    for (let i = 0; i < 40; i++) {
      const ok = await cdp.eval(`document.body.innerText.includes("Acil Durum Bildirim Merkezi") && document.body.innerText.includes("Canlı Dashboard") && document.body.innerText.includes("Tanımlı Bildirimler")`);
      if (ok) break;
      await sleep(300);
    }
    // Hide floating WebPhone offline pill & collapse sidebar for super crisp documentation captures
    await cdp.eval(`(() => {
      Array.from(document.querySelectorAll('div, button')).forEach(el => {
        if (el.textContent && el.textContent.includes('Web Telefon (1000)') && el.className && typeof el.className === 'string' && el.className.includes('fixed')) {
          el.style.display = 'none';
        }
      });
    })()`);
    await sleep(600);

    // 1. Live Dashboard
    await captureViewport(cdp, "01-live-dashboard.jpg", { width: 1480, height: 860 });

    // 2. Tanımlı Bildirimler (full-width list — widen viewport so right actions are fully visible)
    await clickButtonByText(cdp, "Tanımlı Bildirimler");
    await sleep(400);
    await captureViewport(cdp, "02-profiles-list.jpg", { width: 1640, height: 640 });

    // Open Edit Modal of Profile #1 (so all 5 tabs have rich realistic values!)
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.getAttribute('title') === 'Düzenle');
      if (btn) btn.click();
    })()`);
    await sleep(500);

    // 3. Modal Tab 1: Genel
    await captureModal(cdp, "03-modal-general.jpg", { width: 1480, height: 920 });

    // 4. Modal Tab 2: Anons & Tuşlama (Overview)
    await clickButtonByText(cdp, "Anons & Tuşlama");
    await sleep(400);
    await captureModal(cdp, "04-modal-announcement.jpg", { width: 1480, height: 980 });

    // 5. Modal Tab 2 (Detail): Click Pencil icon on DTMF Key 1 to reveal confirmation announcement + transfer action
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.getAttribute('title') && b.getAttribute('title').includes('Tuş 1 düzenle'));
      if (btn) btn.click();
    })()`);
    await sleep(450);
    await cdp.eval(`(() => {
      const scroller = Array.from(document.querySelectorAll('div')).find(el => el.className && typeof el.className === 'string' && el.className.includes('overflow-y-auto') && el.innerText.includes('TUŞLAMA SONRASI ONAY ANONSU'));
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    })()`);
    await sleep(350);
    await captureModal(cdp, "05-modal-dtmf-edit.jpg", { width: 1480, height: 980 });

    // 6. Modal Tab 3: Aranacak Numaralar
    await clickButtonByText(cdp, "Aranacak Numaralar");
    await sleep(450);
    await captureModal(cdp, "06-modal-targets.jpg", { width: 1480, height: 960 });

    // 7. Modal Tab 4: Tekrar Arama
    await clickButtonByText(cdp, "Tekrar Arama");
    await sleep(450);
    await captureModal(cdp, "07-modal-retry.jpg", { width: 1480, height: 920 });

    // 8. Modal Tab 5: Güvenlik & Limit
    await clickButtonByText(cdp, "Güvenlik & Limit");
    await sleep(450);
    await captureModal(cdp, "08-modal-security.jpg", { width: 1480, height: 920 });

    // 9. Navigate to Emergency Alert Report via sidebar
    console.log("4) Acil Durum Bildirim & En'ler Raporu açılıyor...");
    // Close Edit modal first
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.trim() === 'Vazgeç');
      if (btn) btn.click();
    })()`);
    await sleep(300);
    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${PROXY_PORT}/?tab=acil-durum-bildirim-raporu`,
    });
    for (let i = 0; i < 30; i++) {
      const ok = await cdp.eval(`((document.body && document.body.innerText) || "").includes("Raporlar") || ((document.body && document.body.innerText) || "").includes("Acil Durum Bildirim & En'ler Raporu")`);
      if (ok) break;
      await sleep(300);
    }
    await cdp.eval(`(() => {
      if (document.body.innerText.includes("Acil Durum Bildirim & En'ler Raporu")) return;
      const repBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Raporlar & Analiz'));
      if (repBtn && repBtn.getAttribute('aria-expanded') === 'false') repBtn.click();
    })()`);
    await sleep(350);
    await cdp.eval(`(() => {
      if (document.body.innerText.includes("Acil Durum Bildirim & En'ler Raporu")) return;
      const repLinks = Array.from(document.querySelectorAll('a, button')).filter(el => el.textContent && el.textContent.trim() === 'Acil Durum Bildirim');
      const target = repLinks.find(el => (el.getAttribute('title') || '').includes('Rapor')) || repLinks[repLinks.length - 1];
      if (target) target.click();
    })()`);
    for (let i = 0; i < 40; i++) {
      const ok = await cdp.eval(`document.body.innerText.includes("Acil Durum Bildirim & En'ler Raporu") && document.body.innerText.includes("Geçmiş Bildirim Oturumları")`);
      if (ok) break;
      await sleep(300);
    }
    await cdp.eval(`document.documentElement.classList.remove("dark");`);
    await cdp.eval(`(() => {
      Array.from(document.querySelectorAll('div, button')).forEach(el => {
        if (el.textContent && el.textContent.includes('Web Telefon (1000)') && el.className && typeof el.className === 'string' && el.className.includes('fixed')) {
          el.style.display = 'none';
        }
      });
    })()`);
    await sleep(600);
    await captureViewport(cdp, "09-report-main.jpg", { width: 1480, height: 1120 });

    // 10. Open Session Detail Modal (Magnifying glass button)
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.getAttribute('title') && b.getAttribute('title').includes('Oturum çağrı ve tuşlama detaylarını'));
      if (btn) btn.click();
    })()`);
    await sleep(500);
    await captureModal(cdp, "10-report-detail-modal.jpg", { width: 1480, height: 980 });

    console.log("Tüm 10 Acil Durum Bildirim ekran görüntüsü başarıyla yakalandı!");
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
