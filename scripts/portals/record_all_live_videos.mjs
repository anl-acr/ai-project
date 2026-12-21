#!/usr/bin/env node
/**
 * Nornia Canlı Tarayıcı Etkileşimli Eğitim Videosu Kaydedicisi (119 Menü -> 238 TR+EN Video)
 * ===========================================================================================
 * Her menü için gerçek https://app.nornia.com.tr üzerinde:
 *   1. Canlı sayfayı açar, tüm telefon numaralarını gerçek zamanlı 0506***0102 maskeler
 *   2. Animasyonlu yeşil imleç + tıklama halkası ile gerçek menüleri, KPI kartlarını,
 *      iç sekmeleri, grafikleri, filtre/ekle/düzenle pencerelerini güvenle (salt-okunur!)
 *      tıklayıp gezerek 4 gerçek canlı video klibi (s1_live..s4_live) kaydeder
 *   3. `compose_live_bilingual.py` ile aynı canlı kaydı hem Türkçe (tr-TR-EmelNeural,
 *      KVKK -> "Ka Ve Kaa Kaa") hem İngilizce (en-US-JennyNeural) HD MP4 olarak üretir
 *
 * Kullanım:
 *   node scripts/portals/record_all_live_videos.mjs --slug kullanicilar,rapor-cdr
 *   node scripts/portals/record_all_live_videos.mjs --workers 4
 */

