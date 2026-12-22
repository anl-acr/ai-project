#!/usr/bin/env node
/**
 * Nornia Uygulama Eğitim Videoları — Canlı Sahne Kaydedici (3 Uygulama = 39 Canlı Sahne)
 * ======================================================================================
 * 1. uygulama-web-telefon-egitimi  (15 sahne)
 * 2. uygulama-runa-masaustu-egitimi (12 sahne)
 * 3. uygulama-runa-mobil-egitimi    (12 sahne)
 *
 * Kullanım:
 *   node scripts/portals/record_app_training_videos.mjs
 *   node scripts/portals/record_app_training_videos.mjs --slug uygulama-web-telefon-egitimi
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
const LIVE_OUT_ROOT = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_live";
const SHOTS_DIR = path.join(REPO_ROOT, "portals/docs-portal/public/screenshots");

const VIEW_W = 1280;
const VIEW_H = 800;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

const LIVE_OVERLAY_JS = `(() => {
  try { document.documentElement.classList.remove("dark"); } catch {}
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
      #nv-cur { position: fixed; left: 640px; top: 400px; width: 30px; height: 30px; transform: translate(-4px, -4px); transition: left 0.58s cubic-bezier(0.22,1,0.36,1), top 0.58s cubic-bezier(0.22,1,0.36,1), opacity 0.25s ease; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.42)); }
      #nv-rip { position: fixed; width: 52px; height: 52px; border-radius: 9999px; border: 3px solid #10b981; background: rgba(16,185,129,0.24); transform: translate(-50%, -50%) scale(0.2); opacity: 0; }
      #nv-ring { position: fixed; border-radius: 14px; border: 2.5px solid rgba(16,185,129,0.92); box-shadow: 0 0 0 5px rgba(16,185,129,0.18); opacity: 0; transition: all 0.38s cubic-bezier(0.22,1,0.36,1); }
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
      r.style.transition = "transform 0.45s cubic-bezier(0.16,1,0.3,1), opacity 0.45s ease";
      r.style.transform = "translate(-50%, -50%) scale(1.5)";
      r.style.opacity = "0";
    },
    highlightRect(rect) {
      const rg = document.getElementById("nv-ring");
      if (!rg) return;
      if (!rect) { rg.style.opacity = "0"; return; }
      rg.style.left = Math.max(4, rect.left - 4) + "px";
      rg.style.top = Math.max(4, rect.top - 4) + "px";
      rg.style.width = Math.min(window.innerWidth - 16, rect.width + 8) + "px";
      rg.style.height = Math.min(window.innerHeight - 16, rect.height + 8) + "px";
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

async function ensureOverlay(cdp) {
  await cdp.eval(LIVE_OVERLAY_JS);
}

async function captureClip(cdp, outMp4, durationMs, actions = [], saveThumbPath = null) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nornia_appclip_"));
  const entries = [];
  let idx = 0;
  const start = Date.now();
  let lastTs = start;
  const pending = actions.map((a) => ({ ...a, done: false }));

  try {
    await ensureOverlay(cdp);
    while (true) {
      const now = Date.now();
      const elapsed = now - start;
      for (const act of pending) {
        if (!act.done && elapsed >= act.atMs) {
          act.done = true;
          try { await act.run(); } catch (e) { console.log("    [act warn]", e?.message || e); }
        }
      }
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 86 });
      const framePath = path.join(tmpDir, `f_${String(idx).padStart(4, "0")}.jpg`);
      const buf = Buffer.from(data, "base64");
      fs.writeFileSync(framePath, buf);
      if (saveThumbPath && idx === 1) fs.writeFileSync(saveThumbPath, buf);
      const tNow = Date.now();
      const dt = Math.max(0.05, (tNow - lastTs) / 1000);
      if (entries.length > 0) entries[entries.length - 1].dur = dt;
      entries.push({ file: framePath, dur: 0.12 });
      lastTs = tNow;
      idx++;
      if (tNow - start >= durationMs) break;
      await sleep(55);
    }

    const flist = path.join(tmpDir, "frames.txt");
    const lines = [];
    for (const e of entries) {
      lines.push(`file '${e.file}'`);
      lines.push(`duration ${e.dur.toFixed(4)}`);
    }
    if (entries.length > 0) lines.push(`file '${entries[entries.length - 1].file}'`);
    fs.writeFileSync(flist, lines.join("\n") + "\n", "utf-8");

    execFileSync(
      FFMPEG,
      [
        "-y", "-f", "concat", "-safe", "0", "-i", flist,
        "-vf", `scale=${VIEW_W}:${VIEW_H}:flags=lanczos,fps=24,format=yuv420p`,
        "-c:v", "libx264", "-preset", "fast", "-crf", "21",
        outMp4,
      ],
      { stdio: "ignore" }
    );
    console.log(`  [CLIP] ${path.basename(outMp4)} (${idx} frames, ${(durationMs / 1000).toFixed(1)}s)`);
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

function fileDataUri(absPath) {
  const ext = path.extname(absPath).toLowerCase();
  const mime = ext === ".png" ? "image/png" : "image/jpeg";
  const b64 = fs.readFileSync(absPath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

/**
 * Renders a razor-sharp studio stage in headless Chrome for native OS overlays / mobile cards / multi-shot callouts
 * with smooth zoom/pan, animated cursor & highlight boxes.
 */
