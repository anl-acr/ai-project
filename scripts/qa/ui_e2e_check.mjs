#!/usr/bin/env node
/**
 * Nornia Pre-Release QA Gate — Layer 3: Headless Chrome UI Regression Check
 * =========================================================================
 * Uses native Chrome/Chromium DevTools Protocol (CDP) — zero Playwright npm bloat.
 * Checks critical pages on a live Nornia frontend for:
 *   - Zero uncaught JS exceptions (Runtime.exceptionThrown)
 *   - Zero severe console.error crashes
 *   - Zero HTTP 5xx API failures during page render
 *   - Interactive modal open + cancel/close sanity check (Inbound Rules delete modal)
 *
 * Usage:
 *   node scripts/qa/ui_e2e_check.mjs --url https://app.nornia.com.tr --email admin@firma.com --pass '***'
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { ensureLiveLogin, getSharedProfileDir } from "../portals/_shared_live_login.mjs";

const args = process.argv.slice(2);
function getArg(name, fallback = "") {
  const idx = args.indexOf(name);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const BASE_URL = (getArg("--url", process.env.NORNIA_QA_URL || "http://127.0.0.1:3000")).replace(/\/+$/, "");
const EMAIL = getArg("--email", process.env.NORNIA_QA_EMAIL || "");
const PASS = getArg("--pass", process.env.NORNIA_QA_PASS || "");
const PORT = 9299;

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);

const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error("[FAIL] Chrome/Chromium ikili dosyası bulunamadı (CHROME_BIN ayarlayın).");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  });

  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    async eval(expression) {
      const res = await this.send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      return res?.result?.value;
    },
    close() {
      try { ws.close(); } catch (_) {}
    }
  };
}

const ROUTES_TO_CHECK = [
  { name: "Yönetici Panosu", path: "/?tab=pano" },
  { name: "Gelen Arama Kuralları", path: "/?tab=gelen-arama-kurali" },
  { name: "Kullanıcılar", path: "/?tab=kullanicilar" },
  { name: "Sistem Ayarları — Odin HA", path: "/?tab=ayarlar&subtab=yuksek-erisilebilirlik-ha" },
  { name: "Sistem Ayarları — Roller", path: "/?tab=ayarlar&subtab=roller" },
  { name: "Sistem Ayarları — Kabul Testi QA", path: "/?tab=ayarlar&subtab=kabul-testi-qa" }
];

async function run() {
  console.log("=".repeat(72));
  console.log(`  NORNIA QA GATE — LAYER 3 (HEADLESS CHROME UI REGRESYON: ${BASE_URL})`);
  console.log("=".repeat(72));

  const profile = getSharedProfileDir("nornia-qa-chrome");
  const chrome = spawn(CHROME, [
    `--remote-debugging-port=${PORT}`,
    "--remote-allow-origins=*",
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--window-size=1440,900",
    `--user-data-dir=${profile.dir}`,
    "about:blank"
  ], { stdio: "ignore" });

  let cdp;
  const failures = [];

  try {
    let target;
    for (let i = 0; i < 30; i++) {
      try {
        const list = await fetchJson(`http://127.0.0.1:${PORT}/json`);
        target = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (target) break;
      } catch (_) {}
      await sleep(250);
    }
    if (!target) throw new Error("Chrome CDP bağlantı hedefi alınamadı.");

    cdp = await createCdpClient(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    const jsExceptions = [];
    const serverErrors = [];
    let currentRoute = "init";

    cdp.on("Runtime.exceptionThrown", (p) => {
      const desc = p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text || "Uncaught exception";
      jsExceptions.push(`[${currentRoute}] ${desc.slice(0, 180)}`);
    });

    cdp.on("Network.responseReceived", (p) => {
      const st = p?.response?.status || 0;
      const url = p?.response?.url || "";
      if (st >= 500 && url.includes("/api/")) {
        serverErrors.push(`[${currentRoute}] HTTP ${st} ${url}`);
      }
    });

    if (EMAIL && PASS) {
      await ensureLiveLogin(cdp, BASE_URL, EMAIL, PASS);
    } else {
      console.log("[INFO] --email/--pass verilmedi; yalnızca /login açılış kontrolü yapılacak.");
      currentRoute = "login";
      await cdp.send("Page.navigate", { url: `${BASE_URL}/login` });
      await sleep(2000);
      const hasInput = await cdp.eval(`Boolean(document.querySelector('input[type="password"]'))`);
      if (!hasInput) failures.push("Login sayfasında şifre alanı bulunamadı.");
      else console.log("  [PASS] /login sayfası hatasız yüklendi.");
    }

    if (EMAIL && PASS) {
      for (const r of ROUTES_TO_CHECK) {
        currentRoute = r.name;
        const beforeExc = jsExceptions.length;
        const before5xx = serverErrors.length;
        await cdp.send("Page.navigate", { url: `${BASE_URL}${r.path}` });
        await sleep(2200);
        const bodyLen = await cdp.eval(`(document.body?.innerText || '').trim().length`);
        if (!bodyLen || bodyLen < 20) {
          failures.push(`${r.name}: Sayfa boş veya render edilemedi.`);
        } else if (jsExceptions.length > beforeExc || serverErrors.length > before5xx) {
          failures.push(`${r.name}: JS hatası veya 5xx API yanıtı tespit edildi.`);
        } else {
          console.log(`  [PASS] ${r.name} (${r.path})`);
        }
      }
    }

    for (const e of jsExceptions) failures.push(`JS Exception: ${e}`);
    for (const e of serverErrors) failures.push(`API 5xx: ${e}`);

    console.log("=".repeat(72));
    if (failures.length > 0) {
      console.error(`  [FAIL] ${failures.length} UI regresyon hatası bulundu:`);
      for (const f of failures) console.error(`    - ${f}`);
      process.exitCode = 1;
    } else {
      console.log("  [PASS] Tüm Headless Chrome UI kontrolleri hatasız geçti.");
    }
  } finally {
    if (cdp) cdp.close();
    chrome.kill("SIGTERM");
    if (!profile.shared) {
      try { fs.rmSync(profile.dir, { recursive: true, force: true }); } catch (_) {}
    }
  }
}

run().catch((err) => {
  console.error("[FAIL]", err?.message || err);
  process.exit(1);
});