import fs from "fs";
import os from "os";
import path from "path";
import { spawn, execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { ensureLiveLogin } from "./_shared_live_login.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const PBX_URL = (process.env.NORNIA_PBX_URL || "https://app.nornia.com.tr").replace(/\/+$/, "");
const PBX_USER = process.env.NORNIA_PBX_USER || "anl.acr@gmail.com";
const PBX_PASS = process.env.NORNIA_PBX_PASS || "test";
const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PY_BIN = path.join(REPO_ROOT, "backend/venv/bin/python3");
const COMPOSE_PY = path.join(__dirname, "compose_live_bilingual.py");
const RENDER_PY = path.join(__dirname, "render_studio_videos.py");
const CHAPTERS_JSON = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/chapters_export.json";
const SCRIPTS_JSON = path.join(__dirname, "video_scripts_catalog.json");
const DONE_MARKER_DIR = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/live_done_markers";
const FFMPEG = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1";

const PRESERVE_LIVE_SLUGS = new Set(["rapor-ses-kaydi-erisim"]);
const VIEW_W = 1280;
const VIEW_H = 800;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Special route & live interaction recipes for chapters that need custom live navigation
const SPECIAL_RECIPES = {
  "kurulum-dokumani": { externalUrl: "https://dokuman.nornia.com.tr/kurulum-dokumani/", mode: "docs_kurulum" },
  "ilk-kurulum-sihirbazi": { url: "/?tab=ayarlar&subtab=santral-ayarlari", mode: "settings" },
  "masaustu-mobil-ve-webphone": { url: "/?tab=santral-panosu", mode: "profile_apps" },
  "kisisel-profil-ve-ust-cubuk": { url: "/?tab=santral-panosu", mode: "profile_tabs" },
  "temsilci-cagri-paneli-kilavuzu": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Pano" },
  "temsilci-cagri-paneli": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Pano" },
  "cagri-paneli-pano": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Pano" },
  "cagri-paneli-web-telefon-aktif-cagri": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Web Telefon", subBtn: "Web Telefon Sistem Kontrolü" },
  "cagri-paneli-temsilciler": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Temsilciler" },
  "cagri-paneli-hizli-arama": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Hızlı Arama", subBtn: "Yeni Hızlı Arama Ekle" },
  "cagri-paneli-kayip-cagri": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Kayıp Çağrı", subBtn: "Yeni Geri Arama Hatırlatıcısı Ekle" },
  "cagri-paneli-rehber": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Rehber" },
  "cagri-paneli-cagri-gecmisi": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Çağrı Geçmişi", subBtn: "Filtreler" },
  "cagri-paneli-sesli-posta": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Sesli Posta" },
  "cagri-paneli-sohbet": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Sohbet", subBtn: "Yeni İç Yazışma Başlat" },
  "cagri-paneli-masa-telefonum": { url: "/?tab=cagri-merkezi", mode: "agent_tab", agentTab: "Masa Telefonum", subBtn: "Güncel Oto-Provizyon Kodunu Önizle" },
  "sistem-mimarisi-ve-servis-haritasi": { url: "/?tab=sistem-durumu", mode: "generic" },
  "cagri-ve-ses-akisi-mimarisi": { url: "/?tab=troubleshooting", mode: "generic" },
  "yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi": { url: "/?tab=yapay-zeka-temsilcileri", mode: "crud" },
  "nornia-connect-tunel-ve-merkez-hub-mimarisi": { url: "/?tab=ayarlar&subtab=nornia-connect", mode: "settings" },
  "veritabani-coklu-kiraci-ve-guvenlik-mimarisi": { url: "/?tab=security", mode: "generic" },
  "desktop-ve-mobil-sdk-rehberi": { externalUrl: "https://api.nornia.com.tr/", mode: "docs_api" },
};

function resolveRecipe(ch) {
  if (SPECIAL_RECIPES[ch.id]) return SPECIAL_RECIPES[ch.id];
  const route = ch.pbxRoute || "/?tab=santral-panosu";
  if (ch.id.startsWith("rapor-") || ch.id === "ozel-rapor-tasarimcisi") {
    return { url: route, mode: "report" };
  }
  if (route.includes("tab=ayarlar")) {
    return { url: route, mode: "settings" };
  }
  if (
    ["kullanicilar", "acd-kuyruk", "calma-gruplari", "dis-hat-tanimi", "gelen-arama-kurali",
     "giden-arama-kurali", "ai-temsilcileri", "anons-yonetimi", "oto-provizyon",
     "cagri-toplama-grubu", "abone-grubu", "rehber", "konferans", "hizli-arama",
     "numara-engelleme", "mesai-ve-resmi-tatiller", "dis-arama-dialer", "zamanlanmis-raporlar",
     "acil-durum-bildirim-merkezi", "arama-akis-yonetimi", "kural-ve-senaryo-editoru",
     "bilgi-bankasi-rag", "omnichannel-chatbot"].includes(ch.id)
  ) {
    return { url: route, mode: "crud" };
  }
  return { url: route, mode: "generic" };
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
    return r?.result?.value;
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function waitForCdp(port) {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const p = (await r.json()).find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (p) return p.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error(`Chrome CDP timeout on port ${port}`);
}

// Language-neutral live cursor + click ripple + focus spotlight + real-time phone/secret masking
const LIVE_CURSOR_AND_MASK_JS = `(() => {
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
      try { if (e.value) e.value = ""; } catch {}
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
      #nv-cur { position: fixed; left: 640px; top: 400px; width: 28px; height: 28px; transform: translate(-4px, -4px); transition: left 0.62s cubic-bezier(0.22,1,0.36,1), top 0.62s cubic-bezier(0.22,1,0.36,1), opacity 0.25s ease; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.38)); }
      #nv-rip { position: fixed; width: 48px; height: 48px; border-radius: 9999px; border: 3px solid #10b981; background: rgba(16,185,129,0.22); transform: translate(-50%, -50%) scale(0.2); opacity: 0; }
      #nv-ring { position: fixed; border-radius: 14px; border: 2.5px solid rgba(16,185,129,0.88); box-shadow: 0 0 0 4px rgba(16,185,129,0.16); opacity: 0; transition: all 0.4s cubic-bezier(0.22,1,0.36,1); }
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

  const FORBIDDEN_RE = /^(kaydet|save|sil|delete|kaldır|remove|başlat|start|durdur|stop|yeniden başlat|restart|oluştur|create|gönder|send|çıkış|logout|engelle|block|onayla|confirm|sıfırla|reset|yayınla|publish|satın al|ödeme)/i;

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
    isSafeEl(el) {
      if (!el) return false;
      const t = (el.innerText || el.getAttribute("title") || el.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim();
      if (FORBIDDEN_RE.test(t)) return false;
      if (/sil|delete|çıkış|logout|yeniden başlat|restart|sıfırla|sistem uyarısı|mikrofon izni/i.test(t)) return false;
      if (el.querySelector && el.querySelector('svg.lucide-trash, svg.lucide-trash-2, svg.lucide-alert-triangle')) return false;
      return true;
    },
    findVisible(selector, textRegexStr, scopeSel) {
      const root = scopeSel ? document.querySelector(scopeSel) : document;
      if (!root) return null;
      const re = textRegexStr ? new RegExp(textRegexStr, "i") : null;
      const minTop = scopeSel === "main" ? 76 : 0;
      const els = Array.from(root.querySelectorAll(selector));
      for (const el of els) {
        if (el.closest("#nv-live-layer")) continue;
        if (scopeSel === "main" && el.closest("header")) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 12 || r.height < 12 || r.top < minTop || r.bottom < 0 || r.top > window.innerHeight - 10) continue;
        const txt = (el.innerText || el.getAttribute("title") || el.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim();
        if (re && !re.test(txt)) continue;
        if (!window.__nvl.isSafeEl(el)) continue;
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), left: r.left, top: r.top, width: r.width, height: r.height, text: txt.slice(0, 60) };
      }
      return null;
    },
    clickVisible(selector, textRegexStr, scopeSel) {
      const root = scopeSel ? document.querySelector(scopeSel) : document;
      if (!root) return null;
      const re = textRegexStr ? new RegExp(textRegexStr, "i") : null;
      const minTop = scopeSel === "main" ? 76 : 0;
      const els = Array.from(root.querySelectorAll(selector));
      for (const el of els) {
        if (el.closest("#nv-live-layer")) continue;
        if (scopeSel === "main" && el.closest("header")) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 12 || r.height < 12 || r.top < minTop || r.bottom < 0 || r.top > window.innerHeight - 10) continue;
        const txt = (el.innerText || el.getAttribute("title") || el.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim();
        if (re && !re.test(txt)) continue;
        if (!window.__nvl.isSafeEl(el)) continue;
        el.click();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), text: txt.slice(0, 60) };
      }
      return null;
    },
    closeModals() {
      // Safe close of any open popup modal without saving
      const closeBtns = Array.from(document.querySelectorAll('button')).filter((b) => {
        const r = b.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const t = (b.innerText || "").trim();
        const ti = (b.getAttribute("title") || b.getAttribute("aria-label") || "").trim();
        return /^(vazgeç|kapat|iptal|cancel|close)$/i.test(t) || /^(kapat|close)$/i.test(ti);
      });
      if (closeBtns.length > 0) {
        closeBtns[closeBtns.length - 1].click();
        return true;
      }
      // Fallback: modal top-right X icon button inside fixed overlay
      const modalX = Array.from(document.querySelectorAll('div[class*="fixed"] button')).find((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 12 && r.width < 48 && r.height > 12 && r.height < 48 && b.querySelector('svg.lucide-x');
      });
      if (modalX) { modalX.click(); return true; }
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return false;
    },
    getKpiRects() {
      const main = document.querySelector("main") || document.body;
      const cards = Array.from(main.querySelectorAll("div.rounded-2xl, div.rounded-3xl, div.rounded-xl")).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 160 && r.width <= 460 && r.height >= 70 && r.height <= 220 && r.top >= 55 && r.top <= 420;
      });
      // Deduplicate overlapping parent/child rects
      const picked = [];
      for (const el of cards) {
        const r = el.getBoundingClientRect();
        if (picked.some((p) => Math.abs(p.left - r.left) < 30 && Math.abs(p.top - r.top) < 30)) continue;
        picked.push({ left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
        if (picked.length >= 4) break;
      }
      return picked;
    },
    scrollMain(toY) {
      const scrollers = [
        document.querySelector("main .overflow-y-auto"),
        document.querySelector("main"),
        document.scrollingElement || document.documentElement
      ].filter(Boolean);
      for (const el of scrollers) {
        if (el.scrollHeight > el.clientHeight + 40) {
          el.scrollTo({ top: toY, behavior: "smooth" });
          return true;
        }
      }
      window.scrollTo({ top: toY, behavior: "smooth" });
      return false;
    }
  };
})()`;

async function captureClip(cdp, outMp4, durationMs, actions = [], saveThumbPath = null) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nvl_clip_"));
  const entries = [];
  let idx = 0;
  const start = Date.now();
  let lastTs = start;
  const pending = actions.map((a) => ({ ...a, done: false }));

  try {
    while (true) {
      const now = Date.now();
      const elapsed = now - start;
      for (const act of pending) {
        if (!act.done && elapsed >= act.atMs) {
          act.done = true;
          try { await act.run(); } catch {}
        }
      }
      await cdp.eval(`window.__norniaMaskAll && window.__norniaMaskAll()`);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 82 });
      const capTs = Date.now();
      const fn = `f_${String(++idx).padStart(4, "0")}.jpg`;
      const buf = Buffer.from(data, "base64");
      fs.writeFileSync(path.join(tmpDir, fn), buf);
      if (saveThumbPath && idx === 1) {
        fs.writeFileSync(saveThumbPath, buf);
      }
      const dt = Math.max(0.04, (capTs - lastTs) / 1000);
      if (entries.length > 0) entries[entries.length - 1].dur = dt;
      entries.push({ file: fn, dur: 0.06 });
      lastTs = capTs;

      if (capTs - start >= durationMs) break;
      const wait = Math.max(5, 70 - (Date.now() - now)); // ~13-14 fps smooth live capture
      await sleep(wait);
    }

    const listPath = path.join(tmpDir, "frames.txt");
    const lines = [];
    for (const e of entries) {
      lines.push(`file '${path.join(tmpDir, e.file)}'`);
      lines.push(`duration ${e.dur.toFixed(4)}`);
    }
    lines.push(`file '${path.join(tmpDir, entries[entries.length - 1].file)}'`);
    fs.writeFileSync(listPath, lines.join("\n") + "\n");

    execFileSync(FFMPEG, [
      "-y", "-f", "concat", "-safe", "0", "-i", listPath,
      "-vf", `scale=${VIEW_W}:${VIEW_H}:flags=lanczos,format=yuv420p`,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-r", "24",
      outMp4
    ], { stdio: "ignore" });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function moveHighlightClick(cdp, selector, regexStr, scopeSel, click = true) {
  const pt = await cdp.eval(`window.__nvl.findVisible(${JSON.stringify(selector)}, ${JSON.stringify(regexStr || "")}, ${JSON.stringify(scopeSel || "")})`);
  if (!pt) return null;
  await cdp.eval(`window.__nvl.move(${pt.x}, ${pt.y}); window.__nvl.highlightRect(${JSON.stringify(pt)});`);
  await sleep(520);
  if (click) {
    await cdp.eval(`window.__nvl.ripple(${pt.x}, ${pt.y}); window.__nvl.clickVisible(${JSON.stringify(selector)}, ${JSON.stringify(regexStr || "")}, ${JSON.stringify(scopeSel || "")});`);
    await sleep(320);
    await cdp.eval(`window.__nvl.clearHighlight();`);
  }
  return pt;
}

async function recordChapterLive(cdp, ch, liveDir) {
  const recipe = resolveRecipe(ch);
  const targetUrl = recipe.externalUrl || `${PBX_URL}${recipe.url}`;

  await cdp.send("Page.navigate", { url: targetUrl });
  await sleep(2400);
  await cdp.eval(LIVE_CURSOR_AND_MASK_JS);

  // Special initial setup for agent workspace inner tab or profile modal
  if (recipe.mode === "agent_tab" && recipe.agentTab) {
    await moveHighlightClick(cdp, 'button, [role="tab"]', recipe.agentTab, "main", true);
    await sleep(850);
  } else if (recipe.mode === "profile_apps" || recipe.mode === "profile_tabs") {
    // Open top-right avatar dropdown -> Profil Ayarları
    await moveHighlightClick(cdp, "header button", "Anıl|Yönetici|Müsait|Profil", "header", true);
    await sleep(500);
    await moveHighlightClick(cdp, "button", "Profil Ayarları", "body", true);
    await sleep(900);
    if (recipe.mode === "profile_apps") {
      await moveHighlightClick(cdp, "button", "Uygulamalar", ".aida-settings-modal-sidebar", true);
      await sleep(700);
    }
  }

  // =========================================================================
  // SCENE 1 LIVE (4.5s): Arrival on live page + cursor highlight active menu/header
  // =========================================================================
  await captureClip(cdp, path.join(liveDir, "s1_live.mp4"), 4600, [
    {
      atMs: 300,
      run: async () => {
        const activeSide = await cdp.eval(`window.__nvl.findVisible('aside button[class*="bg-"], aside a[class*="bg-"], main h1, main h2', '', '')`);
        if (activeSide) {
          await cdp.eval(`window.__nvl.move(${activeSide.x}, ${activeSide.y}); window.__nvl.highlightRect(${JSON.stringify(activeSide)});`);
        } else {
          await cdp.eval(`window.__nvl.move(420, 130);`);
        }
      }
    },
    {
      atMs: 2400,
      run: async () => {
        await cdp.eval(`window.__nvl.clearHighlight(); window.__nvl.move(640, 260);`);
      }
    }
  ], path.join(liveDir, "thumb.jpg"));

  // =========================================================================
  // SCENE 2 LIVE (9.5s): Live KPI tour + smooth scroll down live table/page & back up
  // =========================================================================
  const kpis = (await cdp.eval(`window.__nvl.getKpiRects()`)) || [];
  const s2Actions = [];
  if (kpis.length >= 1) {
    s2Actions.push({
      atMs: 400,
      run: async () => {
        await cdp.eval(`window.__nvl.move(${kpis[0].x}, ${kpis[0].y}); window.__nvl.highlightRect(${JSON.stringify(kpis[0])});`);
      }
    });
  }
  if (kpis.length >= 2) {
    s2Actions.push({
      atMs: 2300,
      run: async () => {
        await cdp.eval(`window.__nvl.move(${kpis[1].x}, ${kpis[1].y}); window.__nvl.highlightRect(${JSON.stringify(kpis[1])});`);
      }
    });
  }
  if (kpis.length >= 3) {
    s2Actions.push({
      atMs: 4100,
      run: async () => {
        await cdp.eval(`window.__nvl.move(${kpis[2].x}, ${kpis[2].y}); window.__nvl.highlightRect(${JSON.stringify(kpis[2])});`);
      }
    });
  }
  s2Actions.push(
    {
      atMs: 5600,
      run: async () => {
        await cdp.eval(`window.__nvl.clearHighlight(); window.__nvl.move(640, 520); window.__nvl.scrollMain(340);`);
      }
    },
    {
      atMs: 8000,
      run: async () => {
        await cdp.eval(`window.__nvl.scrollMain(0); window.__nvl.move(540, 220);`);
      }
    }
  );
  await captureClip(cdp, path.join(liveDir, "s2_live.mp4"), 9600, s2Actions);

  // =========================================================================
  // SCENE 3 LIVE (11.5s): REAL LIVE INTERACTIVE DEMO tailored by page mode!
  // =========================================================================
  const s3Actions = [];
  if (recipe.mode === "report") {
    s3Actions.push(
      {
        atMs: 500,
        run: async () => {
          // Click Chart view toggle if available, else click a secondary tab
          const chartClicked = await moveHighlightClick(cdp, 'main button', 'Grafik|Chart', 'main', true);
          if (!chartClicked) {
            await moveHighlightClick(cdp, 'main button', 'Özet|Detay|Dağılım|Trend|Kullanıcı|Kuyruk', 'main', true);
          }
        }
      },
      {
        atMs: 4600,
        run: async () => {
          // Open Detaylı Filtreleme modal
          await moveHighlightClick(cdp, 'main button', 'Filtre', 'main', true);
        }
      },
      {
        atMs: 8200,
        run: async () => {
          // Hover inside filter modal, then close cleanly
          await cdp.eval(`window.__nvl.move(580, 380);`);
        }
      },
      {
        atMs: 10200,
        run: async () => {
          await cdp.eval(`window.__nvl.closeModals();`);
        }
      }
    );
  } else if (recipe.mode === "crud") {
    s3Actions.push(
      {
        atMs: 600,
        run: async () => {
          // Open Edit pencil on first row (last cell safe icon button) OR the unified "+" Add button
          let opened = await moveHighlightClick(cdp, 'main tbody tr:first-child td:last-child button', '', 'main', true);
          if (!opened) {
            opened = await moveHighlightClick(cdp, 'main button[title*="Yeni"], main button[title*="Ekle"]', '', 'main', true);
          }
          if (!opened) {
            await moveHighlightClick(cdp, 'main button, main [role="tab"]', 'Ayar|Genel|Özellik|Liste|Senaryo|Önizle', 'main', true);
          }
        }
      },
      {
        atMs: 4200,
        run: async () => {
          // Inside modal, click a 2nd tab if tabs exist!
          await moveHighlightClick(cdp, 'button, [role="tab"]', 'Özellik|Yönlendirme|Üyeler|Zaman|Gelişmiş|Güvenlik|SIP|Ayarlar|Ses', 'div[class*="fixed"]', true);
        }
      },
      {
        atMs: 7400,
        run: async () => {
          await moveHighlightClick(cdp, 'button, [role="tab"]', 'SIP|Cihaz|BLF|Yönetici|Rapor|Kayıt|Özet|Bildirim|Kanal|Senaryo', 'div[class*="fixed"]', true);
        }
      },
      {
        atMs: 10300,
        run: async () => {
          await cdp.eval(`window.__nvl.closeModals();`);
        }
      }
    );
  } else if (recipe.mode === "agent_tab") {
    s3Actions.push(
      {
        atMs: 700,
        run: async () => {
          if (recipe.subBtn) {
            await moveHighlightClick(cdp, "main button", recipe.subBtn, "main", true);
          } else {
            await moveHighlightClick(cdp, "main button", "Filtre|Ara|Yenile|Detay|Tümü|Gelen|Giden|Cevapsız", "main", true);
          }
        }
      },
      {
        atMs: 5200,
        run: async () => {
          await cdp.eval(`window.__nvl.move(620, 420); window.__nvl.scrollMain(220);`);
        }
      },
      {
        atMs: 9600,
        run: async () => {
          await cdp.eval(`window.__nvl.closeModals(); window.__nvl.scrollMain(0);`);
        }
      }
    );
  } else if (recipe.mode === "profile_tabs") {
    s3Actions.push(
      { atMs: 600, run: async () => { await moveHighlightClick(cdp, "button", "Profiller", ".aida-settings-modal-sidebar", true); } },
      { atMs: 4000, run: async () => { await moveHighlightClick(cdp, "button", "Klavye", ".aida-settings-modal-sidebar", true); } },
      { atMs: 7600, run: async () => { await moveHighlightClick(cdp, "button", "Üst Bar", ".aida-settings-modal-sidebar", true); } }
    );
  } else if (recipe.mode === "profile_apps") {
    s3Actions.push(
      { atMs: 800, run: async () => { await cdp.eval(`window.__nvl.move(540, 360);`); } },
      { atMs: 4200, run: async () => { await cdp.eval(`window.__nvl.move(820, 460);`); } },
      { atMs: 7800, run: async () => { await moveHighlightClick(cdp, "button", "Donanım", ".aida-settings-modal-sidebar", true); } }
    );
  } else if (recipe.mode === "settings") {
    s3Actions.push(
      {
        atMs: 700,
        run: async () => {
          await cdp.eval(`window.__nvl.move(640, 340); window.__nvl.scrollMain(260);`);
        }
      },
      {
        atMs: 4500,
        run: async () => {
          // Click an inner tab or info icon inside settings cleanly
          const clicked = await moveHighlightClick(cdp, "main button", "Detay|Gelişmiş|Test|Liste|Ekle|Önizle", "main", true);
          if (!clicked) await cdp.eval(`window.__nvl.move(820, 420);`);
        }
      },
      {
        atMs: 9400,
        run: async () => {
          await cdp.eval(`window.__nvl.closeModals(); window.__nvl.scrollMain(0);`);
        }
      }
    );
  } else if (recipe.mode === "docs_kurulum") {
    s3Actions.push(
      { atMs: 700, run: async () => { await cdp.eval(`window.__nvl.scrollMain(480); window.__nvl.move(640, 380);`); } },
      { atMs: 4600, run: async () => { await cdp.eval(`window.__nvl.scrollMain(1050); window.__nvl.move(560, 420);`); } },
      { atMs: 8600, run: async () => { await cdp.eval(`window.__nvl.scrollMain(1500); window.__nvl.move(620, 400);`); } }
    );
  } else {
    // Generic live tour (tabs, scroll, info)
    s3Actions.push(
      {
        atMs: 700,
        run: async () => {
          const tab = await moveHighlightClick(cdp, 'main button, main [role="tab"]', 'Grafik|Log|SIP|Ağ|Özet|Detay|Aktif|Geçmiş|Canlı', 'main', true);
          if (!tab) await cdp.eval(`window.__nvl.scrollMain(300); window.__nvl.move(640, 420);`);
        }
      },
      {
        atMs: 5200,
        run: async () => {
          await cdp.eval(`window.__nvl.scrollMain(320); window.__nvl.move(760, 450);`);
        }
      },
      {
        atMs: 9400,
        run: async () => {
          await cdp.eval(`window.__nvl.closeModals(); window.__nvl.scrollMain(0);`);
        }
      }
    );
  }
  await captureClip(cdp, path.join(liveDir, "s3_live.mp4"), 11400, s3Actions);

  // =========================================================================
  // SCENE 4 LIVE (6.2s): Highlight export/action toolbar & return to clean view
  // =========================================================================
  await captureClip(cdp, path.join(liveDir, "s4_live.mp4"), 6200, [
    {
      atMs: 400,
      run: async () => {
        await cdp.eval(`window.__nvl.closeModals();`);
        const actBtn = await cdp.eval(`window.__nvl.findVisible('main button', 'Excel|İndir|Dışa|Yenile|Grafik|Filtre|Ayar', 'main')`);
        if (actBtn) {
          await cdp.eval(`window.__nvl.move(${actBtn.x}, ${actBtn.y}); window.__nvl.highlightRect(${JSON.stringify(actBtn)});`);
        } else {
          await cdp.eval(`window.__nvl.move(960, 140);`);
        }
      }
    },
    {
      atMs: 3400,
      run: async () => {
        await cdp.eval(`window.__nvl.clearHighlight(); window.__nvl.move(640, 380);`);
      }
    }
  ]);
}

async function runWorker(workerIdx, queue, opts, stats) {
  const port = 9320 + workerIdx;
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), `nornia_live_w${workerIdx}_`));
  const chrome = spawn(CHROME, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    `--window-size=${VIEW_W},${VIEW_H}`,
    "--hide-scrollbars",
    "--disable-gpu",
    "--no-sandbox",
    "--ignore-certificate-errors",
    "--autoplay-policy=no-user-gesture-required",
    "about:blank",
  ], { stdio: "ignore" });

  let cdp;
  try {
    const wsUrl = await waitForCdp(port);
    cdp = new CDPClient(wsUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1, mobile: false
    });

    await ensureLiveLogin(cdp, PBX_URL, PBX_USER, PBX_PASS);
    console.log(`[W${workerIdx}] Canlı oturum hazır (port ${port})`);

    while (queue.length > 0) {
      const ch = queue.shift();
      if (!ch) break;
      const slug = ch.id;
      const markerFile = path.join(DONE_MARKER_DIR, `${slug}.done`);

      if (!opts.force && PRESERVE_LIVE_SLUGS.has(slug)) {
        stats.done++;
        console.log(`[W${workerIdx}] [${stats.done}/${stats.total}] ${slug} -> PRESERVED_PILOT`);
        continue;
      }
      if (!opts.force && fs.existsSync(markerFile)) {
        stats.done++;
        continue;
      }

      const liveDir = fs.mkdtempSync(path.join(os.tmpdir(), `nvl_ch_${slug}_`));
      try {
        const t0 = Date.now();
        await recordChapterLive(cdp, ch, liveDir);

        // Compose both TR and EN videos from the recorded live clips
        execFileSync(PY_BIN, [
          COMPOSE_PY,
          "--slug", slug,
          "--live-dir", liveDir,
          "--chapters-json", CHAPTERS_JSON,
          "--scripts-json", SCRIPTS_JSON,
          "--lang", opts.lang,
        ], { stdio: "pipe" });

        fs.writeFileSync(markerFile, new Date().toISOString(), "utf8");
        stats.done++;
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`[W${workerIdx}] [${stats.done}/${stats.total}] ${slug} -> LIVE TR+EN OK (${sec}s)`);
      } catch (err) {
        stats.failed.push({ slug, err: String(err.message || err) });
        console.error(`[W${workerIdx}] [ERR] ${slug}:`, err.message || err);
      } finally {
        fs.rmSync(liveDir, { recursive: true, force: true });
      }
    }
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill("SIGKILL"); } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