async function renderStudioStage(cdp, { title, badge, shots, layout = "single", callouts = [] }) {
  const loaded = shots.map((s) => ({
    src: fileDataUri(path.isAbsolute(s.path) ? s.path : path.join(SHOTS_DIR, s.path)),
    caption: s.caption || "",
    isMobile: Boolean(s.isMobile),
  }));

  const html = `<!DOCTYPE html>
  <html lang="tr"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif; }
    body { width: 1280px; height: 800px; overflow: hidden; background: radial-gradient(circle at 14% 12%, #064e3b 0%, #0f172a 48%, #020617 100%); color: #f8fafc; position: relative; }
    .grid-bg { position: absolute; inset: 0; background-image: radial-gradient(rgba(148,163,184,0.12) 1px, transparent 1px); background-size: 28px 28px; opacity: 0.45; }
    .stage { position: relative; z-index: 2; width: 100%; height: 100%; padding: 66px 46px 102px 46px; display: flex; align-items: center; justify-content: center; gap: 28px; }
    .card { background: rgba(15,23,42,0.86); border: 1.5px solid rgba(52,211,153,0.34); border-radius: 22px; overflow: hidden; box-shadow: 0 28px 64px rgba(0,0,0,0.55); transition: transform 1.2s cubic-bezier(0.22,1,0.36,1), border-color 0.4s ease; position: relative; }
    .card img { display: block; width: 100%; height: 100%; object-fit: contain; background: #0b1120; }
    .card.single { width: 1140px; height: 610px; }
    .card.split-main { width: 760px; height: 600px; }
    .card.phone-frame { width: 328px; height: 622px; border-radius: 44px; border: 7px solid #1e293b; box-shadow: 0 0 0 2px rgba(52,211,153,0.45), 0 32px 70px rgba(0,0,0,0.65); background: #020617; }
    .card.phone-frame img { object-fit: cover; object-position: top center; }
    .side-panel { width: 420px; display: flex; flex-direction: column; gap: 14px; }
    .pill { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px; background: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.45); color: #6ee7b7; font-size: 12px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; width: fit-content; }
    .stitle { font-size: 26px; font-weight: 900; line-height: 1.22; color: #fff; }
    .callout { background: rgba(15,23,42,0.82); border: 1px solid rgba(148,163,184,0.22); border-left: 4px solid #10b981; border-radius: 14px; padding: 13px 16px; transition: all 0.45s ease; }
    .callout.active { border-color: rgba(52,211,153,0.75); background: rgba(16,185,129,0.14); transform: translateX(6px); }
    .callout h4 { font-size: 14px; font-weight: 800; color: #34d399; margin-bottom: 4px; }
    .callout p { font-size: 13px; line-height: 1.45; color: #cbd5e1; }
    .dual-wrap { display: flex; gap: 24px; align-items: center; justify-content: center; width: 100%; height: 100%; }
    .dual-item { flex: 1; height: 590px; display: flex; flex-direction: column; gap: 10px; }
    .dual-item .card { flex: 1; width: 100%; }
    .cap { text-align: center; font-size: 13px; font-weight: 700; color: #94a3b8; }
  </style></head><body>
    <div class="grid-bg"></div>
    <div class="stage">
      ${
        layout === "dual"
          ? `<div class="dual-wrap">${loaded
              .map(
                (s, i) => `
              <div class="dual-item">
                <div class="card" id="scard-${i}"><img src="${s.src}" /></div>
                <div class="cap">${s.caption}</div>
              </div>`
              )
              .join("")}</div>`
          : layout === "phone_side"
          ? `<div class="card phone-frame" id="scard-0"><img src="${loaded[0].src}" /></div>
             <div class="side-panel">
               <div class="pill">${badge}</div>
               <div class="stitle">${title}</div>
               ${callouts
                 .map(
                   (c, i) => `<div class="callout ${i === 0 ? "active" : ""}" id="co-${i}"><h4>${c.h}</h4><p>${c.p}</p></div>`
                 )
                 .join("")}
             </div>`
          : layout === "split_side"
          ? `<div class="card split-main" id="scard-0"><img src="${loaded[0].src}" /></div>
             <div class="side-panel">
               <div class="pill">${badge}</div>
               <div class="stitle">${title}</div>
               ${callouts
                 .map(
                   (c, i) => `<div class="callout ${i === 0 ? "active" : ""}" id="co-${i}"><h4>${c.h}</h4><p>${c.p}</p></div>`
                 )
                 .join("")}
             </div>`
          : `<div class="card single" id="scard-0"><img src="${loaded[0].src}" /></div>`
      }
    </div>
  </body></html>`;

  const tmpHtml = path.join(os.tmpdir(), `nornia_stage_${Date.now()}_${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmpHtml, html, "utf-8");
  await cdp.send("Page.navigate", { url: "file://" + tmpHtml });
  await sleep(650);
  await ensureOverlay(cdp);
  return tmpHtml;
}

/**
 * Renders a pixel-accurate interactive Mobile Login + QR Scanner OR CallKit Lockscreen studio stage
 */
async function renderMobileCustomStage(cdp, mode) {
  const iconData = fileDataUri(path.join(REPO_ROOT, "desktop/assets/icon.png"));
  let phoneInner = "";
  let badge = "RUNA MOBİL • iOS & ANDROID";
  let title = "";
  let callouts = [];

  if (mode === "login_qr") {
    title = "Mobil Giriş & QR Kodla 3 Saniyede Eşleştirme";
    callouts = [
      { h: "1. İlk İzinler (Mikrofon • Bildirim • Pil)", p: "Android'de Pil: Kısıtlanmamış ve iOS'ta Bildirim + Mikrofon iznini onaylayın." },
      { h: "2. QR Kodla 3 Saniyede Giriş", p: "Sağ üst QR ikonuna dokunup santraldeki QR kodu okutun; sunucu ve oturum otomatik tanımlanır." },
      { h: "3. Manuel Giriş & 2FA Desteği", p: "İsterseniz sunucu adresi, dahili/kullanıcı adı, şifre ve 6 haneli 2FA kodu ile oturum açın." },
    ];
    phoneInner = `
      <div style="width:100%;height:100%;background:linear-gradient(180deg,#f8fafc 0%,#eef2ff 100%);padding:34px 22px 24px;display:flex;flex-direction:column;position:relative;color:#0f172a;">
        <div style="height:5px;position:absolute;top:0;left:0;right:0;background:linear-gradient(90deg,#16a34a,#0284c7,#7c3aed,#db2777,#ea580c);"></div>
        <div id="mQrBtn" style="position:absolute;top:24px;right:20px;width:38px;height:38px;border-radius:12px;background:#ecfdf5;border:1.5px solid #10b981;display:flex;align-items:center;justify-content:center;color:#059669;font-weight:900;font-size:13px;">QR</div>
        <div style="text-align:center;margin-top:26px;">
          <img src="${iconData}" style="width:60px;height:60px;border-radius:16px;box-shadow:0 8px 20px rgba(0,0,0,0.12);" />
          <div style="font-size:24px;font-weight:900;margin-top:8px;">Runa</div>
          <div style="font-size:12px;color:#64748b;font-weight:600;">Kurumsal Mobil İletişim (v2.9.4)</div>
        </div>
        <div id="mFormFields" style="margin-top:22px;display:flex;flex-direction:column;gap:10px;">
          <div style="background:#fff;border:1.5px solid #cbd5e1;border-radius:12px;padding:11px 12px;font-size:12px;color:#0f172a;font-weight:600;">app.nornia.com.tr</div>
          <div style="background:#fff;border:1.5px solid #cbd5e1;border-radius:12px;padding:11px 12px;font-size:12px;color:#0f172a;font-weight:600;">anl.acr@gmail.com (Dahili 1000)</div>
          <div style="background:#fff;border:1.5px solid #cbd5e1;border-radius:12px;padding:11px 12px;font-size:12px;color:#64748b;">••••••••••••</div>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#475569;padding:2px 2px;">
            <span>✓ Beni Hatırla & 2FA Hazır</span><span style="color:#059669;font-weight:700;">iOS & Android</span>
          </div>
          <div style="margin-top:6px;background:linear-gradient(135deg,#059669,#10b981);color:#fff;text-align:center;padding:12px;border-radius:14px;font-weight:800;font-size:14px;box-shadow:0 8px 18px rgba(16,185,129,0.3);">Giriş Yap</div>
        </div>
        <div id="mQrOverlay" style="position:absolute;inset:0;background:rgba(2,6,23,0.92);display:none;flex-direction:column;align-items:center;justify-content:center;color:#fff;padding:24px;text-align:center;">
          <div style="font-size:13px;font-weight:800;color:#34d399;margin-bottom:14px;">QR KOD TARAYICI AKTİF</div>
          <div style="width:180px;height:180px;border:3px solid #10b981;border-radius:20px;position:relative;display:flex;align-items:center;justify-content:center;background:rgba(16,185,129,0.08);">
            <div style="width:128px;height:128px;background:repeating-conic-gradient(#fff 0% 25%,#0f172a 0% 50%) 50%/16px 16px;border-radius:8px;opacity:0.9;"></div>
            <div style="position:absolute;left:10px;right:10px;top:50%;height:3px;background:#34d399;box-shadow:0 0 12px #34d399;"></div>
          </div>
          <div style="margin-top:16px;font-size:13px;font-weight:700;color:#e2e8f0;">Santral QR Kodu Eşleştirildi ✓</div>
          <div style="margin-top:4px;font-size:11px;color:#94a3b8;">app.nornia.com.tr • Dahili 1000</div>
        </div>
      </div>`;
  } else if (mode === "callkit_lockscreen") {
    title = "Kilit Ekranı & Arka Plan Gelen Çağrı (iOS CallKit / Android)";
    callouts = [
      { h: "1. Kilit Ekranında Tam Ekran Çalma", p: "Telefon kilitli veya uygulama kapalı olsa bile VoIP Push ile gerçek GSM araması gibi çalar." },
      { h: "2. Kurumsal Kimlik & Kuyruk Bilgisi", p: "Arayan müşteri adı, maskeli numara (0506***0102) ve gelen kuyruk adı ekranda görünür." },
      { h: "3. Tek Kaydırmayla Anında Yanıtlama", p: "Yanıtla butonuyla görüşme doğrudan başlar; aynı anda masaüstündeki çalma otomatik durur." },
    ];
    phoneInner = `
      <div style="width:100%;height:100%;background:radial-gradient(circle at 50% 22%,#065f46 0%,#0f172a 55%,#020617 100%);padding:48px 22px 34px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;color:#fff;text-align:center;">
        <div>
          <div style="font-size:12px;color:#6ee7b7;font-weight:800;letter-spacing:0.08em;">RUNA KURUMSAL SESLİ ARAMA</div>
          <div style="margin-top:8px;display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);font-size:11px;font-weight:700;color:#a7f3d0;">Kuyruk: Satış Hattı</div>
          <div style="width:82px;height:82px;border-radius:999px;background:linear-gradient(135deg,#10b981,#0284c7);margin:26px auto 14px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:900;box-shadow:0 0 0 12px rgba(16,185,129,0.16);">AY</div>
          <div style="font-size:24px;font-weight:900;">Ahmet Yılmaz</div>
          <div style="font-size:14px;color:#cbd5e1;margin-top:4px;font-family:monospace;">0532***1234</div>
          <div style="font-size:12px;color:#34d399;margin-top:10px;font-weight:700;">● Çalıyor (iOS CallKit / Android VoIP)</div>
        </div>
        <div style="width:100%;display:flex;justify-content:space-around;align-items:center;padding-bottom:14px;">
          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
            <div style="width:62px;height:62px;border-radius:999px;background:#ef4444;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;box-shadow:0 10px 24px rgba(239,68,68,0.4);">✕</div>
            <span style="font-size:12px;color:#cbd5e1;font-weight:700;">Reddet</span>
          </div>
          <div id="mAcceptBtn" style="display:flex;flex-direction:column;align-items:center;gap:6px;">
            <div style="width:66px;height:66px;border-radius:999px;background:#10b981;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;box-shadow:0 0 0 8px rgba(16,185,129,0.28),0 10px 24px rgba(16,185,129,0.45);">✓</div>
            <span style="font-size:12px;color:#6ee7b7;font-weight:800;">Yanıtla</span>
          </div>
        </div>
      </div>`;
  } else if (mode === "mobile_translate") {
    title = "Mobilde Tam Ekran Canlı Yapay Zeka Çeviri";
    callouts = [
      { h: "1. Otomatik Bilgilendirme Anonsu", p: "Çeviri açıldığında yabancı dildeki müşteriye kendi dilinde bilgilendirme anonsu yapılır." },
      { h: "2. Çift Yönlü Anlık Metin & Ses", p: "Müşterinin İngilizce/Almanca/Arapça konuşması Türkçe metin ve ses olarak akar." },
      { h: "3. Saha & Ofis Dışı Tam Destek", p: "Cep telefonundan dil engeli olmadan kurumsal müşteri desteği sunarsınız." },
    ];
    phoneInner = `
      <div style="width:100%;height:100%;background:#0b1120;padding:24px 14px 18px;display:flex;flex-direction:column;color:#f8fafc;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid rgba(148,163,184,0.2);">
          <div>
            <div style="font-size:13px;font-weight:900;color:#34d399;">Canlı AI Çeviri • EN ↔ TR</div>
            <div style="font-size:10px;color:#94a3b8;">Ahmet Yılmaz • 01:42 • Realtime WS</div>
          </div>
          <span style="padding:4px 8px;border-radius:8px;background:#dc2626;font-size:10px;font-weight:800;">KVKK *9</span>
        </div>
        <div style="margin-top:10px;padding:8px 10px;border-radius:10px;background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.35);font-size:10px;color:#a7f3d0;">
          ✓ Müşteriye bilgilendirme anonsu iletildi (EN)
        </div>
        <div style="flex:1;display:flex;flex-direction:column;gap:10px;margin-top:12px;">
          <div style="align-self:flex-start;max-width:88%;background:#1e293b;border-radius:14px 14px 14px 4px;padding:10px 12px;">
            <div style="font-size:10px;color:#94a3b8;">Müşteri (EN): "Hello, I want to check my order status."</div>
            <div style="font-size:12px;font-weight:700;color:#fff;margin-top:4px;">Merhaba, sipariş durumumu kontrol etmek istiyorum.</div>
          </div>
          <div style="align-self:flex-end;max-width:88%;background:#065f46;border-radius:14px 14px 4px 14px;padding:10px 12px;">
            <div style="font-size:12px;font-weight:700;color:#fff;">Tabii, sipariş numaranızı paylaşır mısınız?</div>
            <div style="font-size:10px;color:#a7f3d0;margin-top:4px;">→ EN Sesli: "Sure, could you share your order number?"</div>
          </div>
          <div style="align-self:flex-start;max-width:88%;background:#1e293b;border-radius:14px 14px 14px 4px;padding:10px 12px;">
            <div style="font-size:10px;color:#94a3b8;">Müşteri (EN): "Thank you, it is 48291."</div>
            <div style="font-size:12px;font-weight:700;color:#fff;margin-top:4px;">Teşekkürler, numara 48291.</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.2);">
          <div style="flex:1;text-align:center;padding:8px;border-radius:10px;background:#1e293b;font-size:11px;font-weight:700;">Sessiz</div>
          <div style="flex:1;text-align:center;padding:8px;border-radius:10px;background:#1e293b;font-size:11px;font-weight:700;">Hoparlör</div>
          <div style="flex:1;text-align:center;padding:8px;border-radius:10px;background:#059669;font-size:11px;font-weight:800;">Orijinal+TR</div>
        </div>
      </div>`;
  } else if (mode === "desktop_tray_audio") {
    badge = "RUNA MASAÜSTÜ • DONANIM & SİSTEM TEPSİSİ";
    title = "3 Bağımsız Ses Aygıtı, USB WebHID & Sistem Tepsisi";
    callouts = [
      { h: "1. Mikrofon / Kulaklık / Ayrı Zil Hoparlörü", p: "Görüşme kulaklıktan giderken gelen çağrı zili masaüstü hoparlöründen çalar." },
      { h: "2. USB Kulaklık Çağrı Kontrolü (WebHID)", p: "Jabra, Poly, Yealink, Sennheiser fiziksel açma/kapatma/sessiz tuşları ve LED ışıkları senkronize çalışır." },
      { h: "3. Sistem Tepsisi & Sleep/Wake Kurtarma", p: "Pencere kapansa da arka planda aktif kalır; uykudan uyanınca SIP bağlantısı otomatik yenilenir." },
    ];
    const deskShot = fileDataUri(path.join(SHOTS_DIR, "apps/runa-desktop-overview.jpg"));
    const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
      * { box-sizing:border-box; margin:0; padding:0; font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif; }
      body { width:1280px; height:800px; background:radial-gradient(circle at 14% 12%,#064e3b 0%,#0f172a 52%,#020617 100%); color:#f8fafc; overflow:hidden; position:relative; }
      .stage { width:100%; height:100%; padding:64px 44px 102px; display:flex; align-items:center; justify-content:center; gap:26px; }
      .left { position:relative; width:760px; height:600px; border-radius:20px; overflow:hidden; border:1.5px solid rgba(52,211,153,0.4); box-shadow:0 28px 64px rgba(0,0,0,0.55); background:#0b1120; }
      .left img { width:100%; height:100%; object-fit:contain; }
      .tray-pop { position:absolute; top:22px; right:22px; width:258px; background:rgba(15,23,42,0.96); border:1.5px solid rgba(52,211,153,0.6); border-radius:14px; padding:12px; box-shadow:0 18px 40px rgba(0,0,0,0.65); }
      .tray-hdr { font-size:11px; font-weight:800; color:#34d399; padding-bottom:8px; border-bottom:1px solid rgba(148,163,184,0.2); margin-bottom:6px; }
      .tray-row { font-size:12px; padding:6px 8px; border-radius:8px; color:#e2e8f0; display:flex; justify-content:space-between; }
      .tray-row.hi { background:rgba(16,185,129,0.2); color:#6ee7b7; font-weight:700; }
      .side { width:410px; display:flex; flex-direction:column; gap:14px; }
      .pill { display:inline-flex; padding:6px 14px; border-radius:999px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.45); color:#6ee7b7; font-size:11px; font-weight:800; width:fit-content; }
      .stitle { font-size:25px; font-weight:900; line-height:1.22; }
      .callout { background:rgba(15,23,42,0.82); border:1px solid rgba(148,163,184,0.22); border-left:4px solid #10b981; border-radius:14px; padding:13px 16px; transition:all 0.45s ease; }
      .callout.active { border-color:rgba(52,211,153,0.8); background:rgba(16,185,129,0.14); transform:translateX(6px); }
      .callout h4 { font-size:14px; font-weight:800; color:#34d399; margin-bottom:4px; }
      .callout p { font-size:13px; color:#cbd5e1; line-height:1.45; }
    </style></head><body><div class="stage">
      <div class="left">
        <img src="${deskShot}" />
        <div class="tray-pop">
          <div class="tray-hdr">● RUNA Sistem Tepsisi (Aktif)</div>
          <div class="tray-row hi"><span>● Durum: Müsait</span><span>✓</span></div>
          <div class="tray-row"><span>🎧 Ses & Çalma Aygıtları (3 Ayrı)</span><span>›</span></div>
          <div class="tray-row"><span>🔌 Jabra Evolve2 (WebHID Bağlı)</span><span>LED</span></div>
          <div class="tray-row"><span>⚡ Çağrıda Pencereyi Öne Getir</span><span>Açık</span></div>
          <div class="tray-row"><span>🚀 Bilgisayar Açıldığında Başlat</span><span>Açık</span></div>
        </div>
      </div>
      <div class="side">
        <div class="pill">${badge}</div>
        <div class="stitle">${title}</div>
        ${callouts.map((c, i) => `<div class="callout ${i === 0 ? "active" : ""}" id="co-${i}"><h4>${c.h}</h4><p>${c.p}</p></div>`).join("")}
      </div>
    </div></body></html>`;
    const tmpHtml = path.join(os.tmpdir(), `nornia_dtray_${Date.now()}.html`);
    fs.writeFileSync(tmpHtml, html, "utf-8");
    await cdp.send("Page.navigate", { url: "file://" + tmpHtml });
    await sleep(600);
    await ensureOverlay(cdp);
    return tmpHtml;
  }

  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
    * { box-sizing:border-box; margin:0; padding:0; font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif; }
    body { width:1280px; height:800px; background:radial-gradient(circle at 14% 12%,#064e3b 0%,#0f172a 52%,#020617 100%); color:#f8fafc; overflow:hidden; position:relative; }
    .stage { width:100%; height:100%; padding:62px 46px 100px; display:flex; align-items:center; justify-content:center; gap:36px; }
    .phone { width:328px; height:622px; border-radius:44px; border:7px solid #1e293b; overflow:hidden; box-shadow:0 0 0 2px rgba(52,211,153,0.45), 0 32px 70px rgba(0,0,0,0.65); position:relative; }
    .side { width:450px; display:flex; flex-direction:column; gap:14px; }
    .pill { display:inline-flex; padding:6px 14px; border-radius:999px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.45); color:#6ee7b7; font-size:11px; font-weight:800; width:fit-content; }
    .stitle { font-size:26px; font-weight:900; line-height:1.22; }
    .callout { background:rgba(15,23,42,0.82); border:1px solid rgba(148,163,184,0.22); border-left:4px solid #10b981; border-radius:14px; padding:13px 16px; transition:all 0.45s ease; }
    .callout.active { border-color:rgba(52,211,153,0.8); background:rgba(16,185,129,0.14); transform:translateX(6px); }
    .callout h4 { font-size:14px; font-weight:800; color:#34d399; margin-bottom:4px; }
    .callout p { font-size:13px; color:#cbd5e1; line-height:1.45; }
  </style></head><body><div class="stage">
    <div class="phone">${phoneInner}</div>
    <div class="side">
      <div class="pill">${badge}</div>
      <div class="stitle">${title}</div>
      ${callouts.map((c, i) => `<div class="callout ${i === 0 ? "active" : ""}" id="co-${i}"><h4>${c.h}</h4><p>${c.p}</p></div>`).join("")}
    </div>
  </div></body></html>`;
  const tmpHtml = path.join(os.tmpdir(), `nornia_mob_${mode}_${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html, "utf-8");
  await cdp.send("Page.navigate", { url: "file://" + tmpHtml });
  await sleep(600);
  await ensureOverlay(cdp);
  return tmpHtml;
}

async function launchChrome(port, profileDir) {
  const proc = spawn(
    CHROME,
    [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--ignore-certificate-errors",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
      "--allow-file-access-from-files",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      `--window-size=${VIEW_W},${VIEW_H}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  const wsUrl = await waitForCdp(port);
  const cdp = new CDPClient(wsUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1.25, mobile: false });
  return { proc, cdp };
}

async function recordWebLoginClip(outMp4, thumbPath) {
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "nornia_weblogin_"));
  const { proc, cdp } = await launchChrome(9361, tmpProfile);
  try {
    await cdp.send("Page.navigate", { url: `${PBX_URL}/login` });
    await sleep(2500);
    await ensureOverlay(cdp);
    await captureClip(cdp, outMp4, 5800, [
      {
        atMs: 500,
        run: async () => {
          await cdp.eval(`(() => {
            const inp = document.querySelector('input[placeholder*="Kullanıcı"], input[type="email"], input[type="text"]');
            if (inp) {
              const r = inp.getBoundingClientRect();
              window.__nvl.move(r.left + r.width/2, r.top + r.height/2);
              window.__nvl.highlightRect(r);
              const setVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setVal.call(inp, 'temsilci@firma.com.tr');
              inp.dispatchEvent(new Event('input', { bubbles: true }));
            }
          })()`);
        },
      },
      {
        atMs: 2100,
        run: async () => {
          await cdp.eval(`(() => {
            const pw = document.querySelector('input[type="password"]');
            if (pw) {
              pw.dataset.demoSafe = '1';
              const r = pw.getBoundingClientRect();
              window.__nvl.move(r.left + r.width/2, r.top + r.height/2);
              window.__nvl.highlightRect(r);
              const setVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setVal.call(pw, '••••••••••');
              pw.dispatchEvent(new Event('input', { bubbles: true }));
            }
          })()`);
        },
      },
      {
        atMs: 3800,
        run: async () => {
          await cdp.eval(`window.__nvl.hoverOnly('Giriş Yap')`);
        },
      },
      {
        atMs: 4900,
        run: async () => {
          await cdp.eval(`window.__nvl.hoverOnly('Şifremi Unuttum')`);
        },
      },
    ], thumbPath);
  } finally {
    cdp.close();
    try { proc.kill("SIGKILL"); } catch {}
    await sleep(350);
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
  }
}

async function openCallPanel(cdp) {
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=cagri-merkezi` });
  await sleep(2600);
  await ensureOverlay(cdp);
}

async function openAvatarProfileTab(cdp, tabLabel) {
  // Check if profile modal is already open
  const isOpen = await cdp.eval(`Boolean(document.querySelector('.aida-settings-modal-sidebar'))`);
  if (!isOpen) {
    await cdp.eval(`(() => {
      const header = document.querySelector('header');
      const btns = Array.from(header?.querySelectorAll('button') || []);
      const av = btns.find(b => (b.innerText || '').includes('Anıl') || (b.innerText || '').includes('Müsait') || (b.innerText || '').includes('ANIL'));
      if (av) av.click();
    })()`);
    await sleep(650);
    await cdp.eval(`window.__nvl.hoverAndClick('Profil Ayarları', 'header')`);
    await sleep(1000);
  }
  await cdp.eval(`window.__nvl.hoverAndClick(${JSON.stringify(tabLabel)}, '.aida-settings-modal-sidebar')`);
  await sleep(650);
}

async function closeProfileModal(cdp) {
  await cdp.eval(`(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const v = btns.find(b => (b.innerText || '').trim() === 'Vazgeç');
    if (v) v.click();
  })()`);
  await sleep(450);
}

async function cycleCallouts(cdp, count) {
  return Array.from({ length: count }, (_, i) => ({
    atMs: 700 + i * 1800,
    run: async () => {
      await cdp.eval(`(() => {
        document.querySelectorAll('.callout').forEach((el, idx) => el.classList.toggle('active', idx === ${i}));
        const el = document.getElementById('co-${i}');
        if (el) {
          const r = el.getBoundingClientRect();
          window.__nvl.move(r.left + 26, r.top + r.height / 2);
          window.__nvl.highlightRect(r);
        }
      })()`);
    },
  }));
}

async function recordWebPhoneVideo(cdp) {
  const dir = path.join(LIVE_OUT_ROOT, "uygulama-web-telefon-egitimi");
  fs.mkdirSync(dir, { recursive: true });
  console.log("\n========================================================");
  console.log("  VIDEO 1/3: WEB TELEFON & ÇAĞRI PANELİ + PROFİL (15 Sahne)");
  console.log("========================================================");

  // s01_login (real live /login in fresh clean session)
  await recordWebLoginClip(path.join(dir, "s01_login.mp4"), path.join(dir, "thumb.jpg"));

  // Navigate to Call Panel
  await openCallPanel(cdp);

  // s02_panel_pano_session: Pano + Temsilci Oturumu (Sistem Girişi Yap)
  await cdp.eval(`window.__nvl.hoverAndClick('Pano', 'main', true)`);
  await sleep(700);
  await captureClip(cdp, path.join(dir, "s02_panel_pano_session.mp4"), 6000, [
    { atMs: 400, run: async () => cdp.eval(`window.__nvl.hoverOnly('Pano', 'main', true)`) },
    { atMs: 2000, run: async () => cdp.eval(`(() => { window.__nvl.move(540, 220); window.__nvl.clearHighlight(); })()`) },
    { atMs: 3600, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sistem Girişi Yap', 'main') || window.__nvl.hoverOnly('Mola', 'main')`) },
    { atMs: 5000, run: async () => cdp.eval(`window.__nvl.move(280, 710)`) },
  ]);

  // s03_panel_tabs_1: Temsilciler -> Hızlı Arama -> Kayıp Çağrı
  await captureClip(cdp, path.join(dir, "s03_panel_tabs_1.mp4"), 6500, [
    { atMs: 300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Temsilciler', 'main', true)`) },
    { atMs: 2400, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Hızlı Arama', 'main', true)`) },
    { atMs: 4400, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Kayıp Çağrı', 'main', true)`) },
  ]);

  // s04_panel_tabs_2: Rehber -> Çağrı Geçmişi -> Sesli Posta -> Sohbet -> Masa Telefonum
  await captureClip(cdp, path.join(dir, "s04_panel_tabs_2.mp4"), 7800, [
    { atMs: 250, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Rehber', 'main', true)`) },
    { atMs: 1800, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Çağrı Geçmişi', 'main', true)`) },
    { atMs: 3300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Sesli Posta', 'main', true)`) },
    { atMs: 4800, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Sohbet', 'main', true)`) },
    { atMs: 6300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Masa Telefonum', 'main', true)`) },
  ]);

  // s05_webphone_idle: Web Telefon Idle + Sistem Kontrolü
  await cdp.eval(`window.__nvl.hoverAndClick('Web Telefon', 'main', true)`);
  await sleep(1000);
  await captureClip(cdp, path.join(dir, "s05_webphone_idle.mp4"), 6000, [
    { atMs: 500, run: async () => cdp.eval(`window.__nvl.move(480, 340)`) },
    { atMs: 2000, run: async () => cdp.eval(`window.__nvl.move(860, 290)`) },
    { atMs: 3400, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Web Telefon Sistem Kontrolü', 'main')`) },
    {
      atMs: 5300,
      run: async () => cdp.eval(`(() => {
        const closeX = Array.from(document.querySelectorAll('div[class*="fixed"] button')).find(b => {
          const t = (b.innerText || '').trim();
          return b.querySelector('svg.lucide-x') || /^(kapat|anladım|vazgeç)$/i.test(t) || t.includes('Anladım');
        });
        if (closeX) closeX.click();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      })()`),
    },
  ]);
  // Double-ensure diagnostics modal is completely closed before active call scenes!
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
  })()`);
  await sleep(600);

  // Freeze timers & collapse outer sidebar for spacious Active Call showcase
  await cdp.eval(`(() => {
    const aside = document.querySelector('aside');
    const toggleBtn = aside && Array.from(aside.querySelectorAll('button')).find(b => {
      const t = (b.getAttribute('title') || '').toLowerCase();
      return t.includes('daralt') || t.includes('gizle') || b.querySelector('svg.lucide-panel-left-close');
    });
    if (toggleBtn) toggleBtn.click();
    const maxId = setTimeout(() => {}, 0);
    for (let i = 1; i <= maxId; i++) { clearInterval(i); clearTimeout(i); }
    window.setInterval = () => 0;
  })()`);
  await sleep(500);

  // s06_incoming_ringing
  await injectWebphoneState(cdp, {
    wpPatch: {
      registered: true, isWebphoneScreenActive: true, callStatus: "Ringing",
      remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu",
      callDuration: 0, isMuted: false, isOnHold: false, activeLineId: "line-1",
      lines: [{ id: "line-1", lineNumber: 1, callStatus: "Ringing", remoteNumber: "0532***1234", remoteDisplayName: "Ahmet Yılmaz", queueName: "Satış Kuyruğu", callDuration: 0, isMuted: false, isOnHold: false }],
    },
    acwPatch: { active: false, remaining: 0, duration: 30, queueName: "" },
  });
  await sleep(450);
  await captureClip(cdp, path.join(dir, "s06_incoming_ringing.mp4"), 5500, [
    { atMs: 600, run: async () => cdp.eval(`window.__nvl.move(740, 260)`) },
    { atMs: 2200, run: async () => cdp.eval(`window.__nvl.hoverOnly('360° Kart', 'main') || window.__nvl.move(740, 380)`) },
    { atMs: 3600, run: async () => cdp.eval(`window.__nvl.hoverOnly('Yanıtla', 'main')`) },
    { atMs: 4700, run: async () => cdp.eval(`window.__nvl.hoverOnly('Reddet', 'main')`) },
  ]);

  // s07_active_incall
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
  await sleep(450);
  await captureClip(cdp, path.join(dir, "s07_active_incall.mp4"), 6800, [
    { atMs: 400, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sessiz', 'main')`) },
    { atMs: 1400, run: async () => cdp.eval(`window.__nvl.hoverOnly('Beklet', 'main')`) },
    { atMs: 2400, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Gürültü', 'main')`) },
    { atMs: 3400, run: async () => cdp.eval(`window.__nvl.hoverOnly('KVKK', 'main')`) },
    { atMs: 4400, run: async () => cdp.eval(`window.__nvl.hoverOnly('Cihaz Değiş', 'main')`) },
    { atMs: 5400, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Tuşlar', 'main')`) },
  ]);
  await cdp.eval(`window.__nvl.hoverAndClick('Tuşlar', 'main')`);
  await sleep(250);

  // s08_transfer
  await captureClip(cdp, path.join(dir, "s08_transfer.mp4"), 5600, [
    { atMs: 350, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Transfer', 'main')`) },
    { atMs: 2200, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kontrolsüz', 'main')`) },
    { atMs: 3900, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kontrollü', 'main') || window.__nvl.hoverOnly('Danışmalı', 'main')`) },
  ]);
  await cdp.eval(`window.__nvl.hoverAndClick('Transfer', 'main')`);
  await sleep(250);

  // s09_conference_dualline
  await captureClip(cdp, path.join(dir, "s09_conference_dualline.mp4"), 6400, [
    { atMs: 300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Konferans', 'main')`) },
    {
      atMs: 3200,
      run: async () => {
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
        await cdp.eval(`window.__nvl.move(620, 145)`);
      },
    },
    { atMs: 4900, run: async () => cdp.eval(`window.__nvl.move(900, 145)`) },
  ]);

  // s12_acw_notes (capture before leaving WebPhone state)
  await injectWebphoneState(cdp, {
    wpPatch: { callStatus: "Idle", remoteNumber: "", remoteDisplayName: "", queueName: "", callDuration: 0, lines: [] },
    acwPatch: { active: true, remaining: 24, duration: 30, queueName: "Satış Kuyruğu", callId: "demo-acw-1", callerNumber: "0532***1234", callerName: "Ahmet Yılmaz" },
    disposition: "Teklif İletildi",
    noteText: "Müşteriye yıllık abonelik teklifi iletildi. Yarın saat 10:00'da geri arama planlandı.",
  });
  await sleep(450);
  await captureClip(cdp, path.join(dir, "s12_acw_notes.mp4"), 5800, [
    { atMs: 500, run: async () => cdp.eval(`window.__nvl.hoverOnly('Teklif İletildi', 'main') || window.__nvl.move(620, 320)`) },
    { atMs: 2100, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Not Çıkar', 'main')`) },
    { atMs: 3600, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sesle Dikte', 'main') || window.__nvl.move(640, 480)`) },
    { atMs: 4800, run: async () => cdp.eval(`window.__nvl.hoverOnly('Notu Kaydet', 'main')`) },
  ]);

  // Reload cleanly to restore timers & open Avatar -> Profile Settings (all 11 tabs!)
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=santral-panosu` });
  await sleep(2400);
  await ensureOverlay(cdp);

  // s13_avatar_profile_1: Avatar dropdown + Tabs 1-4 (Avatar & Tema, Başlangıç Ekranı, Profiller & Yönlendirme, Donanım)
  await captureClip(cdp, path.join(dir, "s13_avatar_profile_1.mp4"), 8200, [
    {
      atMs: 300,
      run: async () => cdp.eval(`(() => {
        const header = document.querySelector('header');
        const av = Array.from(header?.querySelectorAll('button') || []).find(b => (b.innerText || '').includes('Anıl') || (b.innerText || '').includes('Müsait'));
        if (av) { const r = av.getBoundingClientRect(); window.__nvl.move(r.left + r.width/2, r.top + r.height/2); window.__nvl.highlightRect(r); av.click(); }
      })()`),
    },
    { atMs: 1800, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Profil Ayarları', 'header')`) },
    { atMs: 3200, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Avatar & Tema', '.aida-settings-modal-sidebar')`) },
    { atMs: 4600, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Başlangıç Ekranı', '.aida-settings-modal-sidebar')`) },
    { atMs: 6000, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Profiller & Yönlendirme', '.aida-settings-modal-sidebar')`) },
    { atMs: 7300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Donanım', '.aida-settings-modal-sidebar')`) },
  ]);

  // s14_profile_2: Tabs 5-8 (Klavye Kısayolları, Ortak Masa Telefonu, Güvenlik, Uygulamalar & İndir)
  await captureClip(cdp, path.join(dir, "s14_profile_2.mp4"), 7200, [
    { atMs: 300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Klavye Kısayolları', '.aida-settings-modal-sidebar')`) },
    { atMs: 2100, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Ortak Masa Telefonu', '.aida-settings-modal-sidebar')`) },
    { atMs: 3900, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Güvenlik', '.aida-settings-modal-sidebar')`) },
    { atMs: 5600, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Uygulamalar & İndir', '.aida-settings-modal-sidebar')`) },
  ]);

  // s15_profile_3_logout: Tabs 9-11 (Çağrı Paneli, Üst Bar Özelleştirme, Canlı İzleme Paneli) + Avatar Çıkış highlight
  await captureClip(cdp, path.join(dir, "s15_profile_3_logout.mp4"), 7400, [
    { atMs: 300, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Çağrı Paneli', '.aida-settings-modal-sidebar')`) },
    { atMs: 2000, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Üst Bar Özelleştirme', '.aida-settings-modal-sidebar')`) },
    { atMs: 3800, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Canlı İzleme Paneli', '.aida-settings-modal-sidebar') || window.__nvl.hoverAndClick('Temsilci İzleme Paneli', '.aida-settings-modal-sidebar')`) },
    {
      atMs: 5600,
      run: async () => {
        await closeProfileModal(cdp);
        await cdp.eval(`(() => {
          const header = document.querySelector('header');
          const av = Array.from(header?.querySelectorAll('button') || []).find(b => (b.innerText || '').includes('Anıl') || (b.innerText || '').includes('Müsait'));
          if (av) av.click();
        })()`);
        await sleep(300);
        await cdp.eval(`window.__nvl.hoverOnly('Çıkış Yap', 'header')`);
      },
    },
  ]);

  // s10_live_translate (Studio stage with real v316 Live Translate high-res captures)
  let tmp = await renderStudioStage(cdp, {
    title: "Geniş Canlı Yapay Zeka Çeviri Penceresi (9 Dil)",
    badge: "CANLI ÇEVİRİ • REALTIME WS",
    layout: "split_side",
    shots: [{ path: "v316/shot_3_popup.png" }],
    callouts: [
      { h: "1. Üst KVKK, Sessiz & Beklet Şeridi", p: "Pencereden çıkmadan mikrofonu kapatın, müşteriyi bekletin veya KVKK (*9) ses kaydını duraklatın." },
      { h: "2. Otomatik Müşteri Bilgilendirme Anonsu", p: "Çeviri açıldığında müşteriye kendi dilinde bilgilendirme anonsu çağrı başına bir kez otomatik okunur." },
      { h: "3. 3 Modlu Dinleme & − / + Punto Ayarı", p: "Orijinal, Orijinal + Türkçe veya Sadece Türkçe sesle dinleme modunu ⚙ Ayarlar menüsünden seçin." },
    ],
  });
  await captureClip(cdp, path.join(dir, "s10_live_translate.mp4"), 6200, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // s11_biometrics_sos_pip (Studio stage with real Document PiP + vertical translate capture)
  tmp = await renderStudioStage(cdp, {
    title: "Biyometrik Ses İzi, Süpervizör SOS & Yüzen PiP Telefon",
    badge: "SES İZİ • SOS • DOCUMENT PiP",
    layout: "split_side",
    shots: [{ path: "v316/shot_1_pip.png" }],
    callouts: [
      { h: "1. 3 Saniyede Biyometrik Ses İzi", p: "Görüşme kesilmeden müşterinin 3 saniyelik ses örneğiyle akustik doğrulama ve sahtecilik kontrolü yapılır." },
      { h: "2. Süpervizör Sessiz Yardım İste (SOS)", p: "Müşteriye belli etmeden süpervizöre canlı alarm düşer; tek tıkla Dinle, Sufle veya Devral başlatılır." },
      { h: "3. Google Meet Tarzı Yüzen Mini Telefon (PiP)", p: "CRM veya Excel'e geçtiğinizde her zaman üstte otomatik açılır; Çeviri'ye basınca dikey genişler." },
    ],
  });
  await captureClip(cdp, path.join(dir, "s11_biometrics_sos_pip.mp4"), 6200, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });
}

async function recordDesktopVideo(cdp) {
  const dir = path.join(LIVE_OUT_ROOT, "uygulama-runa-masaustu-egitimi");
  const webDir = path.join(LIVE_OUT_ROOT, "uygulama-web-telefon-egitimi");
  fs.mkdirSync(dir, { recursive: true });
  console.log("\n========================================================");
  console.log("  VIDEO 2/3: RUNA MASAÜSTÜ (Windows & macOS) (12 Sahne)");
  console.log("========================================================");

  // d01_download: Live Avatar -> Profil Ayarları -> Uygulamalar & İndir
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=santral-panosu` });
  await sleep(2200);
  await ensureOverlay(cdp);
  await openAvatarProfileTab(cdp, "Uygulamalar & İndir");
  await sleep(600);
  await captureClip(cdp, path.join(dir, "d01_download.mp4"), 6200, [
    { atMs: 500, run: async () => cdp.eval(`window.__nvl.hoverOnly('Windows', 'body') || window.__nvl.move(560, 340)`) },
    { atMs: 2200, run: async () => cdp.eval(`window.__nvl.hoverOnly('macOS', 'body') || window.__nvl.move(760, 340)`) },
    { atMs: 4100, run: async () => cdp.eval(`window.__nvl.hoverOnly('Hazır Ayar', 'body') || window.__nvl.move(660, 480)`) },
  ], path.join(dir, "thumb.jpg"));
  await closeProfileModal(cdp);

  // d02_desktop_login: REAL desktop/src/login/login.html live in Chrome!
  const loginFile = "file://" + path.join(REPO_ROOT, "desktop/src/login/login.html");
  await cdp.send("Page.navigate", { url: loginFile });
  await sleep(900);
  await ensureOverlay(cdp);
  await captureClip(cdp, path.join(dir, "d02_desktop_login.mp4"), 6800, [
    {
      atMs: 500,
      run: async () => cdp.eval(`(() => {
        const h = document.getElementById('hostInput');
        if (h) { const r = h.getBoundingClientRect(); window.__nvl.move(r.left+120, r.top+20); window.__nvl.highlightRect(r); h.value = 'app.nornia.com.tr'; }
      })()`),
    },
    {
      atMs: 1900,
      run: async () => cdp.eval(`(() => {
        const u = document.getElementById('usernameInput');
        if (u) { const r = u.getBoundingClientRect(); window.__nvl.move(r.left+120, r.top+20); window.__nvl.highlightRect(r); u.value = '1000'; }
      })()`),
    },
    {
      atMs: 3400,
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
      atMs: 5400,
      run: async () => cdp.eval(`(() => {
        const cb = document.getElementById('autoStartCheck') || document.querySelector('input[type="checkbox"]');
        if (cb) { const r = cb.getBoundingClientRect(); window.__nvl.move(r.left+60, r.top+10); window.__nvl.highlightRect({left:r.left-6,top:r.top-6,width:240,height:28}); }
      })()`),
    },
  ]);

  // d03_offline_tray: REAL desktop/src/offline/offline.html live in Chrome!
  const offlineFile = "file://" + path.join(REPO_ROOT, "desktop/src/offline/offline.html");
  await cdp.send("Page.navigate", { url: offlineFile });
  await sleep(900);
  await ensureOverlay(cdp);
  await captureClip(cdp, path.join(dir, "d03_offline_tray.mp4"), 5500, [
    { atMs: 600, run: async () => cdp.eval(`window.__nvl.move(640, 340)`) },
    { atMs: 2600, run: async () => cdp.eval(`window.__nvl.hoverOnly('Yeniden Dene') || window.__nvl.move(540, 520)`) },
    { atMs: 4100, run: async () => cdp.eval(`window.__nvl.hoverOnly('Sunucu Değiştir') || window.__nvl.move(740, 520)`) },
  ]);

  // d04_audio_webhid: Desktop 3 Independent Audio + USB WebHID + System Tray studio stage
  let tmp = await renderMobileCustomStage(cdp, "desktop_tray_audio");
  await captureClip(cdp, path.join(dir, "d04_audio_webhid.mp4"), 6200, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // Reuse freshly recorded live interactive scenes from the same run (all identical real UI inside RUNA Desktop Electron frame!)
  const reuseMap = {
    "d05_panel_menus.mp4": "s03_panel_tabs_1.mp4",
    "d06_click2call_incoming.mp4": "s06_incoming_ringing.mp4",
    "d07_active_controls.mp4": "s07_active_incall.mp4",
    "d08_transfer_conf.mp4": "s08_transfer.mp4",
    "d09_translate_sos.mp4": "s10_live_translate.mp4",
    "d10_acw_callflip.mp4": "s12_acw_notes.mp4",
    "d11_profile_1.mp4": "s13_avatar_profile_1.mp4",
    "d12_profile_2_logout.mp4": "s15_profile_3_logout.mp4",
  };
  for (const [dst, src] of Object.entries(reuseMap)) {
    const srcPath = path.join(webDir, src);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, path.join(dir, dst));
      console.log(`  [CLIP] ${dst} (shared live UI capture from ${src})`);
    }
  }
}

async function recordMobileVideo(cdp) {
  const dir = path.join(LIVE_OUT_ROOT, "uygulama-runa-mobil-egitimi");
  fs.mkdirSync(dir, { recursive: true });
  console.log("\n========================================================");
  console.log("  VIDEO 3/3: RUNA MOBİL (iOS & Android) (12 Sahne)");
  console.log("========================================================");

  // m01_download_qr: Live Avatar -> Profil Ayarları -> Uygulamalar & İndir (scrolled to Mobil + QR!)
  await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=santral-panosu` });
  await sleep(2200);
  await ensureOverlay(cdp);
  await openAvatarProfileTab(cdp, "Uygulamalar & İndir");
  await sleep(600);
  await captureClip(cdp, path.join(dir, "m01_download_qr.mp4"), 6000, [
    {
      atMs: 500,
      run: async () => cdp.eval(`(() => {
        const sc = document.querySelector('.aida-settings-modal-body, .overflow-y-auto');
        if (sc) sc.scrollTo({ top: 380, behavior: 'smooth' });
      })()`),
    },
    { atMs: 2200, run: async () => cdp.eval(`window.__nvl.hoverOnly('iOS', 'body') || window.__nvl.move(620, 420)`) },
    { atMs: 3900, run: async () => cdp.eval(`window.__nvl.hoverOnly('QR', 'body') || window.__nvl.move(860, 460)`) },
  ], path.join(dir, "thumb.jpg"));
  await closeProfileModal(cdp);

  // m02_mobile_login_qr: Native Mobile Login + QR 3-sec Scanner Animation
  let tmp = await renderMobileCustomStage(cdp, "login_qr");
  await captureClip(cdp, path.join(dir, "m02_mobile_login_qr.mp4"), 6800, [
    ...(await cycleCallouts(cdp, 3)),
    {
      atMs: 2500,
      run: async () => cdp.eval(`(() => {
        const btn = document.getElementById('mQrBtn');
        if (btn) { const r = btn.getBoundingClientRect(); window.__nvl.move(r.left+19, r.top+19); window.__nvl.ripple(r.left+19, r.top+19); }
        const ov = document.getElementById('mQrOverlay');
        if (ov) ov.style.display = 'flex';
      })()`),
    },
  ]);
  fs.rmSync(tmp, { force: true });

  // m03_home_dialpad: Real runa-mobile-overview.jpg inside phone studio stage
  tmp = await renderStudioStage(cdp, {
    title: "Mobil Ana Arayüz, Otomatik Tema & Tuş Takımı",
    badge: "RUNA MOBİL • ANA EKRAN",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-overview.jpg" }],
    callouts: [
      { h: "1. Otomatik Koyu / Açık OS Teması", p: "iOS ve Android işletim sisteminizin tema tercihini anlık olarak otomatik uygular." },
      { h: "2. Kurumsal Kimlikle Dış & Dahili Arama", p: "Tuş takımından arama yaptığınızda karşı tarafta şirket numaranız görünür, şahsi numaranız gizli kalır." },
      { h: "3. 4 Ana Alt Sekme + Daha Fazlası", p: "Çağrı Geçmişi, Rehber, Telefon, Sohbet ve Daha Fazlası menülerine başparmakla tek dokunuş." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m03_home_dialpad.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m04_bottom_tabs: Real runa-mobile-navigation.jpg
  tmp = await renderStudioStage(cdp, {
    title: "Çağrı Geçmişi, Kurumsal Rehber (360°) & Ekip Sohbeti",
    badge: "RUNA MOBİL • ALT NAVİGASYON",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-navigation.jpg" }],
    callouts: [
      { h: "1. Çağrı Geçmişi & Tek Dokunuş Geri Arama", p: "Gelen, giden ve cevapsız kurumsal aramalarınız tarih-saat sırasıyla listelenir." },
      { h: "2. Kurumsal Rehber & 360° Müşteri Kartı", p: "Tüm şirket kişilerini arayıp geçmiş çağrı, sohbet ve notları cebinizden inceleyin." },
      { h: "3. Ekip İçi Mesajlaşma (Sohbet)", p: "Ekip arkadaşlarınızla anlık yazışın ve müşteri kanallarını mobilde takip edin." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m04_bottom_tabs.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m05_lockscreen_call: CallKit / Android Fullscreen Lockscreen Incoming Call
  tmp = await renderMobileCustomStage(cdp, "callkit_lockscreen");
  await captureClip(cdp, path.join(dir, "m05_lockscreen_call.mp4"), 6000, [
    ...(await cycleCallouts(cdp, 3)),
    {
      atMs: 4200,
      run: async () => cdp.eval(`(() => {
        const b = document.getElementById('mAcceptBtn');
        if (b) { const r = b.getBoundingClientRect(); window.__nvl.move(r.left+33, r.top+33); window.__nvl.ripple(r.left+33, r.top+33); }
      })()`),
    },
  ]);
  fs.rmSync(tmp, { force: true });

  // m06_mobile_active_call: Real runa-mobile-call-experience.jpg
  tmp = await renderStudioStage(cdp, {
    title: "Mobil Aktif Çağrı: Hoparlör, Sessiz, Beklet & 3×4 DTMF",
    badge: "RUNA MOBİL • AKTİF GÖRÜŞME",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-call-experience.jpg" }],
    callouts: [
      { h: "1. Native Hoparlör / Ahize / Bluetooth", p: "iOS AVAudioSession ve Android AudioManager üzerinden tek dokunuşla ses çıkışı değiştirin." },
      { h: "2. Sessiz, Beklet & Yerinde 3×4 DTMF", p: "Görüşme ekranından ayrılmadan IVR tuşlaması yapın veya müşteriyi bekleme müziğine alın." },
      { h: "3. Akıllı Ağ Zayıflama Uyarısı", p: "Yalnızca mobil veri/Wi-Fi zayıfladığında beliren yalın bağlantı kalitesi uyarısı sunar." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m06_mobile_active_call.mp4"), 6200, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m07_mobile_transfer: Dual view (mobile call experience + transfer panel)
  tmp = await renderStudioStage(cdp, {
    title: "Mobilde 2. Hat Açma, Kontrolsüz & Danışmalı Transfer",
    badge: "RUNA MOBİL • 2. HAT & TRANSFER",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-call-experience.jpg" }],
    callouts: [
      { h: "1. İkinci Hat (Yeni Çağrı Başlat)", p: "Aktif görüşmeyi beklemeye alıp ikinci bir dahili veya dış numarayı aynı anda arayın." },
      { h: "2. Kontrolsüz (Kör) Transfer", p: "Hedef dahili veya kuyruğu seçip müşteriyi tek dokunuşla anında aktarın." },
      { h: "3. Kontrollü (Danışmalı) Transfer", p: "Önce arkadaşınızla ön görüşme yapın, ardından tek dokunuşla iki hattı birleştirin." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m07_mobile_transfer.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m08_mobile_translate: Mobile Fullscreen Live AI Translate
  tmp = await renderMobileCustomStage(cdp, "mobile_translate");
  await captureClip(cdp, path.join(dir, "m08_mobile_translate.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m09_multitask_callflip: Green return bar + *11 Call Flip
  tmp = await renderStudioStage(cdp, {
    title: "Arama Ekranına Dön Şeridi & Call Flip (*11)",
    badge: "RUNA MOBİL • ÇOKLU GÖREV & *11",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-navigation.jpg" }],
    callouts: [
      { h: "1. Yeşil 'Arama Ekranına Dön' Şeridi", p: "Görüşme sırasında Rehber veya Sohbet'e geçerseniz üstteki yeşil şeride dokunup anında dönün." },
      { h: "2. Masaüstünden Cebe Call Flip (*11)", p: "Ofisten çıkarken mobil tuş takımından *11 tuşlayın; bilgisayardaki görüşme kesilmeden cebinize geçer." },
      { h: "3. Kesintisiz Kurumsal Devamlılık", p: "Müşteri hiçbir kopma veya bekleme yaşamadan görüşmeye devam eder." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m09_multitask_callflip.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m10_more_modules: Real runa-mobile-more-profiles.jpg
  tmp = await renderStudioStage(cdp, {
    title: "Daha Fazlası Menüsü: 5 Ek Çalışma Modülü",
    badge: "RUNA MOBİL • DAHA FAZLASI",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-more-profiles.jpg" }],
    callouts: [
      { h: "1. Bağlı Hesap & Dahili Başlığı", p: "Hangi kullanıcı ve dahili numara ile oturum açtığınızı en üstte net biçimde görün." },
      { h: "2. Pano, Temsilciler & Hızlı Arama", p: "Günlük çağrı istatistikleri, ekip canlı durumu ve hızlı arama kısayollarına ulaşın." },
      { h: "3. Kayıp Çağrı & Sesli Posta", p: "Cevapsız aramaları geri arayın ve bırakılan sesli mesajları cep telefonunuzdan dinleyin." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m10_more_modules.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m11_profiles_multidevice: Profiles & multi-device ring sync
  tmp = await renderStudioStage(cdp, {
    title: "Tek Dokunuşla Profil Değiştirme & Çoklu Cihaz",
    badge: "RUNA MOBİL • PROFİLLER",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-more-profiles.jpg" }],
    callouts: [
      { h: "1. Müsait / Dışarıda / Toplantı / Diğer", p: "Tek dokunuşla profil değiştirin; o profile tanımlı yönlendirme kuralları anında aktifleşsin." },
      { h: "2. Eşzamanlı Çoklu Cihaz (5 Cihaz)", p: "Web, Masaüstü, IP Telefon ve Mobil aynı anda çalar; birinden açınca diğerleri otomatik susar." },
      { h: "3. Santral ile Gerçek Zamanlı Senkron", p: "Mobilde değiştirdiğiniz durum ekip arkadaşlarınızın Temsilciler ekranında anında görünür." },
    ],
  });
  await captureClip(cdp, path.join(dir, "m11_profiles_multidevice.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });

  // m12_safe_logout: Safe Logout with confirmation modal
  tmp = await renderStudioStage(cdp, {
    title: "Onay Modallı Güvenli Çıkış & SIP Kaydı Temizleme",
    badge: "RUNA MOBİL • GÜVENLİ ÇIKIŞ",
    layout: "split_side",
    shots: [{ path: "apps/runa-mobile-more-profiles.jpg" }],
    callouts: [
      { h: "1. Daha Fazlası → Çıkış Yap", p: "Mesai sonunda veya hesap değiştirirken ekranın altındaki Çıkış Yap butonuna dokunun." },
      { h: "2. Onay Penceresi & SIP Unregister", p: "Onayladığınızda hem oturum hem de arka plandaki VoIP/SIP kaydı santralden temizce kapatılır." },
      { h: "3. Tüm Rehberler Tek Adreste", p: "Yazılı rehber, görseller, PDF indirme ve eğitim videoları: dokuman.nornia.com.tr" },
    ],
  });
  await captureClip(cdp, path.join(dir, "m12_safe_logout.mp4"), 6000, await cycleCallouts(cdp, 3));
  fs.rmSync(tmp, { force: true });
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

  fs.mkdirSync(LIVE_OUT_ROOT, { recursive: true });
  const { dir: profileDir } = getSharedProfileDir("nornia_app_videos");
  const { proc, cdp } = await launchChrome(9360, profileDir);
  try {
    await ensureLiveLogin(cdp, PBX_URL, PBX_USER, PBX_PASS);

    if (targetSlugs.includes("uygulama-web-telefon-egitimi")) {
      await recordWebPhoneVideo(cdp);
    }
    if (targetSlugs.includes("uygulama-runa-masaustu-egitimi")) {
      await recordDesktopVideo(cdp);
    }
    if (targetSlugs.includes("uygulama-runa-mobil-egitimi")) {
      await recordMobileVideo(cdp);
    }
    console.log("\n[TAMAMLANDI] Tüm canlı uygulama sahneleri kaydedildi:", LIVE_OUT_ROOT);
  } finally {
    cdp.close();
    try { proc.kill("SIGTERM"); } catch {}
  }
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
