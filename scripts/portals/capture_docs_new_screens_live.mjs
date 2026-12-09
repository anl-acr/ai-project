#!/usr/bin/env node
/**
 * Nornia Docs — Yeni Modüller & Kalan Canlı Ekranlar Yakalayıcısı
 * Canlı `https://app.nornia.com.tr` üzerinden paylaşılabilen oturum ile:
 *  - 00-pbx-dashboard.jpg (Santral Panosu)
 *  - qa-triage.jpg (AI Kalite Triyaj & Anomali Merkezi)
 *  - tabs/settings/server-control.jpg (Sunucu & Servis Yönetimi)
 *  - tabs/settings/error-center.jpg (Merkezi Hata Yönetimi)
 *  - tabs/settings/screen-monitoring.jpg (Ekran İzleme & Kayıt)
 *  - tabs/deep/autoprovision-firmware.jpg (Oto Provizyon → Firmware Yönetimi)
 *  - tabs/call-panel/active/01-session-mola-dropdown.jpg
 *  - tabs/call-panel/active/01b-session-molada-sayac.jpg
 */

import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { getSharedProfileDir, ensureLiveLogin } from "./_shared_live_login.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PBX_URL = (process.env.PBX_URL || "https://app.nornia.com.tr").replace(/\/+$/, "");
const PBX_USER = process.env.PBX_USER || "anl.acr@gmail.com";
const PBX_PASS = process.env.PBX_PASS || "test";
const OUT_ROOT = path.resolve(__dirname, "../../portals/docs-portal/public/screenshots");
const CDP_PORT = Number(process.env.CDP_PORT || 9289);
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    return res?.result?.value;
  }
  async shot(relPath) {
    const dest = path.join(OUT_ROOT, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await this.eval(`(() => {
      document.documentElement.classList.remove("dark");
      document.querySelectorAll('input[type="password"]').forEach((e) => { e.value = ""; });
    })()`);
    const { data } = await this.send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
    const buf = Buffer.from(data, "base64");
    fs.writeFileSync(dest, buf);
    console.log(`  [SHOT] ${relPath} (${Math.round(buf.length / 1024)} KB)`);
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const p = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (p) return p.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error("CDP timeout");
}

async function clickSidebar(cdp, labels) {
  for (const lbl of labels) {
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside');
      if (!aside) return;
      const q = ${JSON.stringify(lbl)}.toLocaleLowerCase('tr-TR');
      const btns = Array.from(aside.querySelectorAll('button'));
      let b = btns.find((x) => {
        const r = x.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        const t = (x.innerText || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
        return t === q || t.startsWith(q + ' ');
      });
      if (!b) b = btns.find((x) => x.getBoundingClientRect().width > 0 && (x.innerText || '').toLocaleLowerCase('tr-TR').includes(q));
      if (b) b.click();
    })()`);
    await sleep(600);
  }
}

async function main() {
  const { dir: profileDir, shared: isShared } = getSharedProfileDir("nornia-docs-new");
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--ignore-certificate-errors",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${profileDir}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp = null;
  try {
    cdp = new CDPClient(await waitForCdp(CDP_PORT));
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });

    await ensureLiveLogin(cdp, PBX_URL, PBX_USER, PBX_PASS);

    // 1. Santral Panosu (PANOLAR -> Santral)
    await clickSidebar(cdp, ["PANOLAR", "Santral"]);
    await sleep(3200);
    await cdp.shot("00-pbx-dashboard.jpg");

    // 2. AI Kalite Triyaj (YAPAY ZEKA (AI) -> AI Kalite Triyaj)
    await clickSidebar(cdp, ["YAPAY ZEKA (AI)", "AI Kalite Triyaj"]);
    await sleep(3200);
    await cdp.shot("qa-triage.jpg");

    // 3. Oto Provizyon -> Firmware Yönetimi
    await clickSidebar(cdp, ["IP SANTRAL (PBX)", "Oto Provizyon"]);
    await sleep(2400);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Firmware Yönetimi'));
      if (b) b.click();
    })()`);
    await sleep(1800);
    await cdp.shot("tabs/deep/autoprovision-firmware.jpg");

    // 4. Sistem Ayarları -> Sunucu & Servis Yönetimi
    await clickSidebar(cdp, ["YÖNETİM & AYARLAR", "Sistem Ayarları"]);
    await sleep(2200);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Sunucu & Servis'));
      if (b) b.click();
    })()`);
    await sleep(2400);
    await cdp.shot("tabs/settings/server-control.jpg");

    // 5. Sistem Ayarları -> Organizasyon & Lisans -> Ekran İzleme & Kayıt
    await cdp.eval(`(() => {
      const cat = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Organizasyon & Lisans'));
      if (cat) cat.click();
    })()`);
    await sleep(900);
    await cdp.eval(`(() => {
      const sub = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Ekran İzleme'));
      if (sub) sub.click();
    })()`);
    await sleep(2000);
    await cdp.shot("tabs/settings/screen-monitoring.jpg");

    // 6. Sistem Ayarları -> Bakım & Sistem -> Merkezi Hata Yönetimi
    await cdp.eval(`(() => {
      const cat = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Bakım & Sistem'));
      if (cat) cat.click();
    })()`);
    await sleep(900);
    await cdp.eval(`(() => {
      const sub = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Merkezi Hata'));
      if (sub) sub.click();
    })()`);
    await sleep(2000);
    await cdp.shot("tabs/settings/error-center.jpg");

    // 7. Call Panel Mola dropdown (01-session-mola-dropdown.jpg & 01b-session-molada-sayac.jpg)
    await clickSidebar(cdp, ["İLETİŞİM", "Temsilci Çağrı Paneli"]);
    await sleep(2400);
    await cdp.eval(`(() => {
      const b = Array.from(document.querySelectorAll('main button')).find((x) => (x.innerText || '').includes('Mola Durumları'));
      if (b) b.click();
    })()`);
    await sleep(800);
    await cdp.shot("tabs/call-panel/active/01-session-mola-dropdown.jpg");
    await cdp.shot("tabs/call-panel/active/01b-session-molada-sayac.jpg");

    console.log("[OK] Yeni canlı doküman görselleri tamamlandı.");
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill("SIGKILL"); } catch {}
    if (!isShared) { try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} }
  }
}

main().catch((err) => { console.error("[HATA]", err); process.exit(1); });
