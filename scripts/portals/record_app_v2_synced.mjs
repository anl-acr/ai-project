#!/usr/bin/env node
/**
 * Nornia Uygulama Eğitim Videoları v2 — 100% Ses-Görüntü Senkronlu Gerçek Uygulama Kaydedici
 * ==========================================================================================
 * - `beats_timing_tr.json` dosyasındaki her alt-adımın (beat) gerçek MP3 süresini okur.
 * - Her beat için ilgili tıklamayı/ekran geçişini TAM beat başında yapar ve TAM `dur_ms + 250ms`
 *   boyunca canlı kare kaydeder -> 0ms ses/görüntü kayması!
 * - Video 1 (Web Telefon): Gerçek canlı https://app.nornia.com.tr Web arayüzü (38 beat)
 * - Video 2 (RUNA Masaüstü): Gerçek desktop/src/login/login.html, offline.html ve
 *   gerçek canlı https://app.nornia.com.tr/?desktop=1 (Runa Desktop modu — 16 beat)
 * - Video 3 (RUNA Mobil): Gerçek iOS Simulator `AIDAMobile.app` Login + gerçek canlı
 *   https://app.nornia.com.tr/?desktop=1&mobile=1 (393x852 mobil görünüm — 12 beat)
 */

import fs from "fs";
import os from "os";
import path from "path";
import { spawn, execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { getSharedProfileDir, ensureLiveLogin } from "./_shared_live_login.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const PBX_URL = (process.env.NORNIA_PBX_URL || "https://app.nornia.com.tr").replace(/\/+$/, "");
const PBX_USER = process.env.NORNIA_PBX_USER || "anl.acr@gmail.com";
const PBX_PASS = process.env.NORNIA_PBX_PASS || "test";
const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FFMPEG = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1";
const V2_ROOT = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_v2";
const SIM_SHOTS = path.join(V2_ROOT, "sim_shots");
const SHOTS_DIR = path.join(REPO_ROOT, "portals/docs-portal/public/screenshots");

const VIEW_W = 1280;
const VIEW_H = 800;
const BEAT_PAD_MS = 250;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TIMING = JSON.parse(fs.readFileSync(path.join(V2_ROOT, "beats_timing_tr.json"), "utf-8"));

function beatDurMs(slug, beatId) {
  const b = TIMING?.[slug]?.[beatId];
  return (b ? b.dur_ms : 5000) + BEAT_PAD_MS;
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.addEventListener("open", res); this.ws.addEventListener("error", rej); });
    this.ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data.toString());
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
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
  async eval(expr) {
    const r = await this.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r?.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r?.result?.value;
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function waitForCdp(port) {
  for (let i = 0; i < 60; i++) {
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
  throw new Error(`Chrome CDP timeout on port ${port}`);
}

const OVERLAY_JS = `(() => {
  if (!window.__NORNIA_KEEP_THEME__) {
    try { document.documentElement.classList.remove("dark"); } catch {}
  }
  const maskStr = (raw) => String(raw)
    .replace(/(?<![0-9a-fA-F\\-])(?:\\+?90[\\s\\-\\.()]*)?0?\\(?((?:5\\d{2}|850|2\\d{2}|3\\d{2}|4\\d{2}))\\)?[\\s\\-\\.]*(\\d{3})[\\s\\-\\.]*(\\d{2})[\\s\\-\\.]*(\\d{2})(?![0-9a-fA-F\\-])/g, (_, p1, _p2, p3, p4) => "0" + p1 + "***" + p3 + p4)
    .replace(/\\/api\\/prov\\/[A-Za-z0-9_-]{12,}/g, "/api/prov/ORNEK-PROV-TOKEN");

  window.__norniaMaskAll = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement;
      if (!p || p.tagName === "SCRIPT" || p.tagName === "STYLE" || p.closest("#nv-live-layer")) continue;
      const v = n.nodeValue;
      if (v && (/\\d{7,}/.test(v.replace(/[\\s\\-\\.()+]/g, "")) || v.includes("/api/prov/"))) {
        const m = maskStr(v);
        if (m !== v) n.nodeValue = m;
      }
    }
    document.querySelectorAll('input[type="password"]').forEach((e) => {
      try { if (e.value && !e.dataset.demoSafe) e.value = ""; } catch {}
    });
  };
  window.__norniaMaskAll();
  if (!window.__norniaMaskObs) {
    window.__norniaMaskObs = new MutationObserver(() => { try { window.__norniaMaskAll(); } catch {} });
    window.__norniaMaskObs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  let layer = document.getElementById("nv-live-layer");
  if (!layer) {
    const st = document.createElement("style");
    st.id = "nv-live-css";
    st.textContent = \`
      #nv-live-layer { position: fixed; inset: 0; pointer-events: none; z-index: 999999; }
      #nv-cur { position: fixed; left: 50%; top: 50%; width: 28px; height: 28px; transform: translate(-4px, -4px); transition: left 0.52s cubic-bezier(0.22,1,0.36,1), top 0.52s cubic-bezier(0.22,1,0.36,1), opacity 0.2s ease; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.4)); }
      #nv-rip { position: fixed; width: 46px; height: 46px; border-radius: 9999px; border: 3px solid #10b981; background: rgba(16,185,129,0.25); transform: translate(-50%, -50%) scale(0.2); opacity: 0; }
      #nv-ring { position: fixed; border-radius: 14px; border: 2.5px solid rgba(16,185,129,0.92); box-shadow: 0 0 0 5px rgba(16,185,129,0.18); opacity: 0; transition: all 0.35s cubic-bezier(0.22,1,0.36,1); }
    \`;
    document.head.appendChild(st);
    layer = document.createElement("div");
    layer.id = "nv-live-layer";
    layer.innerHTML = \`
      <div id="nv-ring"></div>
      <div id="nv-rip"></div>
      <svg id="nv-cur" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4.5 3.5L23.5 13.2L15.2 15.8L12.1 24L4.5 3.5Z" fill="#10b981" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
      </svg>
    \`;
    document.body.appendChild(layer);
  }

  window.__nvl = {
    move(x, y) {
      const c = document.getElementById("nv-cur");
      if (c) { c.style.left = Math.round(x) + "px"; c.style.top = Math.round(y) + "px"; }
    },
    ripple(x, y) {
      const r = document.getElementById("nv-rip");
      if (!r) return;
      r.style.transition = "none";
      r.style.left = Math.round(x) + "px";
      r.style.top = Math.round(y) + "px";
      r.style.opacity = "0.95";
      r.style.transform = "translate(-50%, -50%) scale(0.2)";
      void r.offsetWidth;
      r.style.transition = "transform 0.42s cubic-bezier(0.16,1,0.3,1), opacity 0.42s ease";
      r.style.transform = "translate(-50%, -50%) scale(1.5)";
      r.style.opacity = "0";
    },
    highlightRect(rect) {
      const rg = document.getElementById("nv-ring");
      if (!rg) return;
      if (!rect) { rg.style.opacity = "0"; return; }
      rg.style.left = Math.max(2, rect.left - 3) + "px";
      rg.style.top = Math.max(2, rect.top - 3) + "px";
      rg.style.width = Math.min(window.innerWidth - 8, rect.width + 6) + "px";
      rg.style.height = Math.min(window.innerHeight - 8, rect.height + 6) + "px";
      rg.style.opacity = "1";
    },
    clearHighlight() {
      const rg = document.getElementById("nv-ring");
      if (rg) rg.style.opacity = "0";
    },
    findBtn(textOrTitle, scope = "body", exact = false) {
      const q = String(textOrTitle).toLocaleLowerCase("tr-TR");
      const root = document.querySelector(scope) || document.body;
      const els = Array.from(root.querySelectorAll('button, [role="tab"], a'));
      for (const el of els) {
        if (el.closest("#nv-live-layer")) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 10 || r.height < 10 || r.bottom < 0 || r.top > window.innerHeight) continue;
        const t = (el.innerText || "").replace(/\\s+/g, " ").trim().toLocaleLowerCase("tr-TR");
        const ti = (el.getAttribute("title") || el.getAttribute("aria-label") || "").toLocaleLowerCase("tr-TR");
        if (exact ? (t === q || ti === q) : (t.includes(q) || ti.includes(q))) {
          return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), left: r.left, top: r.top, width: r.width, height: r.height, el };
        }
      }
      return null;
    },
    hoverAndClick(textOrTitle, scope = "body", exact = false) {
      const hit = window.__nvl.findBtn(textOrTitle, scope, exact);
      if (!hit) return false;
      window.__nvl.move(hit.x, hit.y);
      window.__nvl.highlightRect(hit);
      window.__nvl.ripple(hit.x, hit.y);
      try { hit.el.click(); } catch {}
      return true;
    },
    hoverOnly(textOrTitle, scope = "body", exact = false) {
      const hit = window.__nvl.findBtn(textOrTitle, scope, exact);
      if (!hit) return false;
      window.__nvl.move(hit.x, hit.y);
      window.__nvl.highlightRect(hit);
      return true;
    }
  };
})()`;

const DESKTOP_CHROME_JS = `(() => {
  if (document.getElementById('runa-mac-titlebar')) return;
  const bar = document.createElement('div');
  bar.id = 'runa-mac-titlebar';
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:26px;background:linear-gradient(180deg,#1e293b,#0f172a);border-bottom:1px solid rgba(148,163,184,0.22);display:flex;align-items:center;justify-content:space-between;padding:0 12px;z-index:999990;font-family:-apple-system,BlinkMacSystemFont,sans-serif;user-select:none;';
  bar.innerHTML = '<div style="display:flex;align-items:center;gap:7px;"><span style="width:11px;height:11px;border-radius:999px;background:#ff5f57;display:inline-block;"></span><span style="width:11px;height:11px;border-radius:999px;background:#febc2e;display:inline-block;"></span><span style="width:11px;height:11px;border-radius:999px;background:#28c840;display:inline-block;"></span></div><div style="font-size:11px;font-weight:700;color:#cbd5e1;letter-spacing:0.02em;">Runa Masaüstü v2.9.5 — Kurumsal Temsilci Uygulaması</div><div style="font-size:10px;font-weight:700;color:#34d399;">● Sistem Tepsisi Aktif</div>';
  document.body.appendChild(bar);
  document.body.style.paddingTop = '26px';
})()`;

async function ensureOverlay(cdp, withDesktopChrome = false, keepTheme = false) {
  if (keepTheme) await cdp.eval(`window.__NORNIA_KEEP_THEME__ = true;`);
  await cdp.eval(OVERLAY_JS);
  if (withDesktopChrome) await cdp.eval(DESKTOP_CHROME_JS);
}

/**
 * Records a beat clip for EXACT `durMs` matching the pre-synthesized MP3 duration (0ms drift!).
 * If `mobileBezel` is true, each 393x852 mobile frame is saved at native mobile size and framed inside
 * a 1280x800 studio iPhone frame during ffmpeg encode!
 */
async function captureBeat(cdp, slug, beatId, actions = [], opts = {}) {
  const dir = path.join(V2_ROOT, "clips", slug);
  fs.mkdirSync(dir, { recursive: true });
  const outMp4 = path.join(dir, `${beatId}.mp4`);
  const durMs = beatDurMs(slug, beatId);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nornia_v2_"));
  const entries = [];
  let idx = 0;
  const start = Date.now();
  let lastTs = start;
  const pending = actions.map((a) => ({
    atMs: typeof a.atFrac === "number" ? Math.round(durMs * a.atFrac) : (a.atMs || 0),
    run: a.run,
    done: false,
  }));

  try {
    await ensureOverlay(cdp, Boolean(opts.desktopChrome), Boolean(opts.mobileFrame));
    while (true) {
      const now = Date.now();
      const elapsed = now - start;
      for (const act of pending) {
        if (!act.done && elapsed >= act.atMs) {
          act.done = true;
          try { await act.run(); } catch (e) { console.log(`    [${beatId} warn]`, e?.message || e); }
        }
      }
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 86 });
      const framePath = path.join(tmpDir, `f_${String(idx).padStart(4, "0")}.jpg`);
      const buf = Buffer.from(data, "base64");
      fs.writeFileSync(framePath, buf);
      if (opts.saveThumb && idx === 1) {
        fs.writeFileSync(path.join(dir, "thumb.jpg"), buf);
      }
      const tNow = Date.now();
      const dt = Math.max(0.05, (tNow - lastTs) / 1000);
      if (entries.length > 0) entries[entries.length - 1].dur = dt;
      entries.push({ file: framePath, dur: 0.12 });
      lastTs = tNow;
      idx++;
      if (tNow - start >= durMs) break;
      await sleep(75);
    }

    // Clamp final frame duration so total clip duration matches durMs to the millisecond!
    const sumBeforeLast = entries.slice(0, -1).reduce((a, b) => a + b.dur, 0);
    const targetSec = durMs / 1000;
    if (entries.length > 0) {
      entries[entries.length - 1].dur = Math.max(0.05, targetSec - sumBeforeLast);
    }

    const flist = path.join(tmpDir, "frames.txt");
    const lines = [];
    for (const e of entries) {
      lines.push(`file '${e.file}'`);
      lines.push(`duration ${e.dur.toFixed(4)}`);
    }
    if (entries.length > 0) lines.push(`file '${entries[entries.length - 1].file}'`);
    fs.writeFileSync(flist, lines.join("\n") + "\n", "utf-8");

    const vf = opts.mobileFrame
      ? // Place real 393x852 mobile recording cleanly centered on a dark emerald-slate 1280x800 studio backdrop with crisp bezel padding
        `scale=-2:626:flags=lanczos,pad=iw+16:ih+16:8:8:color=#1e293b,pad=${VIEW_W}:${VIEW_H}:(ow-iw)/2:62:color=#0b1324,fps=24,format=yuv420p`
      : `scale=${VIEW_W}:${VIEW_H}:flags=lanczos,fps=24,format=yuv420p`;

    execFileSync(
      FFMPEG,
      [
        "-y", "-f", "concat", "-safe", "0", "-i", flist,
        "-vf", vf,
        "-t", targetSec.toFixed(3),
        "-c:v", "libx264", "-preset", "fast", "-crf", "21",
        outMp4,
      ],
      { stdio: "ignore" }
    );
    console.log(`  [BEAT] ${slug}/${beatId}.mp4 (${idx}f, exact ${targetSec.toFixed(2)}s)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function injectWebphoneState(cdp, { wpPatch, acwPatch, audioPatch, noteText, disposition }) {
  return await cdp.eval(`(() => {
    function findWebphoneFiber() {
      const all = document.querySelectorAll('main *, #__next *');
      for (const el of all) {
        const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
        if (!fk) continue;
        let f = el[fk];
        let depth = 0;
        while (f && depth < 60) {
          let h = f.memoizedState;
          let hasWp = false, hasAcw = false;
          while (h) {
            const s = h.memoizedState;
            if (s && typeof s === 'object' && 'callStatus' in s && 'registered' in s && 'isWebphoneScreenActive' in s) hasWp = true;
            if (s && typeof s === 'object' && 'active' in s && 'remaining' in s && 'queueName' in s && 'duration' in s) hasAcw = true;
            h = h.next;
          }
          if (hasWp && hasAcw) return { fiber: f };
          f = f.return;
          depth++;
        }
      }
      return null;
    }
    const found = findWebphoneFiber();
    if (!found) return 'ERR:no_fiber';
    const hooks = [];
    let h = found.fiber.memoizedState;
    while (h) { hooks.push(h); h = h.next; }
    const wpHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'callStatus' in x.memoizedState && 'registered' in x.memoizedState);
    const acwHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'active' in x.memoizedState && 'remaining' in x.memoizedState && 'queueName' in x.memoizedState);
    const audioHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'micLevel' in x.memoizedState && 'speakerLevel' in x.memoizedState);
    const dispListIdx = hooks.findIndex(x => Array.isArray(x.memoizedState) && x.memoizedState.includes('Satış Yapıldı'));

    const wpPatch = ${JSON.stringify(wpPatch || null)};
    const acwPatch = ${JSON.stringify(acwPatch || null)};
    const audioPatch = ${JSON.stringify(audioPatch || null)};
    const noteText = ${JSON.stringify(noteText ?? null)};
    const disposition = ${JSON.stringify(disposition ?? null)};

    if (wpPatch && wpHook?.queue) {
      if (!window.__origWpDispatch) {
        window.__origWpDispatch = wpHook.queue.dispatch;
        wpHook.queue.dispatch = () => {};
      }
      window.__origWpDispatch(prev => ({ ...prev, ...wpPatch }));
    }
    if (acwPatch && acwHook?.queue) {
      if (!window.__origAcwDispatch) {
        window.__origAcwDispatch = acwHook.queue.dispatch;
        acwHook.queue.dispatch = () => {};
      }
      window.__origAcwDispatch(prev => ({ ...prev, ...acwPatch }));
    }
    if (audioPatch && audioHook?.queue) {
      if (!window.__origAudioDispatch) {
        window.__origAudioDispatch = audioHook.queue.dispatch;
        audioHook.queue.dispatch = () => {};
      }
      window.__origAudioDispatch(prev => ({ ...prev, ...audioPatch }));
    }
    if (dispListIdx >= 0) {
      const selHook = hooks[dispListIdx + 2];
      const noteHook = hooks[dispListIdx + 3];
      if (disposition !== null && selHook?.queue?.dispatch) selHook.queue.dispatch(disposition);
      if (noteText !== null && noteHook?.queue?.dispatch) noteHook.queue.dispatch(noteText);
    }
    return 'OK';
  })()`);
}

async function closeAllModals(cdp) {
  await cdp.eval(`(() => {
    for (let pass = 0; pass < 3; pass++) {
      const btns = Array.from(document.querySelectorAll('div[class*="fixed"] button'));
      for (const b of btns) {
        const t = (b.innerText || '').trim();
        if (b.querySelector('svg.lucide-x') || /^(kapat|vazgeç)$/i.test(t) || t.includes('Anladım')) {
          b.click();
        }
      }
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  })()`);
  await sleep(450);
}

function fileDataUri(absPath) {
  const ext = path.extname(absPath).toLowerCase();
  const mime = ext === ".png" ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${fs.readFileSync(absPath).toString("base64")}`;
}