function parseArgs(argv) {
  const opts = { slugs: null, workers: 4, lang: "tr,en", force: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--slug" && argv[i + 1]) {
      opts.slugs = new Set(argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (a === "--workers" && argv[i + 1]) {
      opts.workers = Math.max(1, Math.min(6, Number(argv[++i]) || 4));
    } else if (a === "--lang" && argv[i + 1]) {
      opts.lang = argv[++i];
    } else if (a === "--force") {
      opts.force = true;
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv);
  fs.mkdirSync(DONE_MARKER_DIR, { recursive: true });

  const chapters = JSON.parse(fs.readFileSync(CHAPTERS_JSON, "utf8"));
  const queue = opts.slugs ? chapters.filter((c) => opts.slugs.has(c.id)) : [...chapters];
  const stats = { done: 0, total: queue.length, failed: [] };

  const workerCount = Math.min(opts.workers, queue.length);
  console.log(`[START] ${queue.length} bölüm canlı tarayıcı kaydı başlıyor (${workerCount} paralel Chrome)...`);

  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: workerCount }, (_, idx) => runWorker(idx + 1, queue, opts, stats))
  );

  // Rebuild videosManifest.js with updated durations & sizes
  execFileSync(PY_BIN, [
    RENDER_PY,
    "--chapters-json", CHAPTERS_JSON,
    "--scripts-json", SCRIPTS_JSON,
    "--manifest-only",
  ], { stdio: "inherit" });

  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  console.log(`[FINISH] ${stats.done}/${stats.total} tamamlandı, ${stats.failed.length} hata (${mins} dk)`);
  if (stats.failed.length > 0) {
    console.error("FAILED:", JSON.stringify(stats.failed, null, 2));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
