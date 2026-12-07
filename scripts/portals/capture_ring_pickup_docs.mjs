#!/usr/bin/env node
/**
 * Nornia Docs — Zil Sesi Profilleri (Distinctive Ring) & Grup Çağrı Bildirimi Ekran Görüntüsü Yakalayıcı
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
const OUT_DR = path.join(REPO_ROOT, "portals/docs-portal/public/screenshots/distinctive-ring");
const OUT_PG = path.join(REPO_ROOT, "portals/docs-portal/public/screenshots/pickup-alerts");

const NEXT_PORT = 13131;
const PROXY_PORT = 13132;
const CDP_PORT = 9260;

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

function startNextServer() {
  const nextBin = path.join(FRONTEND_DIR, "node_modules/.bin/next");
  return spawn(nextBin, ["start", "-p", String(NEXT_PORT), "-H", "127.0.0.1"], {
    cwd: FRONTEND_DIR,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "ignore", "ignore"],
  });
}

function startMockProxy() {
  const drConfig = {
    enabled: true,
    auto_internal_external: true,
    vip_contacts_enabled: true,
    profiles: {
      internal: { id: "internal", label: "İç Hat Araması", description: "Şirket içi dahili abonelerden gelen aramalar için kısa, yumuşak çalma.", enabled: true, ringer_index: 2, bellcore: "dr2", alert_token: "internal" },
      external: { id: "external", label: "Dış Hat / Müşteri", description: "Standart dış hat ve müşteri aramaları için kurumsal zil sesi.", enabled: true, ringer_index: 1, bellcore: "dr1", alert_token: "external" },
      vip: { id: "vip", label: "VIP / Öncelikli Çağrı", description: "VIP rehber kişileri, yönetim veya özel DID hatları için ayırt edici melodi.", enabled: true, ringer_index: 5, bellcore: "dr3", alert_token: "vip" },
      queue: { id: "queue", label: "Kuyruk / Çağrı Merkezi", description: "ACD kuyruklarından veya çalma gruplarından yönlendirilen çağrılar.", enabled: true, ringer_index: 3, bellcore: "dr4", alert_token: "queue" },
      urgent: { id: "urgent", label: "Acil / Kapı İnterkomu", description: "Acil hat, güvenlik veya kapı telefonları için hızlı uyarı zili.", enabled: true, ringer_index: 8, bellcore: "dr5", alert_token: "urgent" },
    },
  };

  const pickupGroups = [
    { id: "pg_muhasebe", name: "Muhasebe & Finans Grubu", extensions: ["u1001", "u1002", "u1003"], visual_alert: true, audio_alert: true, alert_delay_sec: 5 },
    { id: "pg_satis", name: "Kurumsal Satış Ekibi", extensions: ["u1002", "u1004"], visual_alert: true, audio_alert: false, alert_delay_sec: 10 },
  ];

  const users = [
    { id: "u1001", username: "ahmet", full_name: "Ahmet Yılmaz", extension: "1001", role: "agent", status: "active" },
    { id: "u1002", username: "zeynep", full_name: "Zeynep Demir", extension: "1002", role: "agent", status: "active" },
    { id: "u1003", username: "burak", full_name: "Burak Şahin", extension: "1003", role: "agent", status: "active" },
    { id: "u1004", username: "elif", full_name: "Elif Aydın", extension: "1004", role: "agent", status: "active" },
  ];

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url || "/";
      if (!url.startsWith("/api/")) {
        const proxyReq = http.request(
          { hostname: "127.0.0.1", port: NEXT_PORT, path: url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${NEXT_PORT}` } },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
            proxyRes.pipe(res);
          }
        );
        proxyReq.on("error", (err) => { res.writeHead(502); res.end(String(err)); });
        req.pipe(proxyReq);
        return;
      }

      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Access-Control-Allow-Origin", "*");

        if (url.startsWith("/api/setup/status")) { res.writeHead(200); res.end(JSON.stringify({ setup_completed: true })); return; }
        if (url.startsWith("/api/settings/version")) { res.writeHead(200); res.end(JSON.stringify({ version: "v3.15.55", release_date: "2026-12-07" })); return; }
        if (url.startsWith("/api/system/update/check")) { res.writeHead(200); res.end(JSON.stringify({ update_available: false, current_version: "v3.15.55" })); return; }
        if (url.startsWith("/api/settings/license/status")) { res.writeHead(200); res.end(JSON.stringify({ status: "active", valid: true, plan: "enterprise", features: ["*"] })); return; }
        if (url.startsWith("/api/settings/roles")) { res.writeHead(200); res.end(JSON.stringify([{ id: "admin", name: "Sistem Yöneticisi", permissions: ["*"] }])); return; }
        if (url.startsWith("/api/settings/distinctive-ring")) { res.writeHead(200); res.end(JSON.stringify(drConfig)); return; }
        if (url.startsWith("/api/settings/call_pickup_groups")) { res.writeHead(200); res.end(JSON.stringify(pickupGroups)); return; }
        if (url.startsWith("/api/settings/subscriber_groups")) { res.writeHead(200); res.end(JSON.stringify([{ id: "sg1", name: "Yönetim & Finans", extensions: ["u1001", "u1002"] }])); return; }
        if (url.startsWith("/api/settings/users")) { res.writeHead(200); res.end(JSON.stringify(users)); return; }
        if (url.startsWith("/api/tenants")) { res.writeHead(200); res.end(JSON.stringify([{ id: "tenant-default", name: "Nornia Teknoloji A.Ş.", status: "active" }])); return; }
        res.writeHead(200); res.end(JSON.stringify({ status: "ok" }));
      });
    });
    server.listen(PROXY_PORT, "127.0.0.1", () => resolve(server));
  });
}

async function waitForHttp(url, retries = 60) {
  for (let i = 0; i < retries; i++) {
    try { const r = await fetch(url); if (r.status < 500) return true; } catch {}
    await sleep(300);
  }
  throw new Error(`Timeout waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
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
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
    return r?.result?.value;
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function main() {
  fs.mkdirSync(OUT_DR, { recursive: true });
  fs.mkdirSync(OUT_PG, { recursive: true });
  const chromeBin = findChromeBinary();
  if (!chromeBin) throw new Error("Google Chrome binary not found.");

  const nextProc = startNextServer();
  const proxyServer = await startMockProxy();
  let chromeProc = null;
  let cdp = null;
  const userDataDir = `/tmp/nornia_dr_pg_cdp_${Date.now()}`;

  try {
    await waitForHttp(`http://127.0.0.1:${NEXT_PORT}/`);
    await waitForHttp(`http://127.0.0.1:${PROXY_PORT}/api/settings/distinctive-ring`);

    chromeProc = spawn(chromeBin, [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1500,1040",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "about:blank",
    ], { stdio: ["ignore", "ignore", "ignore"] });

    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json`);
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1040, deviceScaleFactor: 2, mobile: false });

    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        localStorage.setItem("is_logged_in", "true");
        localStorage.setItem("current_user_id", "admin");
        localStorage.setItem("nornia_auth_token", "mock-docs-jwt");
        localStorage.setItem("active_tenant_id", "tenant-default");
        localStorage.setItem("active_tenant_name", "Nornia Teknoloji A.Ş.");
        localStorage.setItem("aida_theme_mode", "light");
        localStorage.setItem("theme", "light");
        localStorage.setItem("aida_cached_user_profile", JSON.stringify({
          id: "admin", username: "admin", full_name: "Sistem Yöneticisi", role: "admin", extension: "1000", permissions: ["*"]
        }));
        sessionStorage.setItem("is_logged_in", "true");
        sessionStorage.setItem("current_user_id", "admin");
        sessionStorage.setItem("is_nornia_root", "true");
      `,
    });

    // 1. Distinctive Ring Settings
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PROXY_PORT}/?tab=ayarlar&subtab=zil-profilleri` });
    for (let i = 0; i < 45; i++) {
      const ok = await cdp.eval(`((document.body && document.body.innerText) || "").includes("Zil Sesi Profilleri") && ((document.body && document.body.innerText) || "").includes("Kurumsal Zil Profilleri")`);
      if (ok) break;
      await sleep(300);
    }
    await cdp.eval(`document.documentElement.classList.remove("dark");`);
    await cdp.eval(`(() => { Array.from(document.querySelectorAll('div, button')).forEach(el => { if (el.textContent && el.textContent.includes('Web Telefon') && el.className && typeof el.className === 'string' && el.className.includes('fixed')) el.style.display = 'none'; }); })()`);
    await sleep(500);
    const shot1 = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92, fromSurface: true });
    fs.writeFileSync(path.join(OUT_DR, "01-zil-profilleri.jpg"), Buffer.from(shot1.data, "base64"));
    console.log("  [OK] 01-zil-profilleri.jpg");

    // 2. Call Pickup Groups Edit Modal
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PROXY_PORT}/?tab=cagri-toplama-gruplari` });
    for (let i = 0; i < 45; i++) {
      const ok = await cdp.eval(`((document.body && document.body.innerText) || "").includes("Muhasebe & Finans Grubu")`);
      if (ok) break;
      await sleep(300);
    }
    await cdp.eval(`document.documentElement.classList.remove("dark");`);
    await sleep(350);
    // Open Edit modal of first pickup group
    await cdp.eval(`(() => {
      const row = Array.from(document.querySelectorAll('tr')).find(r => r.textContent && r.textContent.includes('Muhasebe & Finans Grubu'));
      if (row) { const btn = row.querySelector('button'); if (btn) btn.click(); }
    })()`);
    await sleep(500);
    const box = await cdp.eval(`(() => {
      const dlg = Array.from(document.querySelectorAll('div')).find(el => el.className && typeof el.className === 'string' && el.className.includes('max-w-3xl') && el.className.includes('rounded-2xl'));
      if (!dlg) return null;
      const r = dlg.getBoundingClientRect();
      return { x: Math.max(0, r.left - 16), y: Math.max(0, r.top - 16), width: r.width + 32, height: r.height + 32 };
    })()`);
    const p2 = { format: "jpeg", quality: 92, fromSurface: true };
    if (box && box.width > 300) p2.clip = { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 };
    const shot2 = await cdp.send("Page.captureScreenshot", p2);
    fs.writeFileSync(path.join(OUT_PG, "01-pickup-alert-modal.jpg"), Buffer.from(shot2.data, "base64"));
    console.log("  [OK] 01-pickup-alert-modal.jpg");
  } finally {
    cdp?.close();
    try { chromeProc?.kill("SIGKILL"); } catch {}
    try { nextProc?.kill("SIGKILL"); } catch {}
    try { proxyServer?.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => { console.error("HATA:", err); process.exit(1); });