async function renderShowcasePage(cdp, { shotPath, shot2Path = null, title, badge, bullets = [], phoneMode = false }) {
  const s1 = fileDataUri(shotPath);
  const s2 = shot2Path ? fileDataUri(shot2Path) : null;
  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
    * { box-sizing:border-box; margin:0; padding:0; font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif; }
    body { width:1280px; height:800px; background:radial-gradient(circle at 15% 15%,#064e3b 0%,#0f172a 52%,#020617 100%); color:#f8fafc; overflow:hidden; }
    .wrap { width:100%; height:100%; padding:62px 44px 100px; display:flex; align-items:center; justify-content:center; gap:30px; }
    .frame { position:relative; overflow:hidden; box-shadow:0 28px 64px rgba(0,0,0,0.6); border:2px solid rgba(52,211,153,0.42); background:#0b1120; }
    .frame.wide { width:760px; height:596px; border-radius:20px; }
    .frame.phone { width:300px; height:636px; border-radius:42px; border:7px solid #1e293b; box-shadow:0 0 0 2px rgba(52,211,153,0.45),0 28px 64px rgba(0,0,0,0.65); }
    .frame img { width:100%; height:100%; object-fit:${phoneMode ? "cover" : "contain"}; transition:opacity 0.6s ease; }
    .frame img.img2 { position:absolute; inset:0; opacity:0; }
    .frame img.img2.show { opacity:1; }
    .side { width:${phoneMode ? "470px" : "410px"}; display:flex; flex-direction:column; gap:13px; }
    .pill { display:inline-flex; padding:6px 14px; border-radius:999px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.45); color:#6ee7b7; font-size:11px; font-weight:800; width:fit-content; }
    .stitle { font-size:25px; font-weight:900; line-height:1.22; }
    .co { background:rgba(15,23,42,0.82); border:1px solid rgba(148,163,184,0.22); border-left:4px solid #10b981; border-radius:14px; padding:13px 16px; transition:all 0.4s ease; }
    .co.active { border-color:rgba(52,211,153,0.8); background:rgba(16,185,129,0.14); transform:translateX(5px); }
    .co h4 { font-size:14px; font-weight:800; color:#34d399; margin-bottom:4px; }
    .co p { font-size:13px; color:#cbd5e1; line-height:1.45; }
  </style></head><body><div class="wrap">
    <div class="frame ${phoneMode ? "phone" : "wide"}">
      <img src="${s1}" id="img1" />
      ${s2 ? `<img src="${s2}" id="img2" class="img2" />` : ""}
    </div>
    <div class="side">
      <div class="pill">${badge}</div>
      <div class="stitle">${title}</div>
      ${bullets.map((b, i) => `<div class="co ${i === 0 ? "active" : ""}" id="co-${i}"><h4>${b.h}</h4><p>${b.p}</p></div>`).join("")}
    </div>
  </div></body></html>`;
  const f = path.join(os.tmpdir(), `nornia_v2_stage_${Date.now()}_${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(f, html, "utf-8");
  await cdp.send("Page.navigate", { url: "file://" + f });
  await sleep(600);
  await ensureOverlay(cdp);
  return f;
}

async function launchChrome(port, profileDir, opts = {}) {
  const w = opts.width || VIEW_W;
  const h = opts.height || VIEW_H;
  const proc = spawn(
    CHROME,
    [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--ignore-certificate-errors",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
      "--allow-file-access-from-files",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      `--window-size=${w},${h}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  const wsUrl = await waitForCdp(port);
  const cdp = new CDPClient(wsUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: w,
    height: h,
    deviceScaleFactor: opts.scale || 1.25,
    mobile: Boolean(opts.mobile),
  });
  if (opts.mobile) {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "light" }],
    });
    await cdp.send("Network.enable");
    await cdp.send("Network.setUserAgentOverride", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 RunaMobile/2.9.4",
    });
  }
  return { proc, cdp };
}

async function openAvatarMenu(cdp) {
  await cdp.eval(`(() => {
    const header = document.querySelector('header');
    const av = Array.from(header?.querySelectorAll('button') || []).find(b => (b.innerText || '').includes('Anıl') || (b.innerText || '').includes('Müsait') || (b.innerText || '').includes('ANIL'));
    if (av) { const r = av.getBoundingClientRect(); window.__nvl.move(r.left+r.width/2, r.top+r.height/2); window.__nvl.highlightRect(r); window.__nvl.ripple(r.left+r.width/2, r.top+r.height/2); av.click(); }
  })()`);
}

async function openProfileModal(cdp) {
  const isOpen = await cdp.eval(`Boolean(document.querySelector('.aida-settings-modal-sidebar'))`);
  if (!isOpen) {
    await openAvatarMenu(cdp);
    await sleep(550);
    await cdp.eval(`window.__nvl.hoverAndClick('Profil Ayarları', 'header')`);
    await sleep(900);
  }
}

async function recordWebPhoneV2(cdp) {
  const SLUG = "uygulama-web-telefon-egitimi";
  console.log("\n========================================================");
  console.log("  VIDEO 1/3 (v2): WEB TELEFON & ÇAĞRI PANELİ (38 Beat)");
  console.log("========================================================");

  // Ch 1: Real Web Login in clean incognito Chrome (2 synced beats!)
  {
    const tmpP = fs.mkdtempSync(path.join(os.tmpdir(), "nornia_v2_login_"));
    const { proc, cdp: lcdp } = await launchChrome(9365, tmpP);
    try {
      await lcdp.send("Page.navigate", { url: `${PBX_URL}/login` });
      await sleep(2300);
      await captureBeat(lcdp, SLUG, "w01_login_open", [
        {
          atFrac: 0.45,
          run: async () => lcdp.eval(`(() => {
            const inp = document.querySelector('input[placeholder*="Kullanıcı"], input[type="email"], input[type="text"]');
            if (inp) {
              const r = inp.getBoundingClientRect();
              window.__nvl.move(r.left+r.width/2, r.top+r.height/2);
              window.__nvl.highlightRect(r);
              Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, 'temsilci@firma.com.tr');
              inp.dispatchEvent(new Event('input', { bubbles: true }));
            }
          })()`),
        },
      ], { saveThumb: true });

      await captureBeat(lcdp, SLUG, "w01_login_pass", [
        {
          atFrac: 0.1,
          run: async () => lcdp.eval(`(() => {
            const pw = document.querySelector('input[type="password"]');
            if (pw) {
              pw.dataset.demoSafe = '1';
              const r = pw.getBoundingClientRect();
              window.__nvl.move(r.left+r.width/2, r.top+r.height/2);
              window.__nvl.highlightRect(r);
              Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(pw, '••••••••••');
              pw.dispatchEvent(new Event('input', { bubbles: true }));
            }
          })()`),
        },
        { atFrac: 0.35, run: async () => lcdp.eval(`window.__nvl.hoverOnly('Giriş Yap')`) },
        { atFrac: 0.72, run: async () => lcdp.eval(`window.__nvl.hoverOnly('Şifremi Unuttum')`) },
      ]);
    } finally {
      lcdp.close();
      try { proc.kill("SIGKILL"); } catch {}
      await sleep(300);
      try { fs.rmSync(tmpP, { recursive: true, force: true }); } catch {}
    }
  }

  // Ch 2: Call Panel -> Pano & Temsilci Oturumu
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=cagri-merkezi` });
  await sleep(2500);
  await ensureOverlay(cdp);

  await captureBeat(cdp, SLUG, "w02_pano", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Pano', 'main', true)`) },
    { atFrac: 0.45, run: async () => cdp.eval(`(() => { window.__nvl.move(580, 230); window.__nvl.clearHighlight(); })()`) },
    { atFrac: 0.75, run: async () => cdp.eval(`window.__nvl.move(880, 230)`) },
  ]);

  await captureBeat(cdp, SLUG, "w02_session", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sistem Girişi Yap', 'main') || window.__nvl.hoverOnly('Mola', 'main')`) },
    { atFrac: 0.6, run: async () => cdp.eval(`window.__nvl.move(280, 710)`) },
  ]);

  // Ch 3: Temsilciler, Hızlı Arama, Kayıp Çağrı — each gets its OWN exact synced beat!
  await captureBeat(cdp, SLUG, "w03_temsilciler", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Temsilciler', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);
  await captureBeat(cdp, SLUG, "w03_hizli_arama", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Hızlı Arama', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);
  await captureBeat(cdp, SLUG, "w03_kayip_cagri", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Kayıp Çağrı', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);

  // Ch 4: Rehber, Geçmiş, Sesli Posta, Sohbet, Masa Telefonum — each its OWN exact synced beat!
  await captureBeat(cdp, SLUG, "w04_rehber", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Rehber', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);
  await captureBeat(cdp, SLUG, "w04_gecmis", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Çağrı Geçmişi', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);
  await captureBeat(cdp, SLUG, "w04_sesli_posta", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Sesli Posta', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);
  await captureBeat(cdp, SLUG, "w04_sohbet", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Sohbet', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);
  await captureBeat(cdp, SLUG, "w04_masa_tel", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Masa Telefonum', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(640, 290); window.__nvl.clearHighlight(); })()`) },
  ]);

  // Collapse outer left admin sidebar BEFORE Web Telefon Idle so Dialpad + Son Görüşmeler + Hızlı Rehber have spacious full width!
  await cdp.eval(`(() => {
    const aside = document.querySelector('aside');
    const toggleBtn = aside && Array.from(aside.querySelectorAll('button')).find(b => {
      const t = (b.getAttribute('title') || '').toLowerCase();
      return t.includes('daralt') || t.includes('gizle') || b.querySelector('svg.lucide-panel-left-close');
    });
    if (toggleBtn) toggleBtn.click();
  })()`);
  await sleep(450);

  // Ch 5: Web Telefon Idle & System Diagnostics
  await captureBeat(cdp, SLUG, "w05_idle", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Web Telefon', 'main', true)`) },
    { atFrac: 0.45, run: async () => cdp.eval(`(() => { window.__nvl.move(420, 360); window.__nvl.clearHighlight(); })()`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.move(860, 300)`) },
  ]);

  await captureBeat(cdp, SLUG, "w05_diag", [
    { atFrac: 0.32, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Web Telefon Sistem Kontrolü', 'main')`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.move(640, 420)`) },
  ]);
  await closeAllModals(cdp);

  // Freeze timers for Active Call beats
  await cdp.eval(`(() => {
    const maxId = setTimeout(() => {}, 0);
    for (let i = 1; i <= maxId; i++) { clearInterval(i); clearTimeout(i); }
    window.setInterval = () => 0;
  })()`);
  await sleep(350);

  // Ch 6: Ringing
  await injectWebphoneState(cdp, {
    wpPatch: {
      registered: true, isWebphoneScreenActive: true, callStatus: "Ringing",
      remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
      callDuration: 0, isMuted: false, isOnHold: false, activeLineId: "line-1",
      lines: [{ id: "line-1", lineNumber: 1, callStatus: "Ringing", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 0, isMuted: false, isOnHold: false }],
    },
    acwPatch: { active: false, remaining: 0, duration: 30, queueName: "" },
  });
  await sleep(350);
  await captureBeat(cdp, SLUG, "w06_ringing", [
    { atFrac: 0.2, run: async () => cdp.eval(`window.__nvl.move(740, 260)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`window.__nvl.hoverOnly('360° Kart', 'main')`) },
    { atFrac: 0.8, run: async () => cdp.eval(`window.__nvl.hoverOnly('Yanıtla', 'main')`) },
  ]);

  // Ch 7: Active InCall (3 synced beats: basic -> kvkk/flip -> dtmf!)
  await injectWebphoneState(cdp, {
    wpPatch: {
      registered: true, isWebphoneScreenActive: true, callStatus: "InCall",
      remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
      callDuration: 84, isMuted: false, isOnHold: false, activeLineId: "line-1",
      lines: [{ id: "line-1", lineNumber: 1, callStatus: "InCall", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 84, isMuted: false, isOnHold: false }],
    },
    audioPatch: { micLevel: 68, speakerLevel: 54 },
    acwPatch: { active: false, remaining: 0, duration: 30, queueName: "" },
    noteText: "Müşteri mevcut paket yükseltme bilgisi talep etti.",
    disposition: "Bilgi Verildi",
  });
  await sleep(350);
  await captureBeat(cdp, SLUG, "w07_basic", [
    { atFrac: 0.15, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sonlandır', 'main')`) },
    { atFrac: 0.42, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sessiz', 'main')`) },
    { atFrac: 0.62, run: async () => cdp.eval(`window.__nvl.hoverOnly('Beklet', 'main')`) },
    { atFrac: 0.82, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Gürültü', 'main')`) },
  ]);
  await captureBeat(cdp, SLUG, "w07_kvkk_flip", [
    { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.hoverOnly('KVKK', 'main')`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.hoverOnly('Cihaz Değiş', 'main')`) },
  ]);
  await captureBeat(cdp, SLUG, "w07_dtmf", [
    { atFrac: 0.3, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Tuşlar', 'main')`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.move(930, 500)`) },
  ]);
  await cdp.eval(`window.__nvl.hoverAndClick('Tuşlar', 'main')`);
  await sleep(200);

  // Ch 8: Transfer (2 exact beats: Blind -> Attended)
  await captureBeat(cdp, SLUG, "w08_transfer_blind", [
    { atMs: 250, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Transfer', 'main')`) },
    { atFrac: 0.58, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kontrolsüz', 'main')`) },
  ]);
  await captureBeat(cdp, SLUG, "w08_transfer_attended", [
    { atFrac: 0.22, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kontrollü', 'main') || window.__nvl.hoverOnly('Danışmalı', 'main')`) },
  ]);
  await cdp.eval(`window.__nvl.hoverAndClick('Transfer', 'main')`);
  await sleep(200);

  // Ch 9: Conference + Dual Line (2 exact beats!)
  await captureBeat(cdp, SLUG, "w09_conf", [
    { atMs: 250, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Konferans', 'main')`) },
    { atFrac: 0.65, run: async () => cdp.eval(`window.__nvl.move(820, 420)`) },
  ]);
  await cdp.eval(`window.__nvl.hoverAndClick('Konferans', 'main')`);
  await injectWebphoneState(cdp, {
    wpPatch: {
      callStatus: "InCall", remoteNumber: "1005", remoteDisplayName: "Murat Battal (Dahili 1005)",
      activeLineId: "line-2", callDuration: 18,
      lines: [
        { id: "line-1", lineNumber: 1, callStatus: "InCall", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 102, isMuted: false, isOnHold: true },
        { id: "line-2", lineNumber: 2, callStatus: "InCall", remoteNumber: "1005", remoteDisplayName: "Murat Battal", queueName: "", callDuration: 18, isMuted: false, isOnHold: false },
      ],
    },
    audioPatch: { micLevel: 62, speakerLevel: 48 },
  });
  await sleep(300);
  await captureBeat(cdp, SLUG, "w09_dualline", [
    { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.move(620, 145)`) },
    { atFrac: 0.68, run: async () => cdp.eval(`window.__nvl.move(900, 145)`) },
  ]);

  // Ch 12: ACW (capture while still on WebPhone before reload)
  await injectWebphoneState(cdp, {
    wpPatch: { callStatus: "Idle", remoteNumber: "", remoteDisplayName: "", queueName: "", callDuration: 0, lines: [] },
    acwPatch: { active: true, remaining: 24, duration: 30, queueName: "Satış Kuyruğu", callId: "demo-acw-1", callerNumber: "0532***1234", callerName: "Ahmet Yılmaz" },
    disposition: "Teklif İletildi",
    noteText: "Müşteriye teklif iletildi, yarın 10:00'da geri arama planlandı.",
  });
  await sleep(350);
  await captureBeat(cdp, SLUG, "w12_acw", [
    { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.hoverOnly('Bilgi Verildi', 'main') || window.__nvl.move(760, 290)`) },
    { atFrac: 0.52, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Not Çıkar', 'main')`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.hoverOnly('Geri Arama Planla', 'main')`) },
    { atFrac: 0.88, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kaydet', 'main')`) },
  ]);

  // Ch 13-15: Avatar Menu & ALL 11 Profile Settings tabs — EVERY SINGLE TAB gets its OWN exact synced beat!
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=santral-panosu` });
  await sleep(2300);
  await ensureOverlay(cdp);

  await captureBeat(cdp, SLUG, "w13_avatar", [
    { atMs: 250, run: async () => openAvatarMenu(cdp) },
    { atFrac: 0.68, run: async () => cdp.eval(`window.__nvl.hoverOnly('Profil Ayarları', 'header')`) },
  ]);
  await cdp.eval(`window.__nvl.hoverAndClick('Profil Ayarları', 'header')`);
  await sleep(950);

  const profBeats = [
    ["w13_tab1_avatar", "Avatar & Tema"],
    ["w13_tab2_landing", "Başlangıç Ekranı"],
    ["w13_tab3_profiles", "Profiller & Yönlendirme"],
    ["w13_tab4_hardware", "Donanım"],
    ["w14_tab5_shortcuts", "Klavye Kısayolları"],
    ["w14_tab6_hotdesk", "Ortak Masa Telefonu"],
    ["w14_tab7_security", "Güvenlik"],
    ["w14_tab8_apps", "Uygulamalar & İndir"],
    ["w15_tab9_cpanel", "Çağrı Paneli"],
    ["w15_tab10_topbar", "Üst Bar Özelleştirme"],
    ["w15_tab11_wallboard", "Temsilci İzleme Paneli"],
  ];
  for (const [bid, label] of profBeats) {
    await captureBeat(cdp, SLUG, bid, [
      {
        atMs: 150,
        run: async () =>
          cdp.eval(
            `window.__nvl.hoverAndClick(${JSON.stringify(label)}, '.aida-settings-modal-sidebar') || window.__nvl.hoverAndClick('Canlı İzleme Paneli', '.aida-settings-modal-sidebar')`
          ),
      },
      { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(740, 360); window.__nvl.clearHighlight(); })()`) },
    ]);
  }

  await closeAllModals(cdp);
  await captureBeat(cdp, SLUG, "w15_logout", [
    { atMs: 250, run: async () => openAvatarMenu(cdp) },
    { atFrac: 0.52, run: async () => cdp.eval(`window.__nvl.hoverOnly('Çıkış Yap', 'header')`) },
  ]);

  // Ch 10 & 11: Real high-res Live Translate popup & Document PiP showcase
  let tmp = await renderShowcasePage(cdp, {
    shotPath: path.join(SHOTS_DIR, "v316/shot_3_popup.png"),
    title: "Geniş Canlı Yapay Zeka Çeviri Penceresi",
    badge: "CANLI ÇEVİRİ • 9 DİL",
    bullets: [
      { h: "1. Üst KVKK, Sessiz ve Beklet Şeridi", p: "Pencereyi kapatmadan sessize alın, bekletin veya KVKK ses kaydını duraklatın." },
      { h: "2. Otomatik Müşteri Bilgilendirme Anonsu", p: "Çeviri açıldığında müşteriye kendi dilinde bilgilendirme anonsu otomatik okunur." },
      { h: "3. 3 Modlu Dinleme & Yazı Boyutu", p: "Orijinal, Orijinal + Türkçe veya Sadece Türkçe sesli dinleme modunu ⚙ menüden seçin." },
    ],
  });
  await captureBeat(cdp, SLUG, "w10_translate", [
    { atFrac: 0.25, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===0))`) },
    { atFrac: 0.55, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===1))`) },
    { atFrac: 0.8, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===2))`) },
  ]);
  fs.rmSync(tmp, { force: true });

  tmp = await renderShowcasePage(cdp, {
    shotPath: path.join(SHOTS_DIR, "v316/shot_1_pip.png"),
    title: "Ses İzi, Süpervizör SOS & Yüzen PiP Telefon",
    badge: "SES İZİ • SOS • DOCUMENT PiP",
    bullets: [
      { h: "1. 3 Saniyede Biyometrik Ses İzi", p: "Görüşme kesilmeden arayan kişinin akustik ses doğrulaması yapılır." },
      { h: "2. Süpervizör Sessiz Yardım İste (SOS)", p: "Müşteriye belli etmeden süpervizöre canlı destek alarmı gönderin." },
      { h: "3. Her Zaman Üstte Yüzen Mini Telefon", p: "CRM veya Excel'e geçtiğinizde otomatik açılır; Çeviri'ye basınca dikey genişler." },
    ],
  });
  await captureBeat(cdp, SLUG, "w11_pip_sos", [
    { atFrac: 0.2, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===0))`) },
    { atFrac: 0.52, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===1))`) },
    { atFrac: 0.78, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===2))`) },
  ]);
  fs.rmSync(tmp, { force: true });
}

async function recordDesktopV2(cdp) {
  const SLUG = "uygulama-runa-masaustu-egitimi";
  console.log("\n========================================================");
  console.log("  VIDEO 2/3 (v2): GERÇEK RUNA MASAÜSTÜ (/?desktop=1) (16 Beat)");
  console.log("========================================================");

  // d01_download: Live Uygulamalar & İndir tab
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=santral-panosu` });
  await sleep(2200);
  await ensureOverlay(cdp);
  await openProfileModal(cdp);
  await cdp.eval(`window.__nvl.hoverAndClick('Uygulamalar & İndir', '.aida-settings-modal-sidebar')`);
  await sleep(700);
  await captureBeat(cdp, SLUG, "d01_download", [
    { atFrac: 0.35, run: async () => cdp.eval(`window.__nvl.hoverOnly('Windows', 'body') || window.__nvl.move(580, 340)`) },
    { atFrac: 0.7, run: async () => cdp.eval(`window.__nvl.hoverOnly('macOS', 'body') || window.__nvl.move(780, 340)`) },
  ], { saveThumb: true });
  await closeAllModals(cdp);

  // d02_login_creds & d02_login_magic: REAL desktop/src/login/login.html with macOS RUNA titlebar!
  await cdp.send("Page.navigate", { url: "file://" + path.join(REPO_ROOT, "desktop/src/login/login.html") });
  await sleep(900);
  await captureBeat(cdp, SLUG, "d02_login_creds", [
    {
      atFrac: 0.25,
      run: async () => cdp.eval(`(() => {
        const h = document.getElementById('hostInput');
        if (h) { const r = h.getBoundingClientRect(); window.__nvl.move(r.left+120, r.top+20); window.__nvl.highlightRect(r); h.value = 'app.nornia.com.tr'; }
      })()`),
    },
    {
      atFrac: 0.6,
      run: async () => cdp.eval(`(() => {
        const u = document.getElementById('usernameInput');
        if (u) { const r = u.getBoundingClientRect(); window.__nvl.move(r.left+120, r.top+20); window.__nvl.highlightRect(r); u.value = '1000'; }
      })()`),
    },
  ], { desktopChrome: true });

  await captureBeat(cdp, SLUG, "d02_login_magic", [
    {
      atFrac: 0.2,
      run: async () => cdp.eval(`(() => {
        const b = document.getElementById('toggleMagicBoxBtn');
        if (b) {
          const r = b.getBoundingClientRect();
          window.__nvl.move(r.left+r.width/2, r.top+r.height/2);
          window.__nvl.highlightRect(r);
          window.__nvl.ripple(r.left+r.width/2, r.top+r.height/2);
          b.click();
          const box = document.getElementById('magicLoginBox');
          if (box) box.classList.remove('hidden');
          const m = document.getElementById('magicUrlInput');
          if (m) m.value = 'runa://login?token=ORNEK-KOLAY-GIRIS-LINKI';
        }
      })()`),
    },
    {
      atFrac: 0.7,
      run: async () => cdp.eval(`(() => {
        const cb = document.getElementById('autoStartCheck') || document.querySelector('input[type="checkbox"]');
        if (cb) { const r = cb.getBoundingClientRect(); window.__nvl.move(r.left+60, r.top+10); window.__nvl.highlightRect({left:r.left-6,top:r.top-6,width:240,height:28}); }
      })()`),
    },
  ], { desktopChrome: true });

  // d03_offline: REAL desktop/src/offline/offline.html
  await cdp.send("Page.navigate", { url: "file://" + path.join(REPO_ROOT, "desktop/src/offline/offline.html") });
  await sleep(800);
  await captureBeat(cdp, SLUG, "d03_offline", [
    { atFrac: 0.35, run: async () => cdp.eval(`window.__nvl.hoverOnly('Yeniden Dene') || window.__nvl.move(540, 520)`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sunucu Değiştir') || window.__nvl.move(740, 520)`) },
  ], { desktopChrome: true });

  // d03_tray_audio: Real RUNA Desktop overview + Tray/3 Audio Devices/WebHID showcase
  let tmp = await renderShowcasePage(cdp, {
    shotPath: path.join(SHOTS_DIR, "apps/runa-desktop-overview.jpg"),
    title: "Sistem Tepsisi, 3 Ses Aygıtı & USB WebHID Kulaklık",
    badge: "RUNA MASAÜSTÜ • DONANIM",
    bullets: [
      { h: "1. Sistem Tepsisi (Arka Plan Koruması)", p: "Pencere kapansa da uygulama uyutulmaz; gelen çağrılar anında çalar." },
      { h: "2. 3 Bağımsız Ses Aygıtı", p: "Mikrofon, görüşme kulaklığı ve harici zil hoparlörünü ayrı ayrı seçin." },
      { h: "3. USB Kulaklık (WebHID) & Sleep/Wake", p: "Jabra, Poly, Yealink fiziksel tuş/LED senkronu ve uykudan uyanınca otomatik SIP." },
    ],
  });
  await captureBeat(cdp, SLUG, "d03_tray_audio", [
    { atFrac: 0.2, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===0))`) },
    { atFrac: 0.5, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===1))`) },
    { atFrac: 0.78, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===2))`) },
  ]);
  fs.rmSync(tmp, { force: true });

  // NOW OPEN REAL RUNA DESKTOP WORKSPACE (`/?desktop=1`) — Runa branding, NO web admin sidebar!
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?desktop=1` });
  await sleep(2800);
  await ensureOverlay(cdp, true);

  await captureBeat(cdp, SLUG, "d04_pano_session", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Pano', 'main', true)`) },
    { atFrac: 0.55, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sistem Girişi Yap', 'main') || window.__nvl.hoverOnly('Mola', 'main')`) },
  ], { desktopChrome: true });

  await captureBeat(cdp, SLUG, "d04_tabs_tour", [
    { atFrac: 0.08, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Temsilciler', 'main', true)`) },
    { atFrac: 0.30, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Hızlı Arama', 'main', true)`) },
    { atFrac: 0.52, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Rehber', 'main', true)`) },
    { atFrac: 0.74, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Sohbet', 'main', true)`) },
  ], { desktopChrome: true });

  await captureBeat(cdp, SLUG, "d05_idle", [
    { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Web Telefon', 'main', true)`) },
    { atFrac: 0.5, run: async () => cdp.eval(`(() => { window.__nvl.move(480, 360); window.__nvl.clearHighlight(); })()`) },
  ], { desktopChrome: true });

  // Freeze timers for clean Desktop Active Call beats inside REAL `/?desktop=1`!
  await cdp.eval(`(() => {
    const maxId = setTimeout(() => {}, 0);
    for (let i = 1; i <= maxId; i++) { clearInterval(i); clearTimeout(i); }
    window.setInterval = () => 0;
  })()`);

  await injectWebphoneState(cdp, {
    wpPatch: {
      registered: true, isWebphoneScreenActive: true, callStatus: "Ringing",
      remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
      callDuration: 0, isMuted: false, isOnHold: false, activeLineId: "line-1",
      lines: [{ id: "line-1", lineNumber: 1, callStatus: "Ringing", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 0, isMuted: false, isOnHold: false }],
    },
    acwPatch: { active: false, remaining: 0, duration: 30, queueName: "" },
  });
  await sleep(300);
  await captureBeat(cdp, SLUG, "d05_ringing", [
    { atFrac: 0.35, run: async () => cdp.eval(`window.__nvl.hoverOnly('360° Kart', 'main')`) },
    { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.hoverOnly('Yanıtla', 'main')`) },
  ], { desktopChrome: true });

  await injectWebphoneState(cdp, {
    wpPatch: {
      registered: true, isWebphoneScreenActive: true, callStatus: "InCall",
      remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
      callDuration: 72, isMuted: false, isOnHold: false, activeLineId: "line-1",
      lines: [{ id: "line-1", lineNumber: 1, callStatus: "InCall", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 72, isMuted: false, isOnHold: false }],
    },
    audioPatch: { micLevel: 70, speakerLevel: 52 },
    acwPatch: { active: false, remaining: 0, duration: 30, queueName: "" },
  });
  await sleep(300);
  await captureBeat(cdp, SLUG, "d06_incall_main", [
    { atFrac: 0.15, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sessiz', 'main')`) },
    { atFrac: 0.35, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Gürültü', 'main')`) },
    { atFrac: 0.6, run: async () => cdp.eval(`window.__nvl.hoverOnly('KVKK', 'main')`) },
    { atFrac: 0.82, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Tuşlar', 'main')`) },
  ], { desktopChrome: true });
  await cdp.eval(`window.__nvl.hoverAndClick('Tuşlar', 'main')`);
  await sleep(200);

  await captureBeat(cdp, SLUG, "d07_transfer", [
    { atMs: 200, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Transfer', 'main')`) },
    { atFrac: 0.55, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kontrollü', 'main') || window.__nvl.hoverOnly('Kontrolsüz', 'main')`) },
  ], { desktopChrome: true });
  await cdp.eval(`window.__nvl.hoverAndClick('Transfer', 'main')`);
  await sleep(200);

  await captureBeat(cdp, SLUG, "d07_conf_dual", [
    { atMs: 200, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Konferans', 'main')`) },
    {
      atFrac: 0.52,
      run: async () => {
        await cdp.eval(`window.__nvl.hoverAndClick('Konferans', 'main')`);
        await injectWebphoneState(cdp, {
          wpPatch: {
            callStatus: "InCall", remoteNumber: "1005", remoteDisplayName: "Murat Battal",
            activeLineId: "line-2", callDuration: 15,
            lines: [
              { id: "line-1", lineNumber: 1, callStatus: "InCall", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 92, isMuted: false, isOnHold: true },
              { id: "line-2", lineNumber: 2, callStatus: "InCall", remoteNumber: "1005", remoteDisplayName: "Murat Battal", queueName: "", callDuration: 15, isMuted: false, isOnHold: false },
            ],
          },
        });
      },
    },
  ], { desktopChrome: true });

  await injectWebphoneState(cdp, {
    wpPatch: { callStatus: "Idle", remoteNumber: "", remoteDisplayName: "", queueName: "", callDuration: 0, lines: [] },
    acwPatch: { active: true, remaining: 22, duration: 30, queueName: "Satış Kuyruğu", callId: "demo-d-acw", callerNumber: "0532***1234", callerName: "Ahmet Yılmaz" },
    disposition: "Bilgi Verildi",
    noteText: "RUNA Masaüstü üzerinden destek bilgisi paylaşıldı.",
  });
  await sleep(300);
  await captureBeat(cdp, SLUG, "d08_acw_flip", [
    { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Not Çıkar', 'main')`) },
    { atFrac: 0.65, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kaydet', 'main')`) },
  ], { desktopChrome: true });

  // d09_profiles & d09_logout inside REAL `/?desktop=1`!
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?desktop=1` });
  await sleep(2300);
  await ensureOverlay(cdp, true);

  await openProfileModal(cdp);
  await captureBeat(cdp, SLUG, "d09_profiles", [
    { atFrac: 0.1, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Profiller & Yönlendirme', '.aida-settings-modal-sidebar')`) },
    { atFrac: 0.42, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Donanım', '.aida-settings-modal-sidebar')`) },
    { atFrac: 0.75, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Güvenlik', '.aida-settings-modal-sidebar')`) },
  ], { desktopChrome: true });
  await closeAllModals(cdp);

  await captureBeat(cdp, SLUG, "d09_logout", [
    { atMs: 250, run: async () => openAvatarMenu(cdp) },
    { atFrac: 0.55, run: async () => cdp.eval(`window.__nvl.hoverOnly('Çıkış Yap', 'header')`) },
  ], { desktopChrome: true });

  // d08_translate (real Live Translate popup showcase)
  tmp = await renderShowcasePage(cdp, {
    shotPath: path.join(SHOTS_DIR, "v316/shot_3_popup.png"),
    title: "RUNA Masaüstü — Canlı Yapay Zeka Çeviri",
    badge: "RUNA MASAÜSTÜ • 9 DİL ÇEVİRİ",
    bullets: [
      { h: "1. Geniş Canlı Çeviri Penceresi", p: "9 dilde çift yönlü anlık yazılı ve sesli tercüme akışı." },
      { h: "2. Üst Şeritten KVKK, Sessiz & Beklet", p: "Pencereyi kapatmadan görüşmenin tüm kontrollerini yönetin." },
    ],
  });
  await captureBeat(cdp, SLUG, "d08_translate", [
    { atFrac: 0.35, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===1))`) },
  ]);
  fs.rmSync(tmp, { force: true });
}

async function recordMobileV2(cdp) {
  const SLUG = "uygulama-runa-mobil-egitimi";
  console.log("\n========================================================");
  console.log("  VIDEO 3/3 (v2): GERÇEK RUNA MOBİL (iOS Sim + ?mobile=1) (12 Beat)");
  console.log("========================================================");

  // m01_real_ios_login: 100% REAL iOS Simulator screenshots from AIDAMobile.app!
  const simPerm = path.join(SIM_SHOTS, "ios_real_login_fresh.png");
  const simClean = path.join(SIM_SHOTS, "ios_real_login_clean.png");
  let tmp = await renderShowcasePage(cdp, {
    shotPath: simPerm,
    shot2Path: fs.existsSync(simClean) ? simClean : null,
    phoneMode: true,
    title: "RUNA Mobil — Gerçek iOS & Android Giriş Ekranı",
    badge: "RUNA MOBİL • GERÇEK UYGULAMA",
    bullets: [
      { h: "1. İlk Açılış İzinleri", p: "Mikrofon ve Bildirim izinlerini onaylayın (Android'de Pil: Kısıtlanmamış)." },
      { h: "2. Santral Adresi, Kullanıcı & Şifre", p: "Kurumsal adresinizi ve dahili/şifre bilgilerinizi yazarak doğrudan giriş yapın." },
      { h: "3. 2FA & Otomatik OS Teması", p: "İki adımlı doğrulamayı destekler ve telefonunuzun Koyu/Açık temasına uyar." },
    ],
  });
  await captureBeat(cdp, SLUG, "m01_real_ios_login", [
    {
      atFrac: 0.45,
      run: async () => cdp.eval(`(() => {
        const i2 = document.getElementById('img2');
        if (i2) i2.classList.add('show');
        document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===1));
      })()`),
    },
    { atFrac: 0.78, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===2))`) },
  ], { saveThumb: true });
  fs.rmSync(tmp, { force: true });

  // m01_qr_pair: Real iOS Login highlighting top-right QR icon + real Santral QR Pairing screen
  tmp = await renderShowcasePage(cdp, {
    shotPath: fs.existsSync(simClean) ? simClean : simPerm,
    phoneMode: true,
    title: "QR Kod ile 3 Saniyede Şifresiz Eşleştirme",
    badge: "RUNA MOBİL • QR EŞLEŞTİRME",
    bullets: [
      { h: "1. Sağ Üstteki QR İkonuna Dokunun", p: "Giriş ekranının sağ üst köşesindeki QR tarayıcı butonunu açın." },
      { h: "2. Santraldeki QR Kodu Okutun", p: "Bilgisayarınızdaki Uygulamalar & İndir ekranından kişisel QR kodunuzu kameraya tutun." },
      { h: "3. Otomatik Oturum Açılır", p: "Sunucu adresi, dahili ve güvenlik anahtarı 3 saniyede tanımlanır." },
    ],
  });
  await captureBeat(cdp, SLUG, "m01_qr_pair", [
    {
      atFrac: 0.25,
      run: async () => cdp.eval(`(() => {
        const f = document.querySelector('.frame.phone');
        if (f) { const r = f.getBoundingClientRect(); window.__nvl.move(r.right - 38, r.top + 96); window.__nvl.ripple(r.right - 38, r.top + 96); }
        document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===0));
      })()`),
    },
    { atFrac: 0.58, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===1))`) },
    { atFrac: 0.82, run: async () => cdp.eval(`document.querySelectorAll('.co').forEach((e,i)=>e.classList.toggle('active',i===2))`) },
  ]);
  fs.rmSync(tmp, { force: true });

  // NOW LAUNCH REAL MOBILE VIEWPORT (393x852 iPhone 17 Pro) WITH REAL iOS `PBXWebView.swift` UI OPTIMIZER!
  const { dir: mobProf } = getSharedProfileDir("nornia_v2_mobile_ios");
  const { proc: mProc, cdp: mcdp } = await launchChrome(9368, mobProf, { width: 393, height: 852, scale: 2, mobile: true });
  try {
    const iosOptJs = fs.readFileSync(path.join(V2_ROOT, "ios_mobile_optimizer.js"), "utf-8");
    await mcdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        window.__NORNIA_KEEP_THEME__ = true;
        try {
          sessionStorage.setItem("aida_desktop_mode", "1");
          sessionStorage.setItem("aida_mobile_mode", "1");
          localStorage.setItem("theme", "light");
          localStorage.setItem("aida_theme_mode", "light");
          const rawP = localStorage.getItem("agent_call_panel_prefs");
          const objP = rawP ? JSON.parse(rawP) : {};
          objP.navPosition = "left";
          localStorage.setItem("agent_call_panel_prefs", JSON.stringify(objP));
          // Lock consistent Light theme on mobile so zero white->black flash occurs on tab changes!
          const enforceLight = () => {
            try { document.documentElement.classList.remove("dark"); } catch {}
          };
          enforceLight();
          new MutationObserver(enforceLight).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        } catch {}
      `,
    });
    await ensureLiveLogin(mcdp, PBX_URL, PBX_USER, PBX_PASS);
    await mcdp.send("Page.addScriptToEvaluateOnNewDocument", { source: iosOptJs });
    await mcdp.send("Page.navigate", { url: `${PBX_URL}/?desktop=1&mobile=1` });
    await sleep(3600);
    // Ensure optimizer ran even if SPA hydrated after document start
    await mcdp.eval(iosOptJs);
    await sleep(1400);
    await ensureOverlay(mcdp, false, true);

    // Helper to tap the real iOS bottom pill navigation buttons
    const tapMobileTab = async (tabLabel) => {
      await mcdp.eval(`(() => {
        const q = ${JSON.stringify(tabLabel)}.toLocaleLowerCase('tr-TR');
        const allBtns = Array.from(document.querySelectorAll('button, [role="button"], [data-aida-tab]'));
        // Prefer bottom navigation bar buttons (y > 680)
        const bottom = allBtns.filter(b => {
          const r = b.getBoundingClientRect();
          return r.width > 20 && r.height > 20 && r.top > 680;
        });
        const hit = bottom.find(b => (b.innerText || b.getAttribute('aria-label') || '').toLocaleLowerCase('tr-TR').includes(q))
          || allBtns.find(b => {
            const r = b.getBoundingClientRect();
            return r.width > 20 && r.height > 20 && (b.innerText || '').toLocaleLowerCase('tr-TR').includes(q);
          });
        if (hit) {
          const r = hit.getBoundingClientRect();
          window.__nvl.move(r.left + r.width/2, r.top + r.height/2);
          window.__nvl.ripple(r.left + r.width/2, r.top + r.height/2);
          hit.click();
          return true;
        }
        return false;
      })()`);
    };

    // m02_dialpad: Tap real bottom "Telefon" tab and tour real mobile dialpad!
    await captureBeat(mcdp, SLUG, "m02_dialpad", [
      { atMs: 250, run: async () => tapMobileTab("Telefon") },
      { atFrac: 0.45, run: async () => mcdp.eval(`(() => { window.__nvl.move(196, 460); window.__nvl.clearHighlight(); })()`) },
      { atFrac: 0.78, run: async () => mcdp.eval(`window.__nvl.move(196, 650)`) },
    ], { mobileFrame: true });

    // m03_history, m03_contacts, m03_chat — tapping REAL iOS bottom navigation bar tabs!
    await captureBeat(mcdp, SLUG, "m03_history", [
      { atMs: 200, run: async () => tapMobileTab("Çağrı Geçmişi") },
      { atFrac: 0.55, run: async () => mcdp.eval(`(() => { window.__nvl.move(196, 360); window.__nvl.clearHighlight(); })()`) },
    ], { mobileFrame: true });

    await captureBeat(mcdp, SLUG, "m03_contacts", [
      { atMs: 200, run: async () => tapMobileTab("Rehber") },
      { atFrac: 0.55, run: async () => mcdp.eval(`(() => { window.__nvl.move(196, 360); window.__nvl.clearHighlight(); })()`) },
    ], { mobileFrame: true });

    await captureBeat(mcdp, SLUG, "m03_chat", [
      { atMs: 200, run: async () => tapMobileTab("Sohbet") },
      { atFrac: 0.55, run: async () => mcdp.eval(`(() => { window.__nvl.move(196, 360); window.__nvl.clearHighlight(); })()`) },
    ], { mobileFrame: true });

    // Switch back to Telefon for REAL live Mobile Active Call states!
    // NOTE: Do NOT kill setInterval here so ios_mobile_optimizer.js keeps syncing the native mobile call layout!
    await tapMobileTab("Telefon");
    await sleep(900);

    // m04_ringing: Real live mobile Ringing screen (via __aidaGetActiveLine + AGENT_SUBTAB_CHANGED)!
    await mcdp.eval(`window.__aidaGetActiveLine = () => ({ id:'line-1', lineNumber:1, callStatus:'Ringing', remoteNumber:'0532***1234', remoteDisplayName:'Ahmet Yılmaz', queueName:'Satış Kuyruğu', callDuration:0, isMuted:false, isOnHold:false });`);
    await injectWebphoneState(mcdp, {
      wpPatch: {
        registered: true, isWebphoneScreenActive: true, callStatus: "Ringing",
        remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
        callDuration: 0, isMuted: false, isOnHold: false, activeLineId: "line-1",
        lines: [{ id: "line-1", lineNumber: 1, callStatus: "Ringing", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 0, isMuted: false, isOnHold: false }],
      },
      acwPatch: { active: false, remaining: 0, duration: 30, queueName: "" },
    });
    await mcdp.eval(`setTimeout(() => window.dispatchEvent(new Event('AGENT_SUBTAB_CHANGED')), 120); setTimeout(() => window.dispatchEvent(new Event('AGENT_SUBTAB_CHANGED')), 450);`);
    await sleep(900);
    await captureBeat(mcdp, SLUG, "m04_ringing", [
      { atFrac: 0.45, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Yanıtla', 'body') || window.__nvl.move(130, 560)`) },
    ], { mobileFrame: true });

    // m04_active_call: Real live mobile InCall screen with Hoparlör, Sessiz, Beklet, KVKK, Tuşlar!
    await mcdp.eval(`window.__aidaGetActiveLine = () => ({ id:'line-1', lineNumber:1, callStatus:'InCall', remoteNumber:'0532***1234', remoteDisplayName:'Ahmet Yılmaz', queueName:'Satış Kuyruğu', callDuration:64, isMuted:false, isOnHold:false });`);
    await injectWebphoneState(mcdp, {
      wpPatch: {
        registered: true, isWebphoneScreenActive: true, callStatus: "InCall",
        remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
        callDuration: 64, isMuted: false, isOnHold: false, activeLineId: "line-1",
        lines: [{ id: "line-1", lineNumber: 1, callStatus: "InCall", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 64, isMuted: false, isOnHold: false }],
      },
      audioPatch: { micLevel: 65, speakerLevel: 55 },
    });
    await mcdp.eval(`setTimeout(() => window.dispatchEvent(new Event('AGENT_SUBTAB_CHANGED')), 120); setTimeout(() => window.dispatchEvent(new Event('AGENT_SUBTAB_CHANGED')), 450);`);
    await sleep(900);
    await captureBeat(mcdp, SLUG, "m04_active_call", [
      { atFrac: 0.18, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Hoparlör', 'body') || window.__nvl.hoverOnly('Sessiz', 'body')`) },
      { atFrac: 0.40, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Sessiz', 'body')`) },
      { atFrac: 0.58, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Beklet', 'body')`) },
      { atFrac: 0.74, run: async () => mcdp.eval(`window.__nvl.hoverOnly('KVKK', 'body')`) },
      { atFrac: 0.88, run: async () => mcdp.eval(`(() => { const kp = document.getElementById('aida-ios-incall-keypad-btn'); if (kp) { kp.click(); } else { window.__nvl.hoverAndClick('Tuşlar', 'body'); } })()`) },
    ], { mobileFrame: true });
    await mcdp.eval(`(() => { const kp = document.getElementById('aida-ios-incall-keypad-btn'); if (kp) kp.click(); else window.__nvl.hoverAndClick('Tuşlar', 'body'); })()`);
    await sleep(300);

    // m05_transfer: Real live mobile Transfer popover!
    await captureBeat(mcdp, SLUG, "m05_transfer", [
      { atMs: 250, run: async () => mcdp.eval(`window.__nvl.hoverAndClick('Transfer', 'body')`) },
      { atFrac: 0.58, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Kontrollü', 'body') || window.__nvl.hoverOnly('Kontrolsüz', 'body')`) },
    ], { mobileFrame: true });
    await closeAllModals(mcdp);

    // m05_translate_flip: Real mobile Call Flip / Translate controls
    await captureBeat(mcdp, SLUG, "m05_translate_flip", [
      { atFrac: 0.22, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Çeviri', 'body')`) },
      { atFrac: 0.65, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Cihaz Değiş', 'body') || window.__nvl.move(196, 480)`) },
    ], { mobileFrame: true });

    // Reload clean mobile view for REAL iOS "Daha Fazlası" sheet (AIDA_IOS_TOGGLE_MORE_POPOVER), Profiles & Safe Logout!
    await mcdp.send("Page.navigate", { url: `${PBX_URL}/?desktop=1&mobile=1` });
    await sleep(3200);
    await mcdp.eval(iosOptJs);
    await sleep(1200);
    await ensureOverlay(mcdp, false, true);

    await captureBeat(mcdp, SLUG, "m06_more_menu", [
      {
        atMs: 250,
        run: async () => mcdp.eval(`window.dispatchEvent(new CustomEvent('AIDA_IOS_TOGGLE_MORE_POPOVER', { detail: { open: true } }))`),
      },
      { atFrac: 0.45, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Temsilciler', '#aida-ios-more-popover')`) },
      { atFrac: 0.72, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Sesli Posta', '#aida-ios-more-popover')`) },
    ], { mobileFrame: true });

    await captureBeat(mcdp, SLUG, "m06_profiles_logout", [
      {
        atFrac: 0.15,
        run: async () => mcdp.eval(`(() => {
          const pop = document.getElementById('aida-ios-more-popover');
          if (pop) {
            const pBtn = Array.from(pop.querySelectorAll('button')).find(b => /profil|müsait/i.test(b.innerText || ''));
            if (pBtn) { const r = pBtn.getBoundingClientRect(); window.__nvl.move(r.left+r.width/2, r.top+r.height/2); window.__nvl.ripple(r.left+r.width/2, r.top+r.height/2); pBtn.click(); }
          }
        })()`),
      },
      { atFrac: 0.68, run: async () => mcdp.eval(`window.__nvl.hoverOnly('Çıkış Yap', '#aida-ios-more-popover') || window.__nvl.hoverOnly('Çıkış Yap', 'body')`) },
    ], { mobileFrame: true });
  } finally {
    mcdp.close();
    try { mProc.kill("SIGKILL"); } catch {}
    await sleep(300);
  }
}

async function main() {
  const args = process.argv.slice(2);
  let targetSlugs = [
    "uygulama-web-telefon-egitimi",
    "uygulama-runa-masaustu-egitimi",
    "uygulama-runa-mobil-egitimi",
  ];
  const slugIdx = args.indexOf("--slug");
  if (slugIdx >= 0 && args[slugIdx + 1]) {
    targetSlugs = args[slugIdx + 1].split(",").map((s) => s.trim()).filter(Boolean);
  }

  const portIdx = args.indexOf("--port");
  const basePort = portIdx >= 0 && args[portIdx + 1] ? Number(args[portIdx + 1]) : 9362;
  const profTag = `nornia_v2_${basePort}`;
  const { dir: profileDir } = getSharedProfileDir(profTag);
  const { proc, cdp } = await launchChrome(basePort, profileDir);
  try {
    await ensureLiveLogin(cdp, PBX_URL, PBX_USER, PBX_PASS);
    if (targetSlugs.includes("uygulama-web-telefon-egitimi")) await recordWebPhoneV2(cdp);
    if (targetSlugs.includes("uygulama-runa-masaustu-egitimi")) await recordDesktopV2(cdp);
    if (targetSlugs.includes("uygulama-runa-mobil-egitimi")) await recordMobileV2(cdp);
    console.log("\n[V2 KAYIT TAMAMLANDI] Tüm ses-senkronlu gerçek uygulama klipleri hazır.");
  } finally {
    cdp.close();
    try { proc.kill("SIGKILL"); } catch {}
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
