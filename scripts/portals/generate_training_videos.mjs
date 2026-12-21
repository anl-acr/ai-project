#!/usr/bin/env node
/**
 * Nornia Çift Dilli (TR & EN) Otomatik Eğitim Videosu Üreticisi
 * =============================================================
 * Kullanım:
 *   node scripts/portals/generate_training_videos.mjs --slug rapor-ses-kaydi-erisim --lang tr,en
 *   node scripts/portals/generate_training_videos.mjs --slug rapor-ses-kaydi-erisim --lang en
 *   node scripts/portals/generate_training_videos.mjs --all --lang tr,en
 *
 * Özellikler:
 *   - training_video_config.json içindeki onaylı ses & telaffuz kurallarını uygular
 *     (Türkçe'de KVKK -> "Ka Ve Kaa Kaa", ekranda her zaman "KVKK" görünür)
 *   - Canlı https://app.nornia.com.tr oturumu ile gerçek akışı 1440x900 24fps kaydeder
 *   - Her karede tüm telefon numaralarını 0506***0102 / 0850***7390 formatında maskeler
 *   - docs/videos/{tr,en}/<slug>.mp4 dosyalarını üretir
 *   - portals/docs-portal/data/videosManifest.js dosyasını gerçek süre & MB ile günceller
 */

import fs from "fs";
import os from "os";
import path from "path";
import { spawn, execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { getSharedProfileDir, ensureLiveLogin } from "./_shared_live_login.mjs";
import { VIDEO_SCENARIOS } from "./training_video_scenarios.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CONFIG_PATH = path.join(__dirname, "training_video_config.json");
const MANIFEST_JS_PATH = path.join(REPO_ROOT, "portals/docs-portal/data/videosManifest.js");

const CONFIG = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const PBX_URL = process.env.NORNIA_PBX_URL || "https://app.nornia.com.tr";
const PBX_USER = process.env.NORNIA_PBX_USER || "anl.acr@gmail.com";
const PBX_PASS = process.env.NORNIA_PBX_PASS || "test";
const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PY_BIN = fs.existsSync(path.join(REPO_ROOT, "backend/venv/bin/python3"))
  ? path.join(REPO_ROOT, "backend/venv/bin/python3")
  : "python3";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolveFfmpeg() {
  const candidates = [
    process.env.FFMPEG_BIN,
    "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1",
    "/opt/homebrew/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/usr/bin/ffmpeg"
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    return execFileSync("which", ["ffmpeg"], { encoding: "utf8" }).trim();
  } catch {
    throw new Error("ffmpeg bulunamadı! FFMPEG_BIN tanımlayın veya brew install ffmpeg çalıştırın.");
  }
}

const FFMPEG = resolveFfmpeg();

function parseArgs(argv) {
  const opts = { slugs: [], langs: ["tr", "en"], all: false, port: 9296 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--slug" && argv[i + 1]) {
      opts.slugs.push(...argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (a === "--lang" && argv[i + 1]) {
      opts.langs = argv[++i].split(",").map((s) => s.trim().toLowerCase()).filter((l) => l === "tr" || l === "en");
    } else if (a === "--all") {
      opts.all = true;
    } else if (a === "--port" && argv[i + 1]) {
      opts.port = Number(argv[++i]) || 9296;
    }
  }
  if (opts.all) {
    opts.slugs = Object.keys(VIDEO_SCENARIOS);
  }
  if (opts.slugs.length === 0) {
    console.error("Kullanım: node scripts/portals/generate_training_videos.mjs --slug <slug> [--lang tr,en] | --all");
    console.error("Mevcut senaryolar:", Object.keys(VIDEO_SCENARIOS).join(", "));
    process.exit(1);
  }
  return opts;
}

function applyPronunciationMap(text, mapObj = {}) {
  let out = String(text || "");
  for (const [term, spoken] of Object.entries(mapObj || {})) {
    const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
    out = out.replace(re, spoken);
  }
  return out;
}

function probeDurationSec(filePath) {
  try {
    execFileSync(FFMPEG, ["-i", filePath], { stdio: "pipe" });
  } catch (err) {
    const stderr = String(err.stderr || "");
    const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (m) {
      return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    }
  }
  return 0;
}

function formatDurationLabel(sec, lang) {
  const total = Math.max(1, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (lang === "en") {
    return m > 0 ? `${m} min ${s} sec` : `${s} sec`;
  }
  return m > 0 ? `${m} dk ${s} sn` : `${s} sn`;
}

function synthesizeScenesAudio(scenes, lang, workDir) {
  const cfgLang = CONFIG.languages?.[lang] || {
    voice: CONFIG.voice,
    rate: CONFIG.rate,
    tts_pronunciation_map: CONFIG.tts_pronunciation_map
  };
  const audioDir = path.join(workDir, "audio");
  fs.mkdirSync(audioDir, { recursive: true });

  const jobs = scenes.map((s) => {
    const loc = s[lang];
    const spokenText = applyPronunciationMap(loc.text, cfgLang.tts_pronunciation_map);
    return {
      id: s.id,
      spoken: spokenText,
      out: path.join(audioDir, `${s.id}.mp3`)
    };
  });

  const pyScript = `
import asyncio, json, sys, edge_tts

voice = sys.argv[1]
rate = sys.argv[2]
jobs = json.loads(sys.argv[3])

async def main():
    for j in jobs:
        comm = edge_tts.Communicate(j["spoken"], voice=voice, rate=rate)
        await comm.save(j["out"])

asyncio.run(main())
`;

  console.log(`  [TTS:${lang.toUpperCase()}] ${cfgLang.voice} (${cfgLang.rate}) ile ${jobs.length} sahne seslendiriliyor...`);
  execFileSync(PY_BIN, ["-c", pyScript, cfgLang.voice, cfgLang.rate, JSON.stringify(jobs)], {
    stdio: "inherit"
  });

  return jobs.map((j) => ({
    ...j,
    duration: probeDurationSec(j.out)
  }));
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
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const p = (await r.json()).find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (p) return p.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome CDP timeout");
}

const OVERLAY_SETUP_JS = `(() => {
  document.documentElement.classList.remove("dark");
  const maskStr = (raw) => String(raw).replace(/(?<![0-9a-fA-F\\-])(?:\\+?90[\\s\\-\\.()]*)?0?\\(?((?:5\\d{2}|850|2\\d{2}|3\\d{2}|4\\d{2}))\\)?[\\s\\-\\.]*(\\d{3})[\\s\\-\\.]*(\\d{2})[\\s\\-\\.]*(\\d{2})(?![0-9a-fA-F\\-])/g, (_, p1, _p2, p3, p4) => "0" + p1 + "***" + p3 + p4);
  window.__norniaMaskAll = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement;
      if (!p || p.tagName === "SCRIPT" || p.tagName === "STYLE" || p.closest("#nornia-video-studio")) continue;
      const v = n.nodeValue;
      if (v && /\\d{7,}/.test(v.replace(/[\\s\\-\\.()+]/g, ""))) {
        const m = maskStr(v);
        if (m !== v) n.nodeValue = m;
      }
    }
    document.querySelectorAll('input[type="password"]').forEach((e) => { e.value = ""; });
  };
  window.__norniaMaskAll();

  if (!window.__norniaMaskObs) {
    window.__norniaMaskObs = new MutationObserver(() => { try { window.__norniaMaskAll(); } catch {} });
    window.__norniaMaskObs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  let root = document.getElementById("nornia-video-studio");
  if (!root) {
    const st = document.createElement("style");
    st.id = "nornia-video-studio-css";
    st.textContent = \`
      #nornia-video-studio { position: fixed; inset: 0; pointer-events: none; z-index: 999999; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; }
      #nv-cursor { position: fixed; left: 720px; top: 450px; width: 28px; height: 28px; transform: translate(-4px, -4px); transition: left 0.65s cubic-bezier(0.22,1,0.36,1), top 0.65s cubic-bezier(0.22,1,0.36,1), opacity 0.25s ease; z-index: 1000005; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.35)); }
      #nv-ripple { position: fixed; width: 46px; height: 46px; border-radius: 9999px; border: 3px solid #10b981; background: rgba(16,185,129,0.22); transform: translate(-50%, -50%) scale(0.2); opacity: 0; transition: transform 0.42s cubic-bezier(0.16,1,0.3,1), opacity 0.42s ease; z-index: 1000004; }
      #nv-step { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); background: rgba(15,23,42,0.92); color: #f8fafc; padding: 7px 16px; border-radius: 9999px; font-size: 12.5px; font-weight: 700; letter-spacing: 0.01em; border: 1px solid rgba(16,185,129,0.45); box-shadow: 0 10px 28px rgba(0,0,0,0.22); display: flex; align-items: center; gap: 8px; opacity: 0; transition: opacity 0.35s ease; }
      #nv-step-dot { width: 8px; height: 8px; border-radius: 9999px; background: #10b981; box-shadow: 0 0 10px #10b981; }
      #nv-sub { position: fixed; bottom: 26px; left: 50%; transform: translateX(-50%); max-width: 980px; background: rgba(15,23,42,0.90); backdrop-filter: blur(12px); color: #ffffff; padding: 12px 24px; border-radius: 16px; font-size: 16.5px; font-weight: 600; line-height: 1.45; text-align: center; border: 1px solid rgba(255,255,255,0.14); border-left: 4px solid #10b981; box-shadow: 0 16px 40px rgba(0,0,0,0.32); opacity: 0; transition: opacity 0.3s ease; }
      #nv-card { position: fixed; inset: 0; background: linear-gradient(135deg, rgba(6,78,59,0.96) 0%, rgba(15,23,42,0.97) 55%, rgba(6,95,70,0.95) 100%); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: #fff; opacity: 0; transition: opacity 0.55s ease; z-index: 1000010; }
      #nv-card.show { opacity: 1; }
      #nv-card .pill { display: inline-flex; align-items: center; gap: 8px; background: rgba(16,185,129,0.18); border: 1px solid rgba(52,211,153,0.45); color: #6ee7b7; padding: 7px 18px; border-radius: 9999px; font-size: 13px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 22px; }
      #nv-card h1 { font-size: 46px; font-weight: 900; letter-spacing: -0.02em; max-width: 920px; line-height: 1.15; margin: 0 0 16px 0; }
      #nv-card p { font-size: 20px; color: #cbd5e1; max-width: 720px; line-height: 1.5; margin: 0; }
      #nv-card .footer { margin-top: 34px; font-size: 14px; font-weight: 700; color: #34d399; letter-spacing: 0.04em; }
    \`;
    document.head.appendChild(st);
    root = document.createElement("div");
    root.id = "nornia-video-studio";
    root.setAttribute("lang", window.__nvLang || "tr");
    root.innerHTML = \`
      <div id="nv-card">
        <div class="pill" id="nv-card-pill"></div>
        <h1 id="nv-card-title"></h1>
        <p id="nv-card-desc"></p>
        <div class="footer" id="nv-card-footer"></div>
      </div>
      <div id="nv-step"><span id="nv-step-dot"></span><span id="nv-step-txt"></span></div>
      <div id="nv-sub"></div>
      <div id="nv-ripple"></div>
      <svg id="nv-cursor" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4.5 3.5L23.5 13.2L15.2 15.8L12.1 24L4.5 3.5Z" fill="#10b981" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
      </svg>
    \`;
    document.body.appendChild(root);
  }

  window.__nv = {
    card(show, pill, title, desc, footer) {
      const c = document.getElementById("nv-card");
      if (!c) return;
      if (pill !== undefined) document.getElementById("nv-card-pill").textContent = pill;
      if (title !== undefined) document.getElementById("nv-card-title").textContent = title;
      if (desc !== undefined) document.getElementById("nv-card-desc").textContent = desc;
      if (footer !== undefined) document.getElementById("nv-card-footer").textContent = footer;
      c.classList.toggle("show", Boolean(show));
    },
    step(txt) {
      const el = document.getElementById("nv-step");
      const sp = document.getElementById("nv-step-txt");
      if (!el || !sp) return;
      if (txt) { sp.textContent = txt; el.style.opacity = "1"; }
      else { el.style.opacity = "0"; }
    },
    sub(txt) {
      const el = document.getElementById("nv-sub");
      if (!el) return;
      if (txt) { el.textContent = txt; el.style.opacity = "1"; }
      else { el.style.opacity = "0"; }
    },
    cursorVisible(v) {
      const c = document.getElementById("nv-cursor");
      if (c) c.style.opacity = v ? "1" : "0";
    },
    moveTo(x, y) {
      const c = document.getElementById("nv-cursor");
      if (c) { c.style.left = x + "px"; c.style.top = y + "px"; }
    },
    ripple(x, y) {
      const r = document.getElementById("nv-ripple");
      if (!r) return;
      r.style.transition = "none";
      r.style.left = x + "px";
      r.style.top = y + "px";
      r.style.opacity = "0.95";
      r.style.transform = "translate(-50%, -50%) scale(0.2)";
      void r.offsetWidth;
      r.style.transition = "transform 0.45s cubic-bezier(0.16,1,0.3,1), opacity 0.45s ease";
      r.style.transform = "translate(-50%, -50%) scale(1.5)";
      r.style.opacity = "0";
    },
    rectOf(fnStr) {
      try {
        const el = eval(fnStr);
        if (!el) return null;
        const rc = el.getBoundingClientRect();
        return { x: Math.round(rc.left + rc.width / 2), y: Math.round(rc.top + rc.height / 2), ok: true };
      } catch { return null; }
    }
  };
})()`;

async function recordScenarioLang(scenario, lang, port) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `nornia-vid-${scenario.slug}-${lang}-`));
  const framesDir = path.join(workDir, "frames");
  fs.mkdirSync(framesDir, { recursive: true });

  const outDir = path.join(CONFIG.videos_output_root || path.join(REPO_ROOT, "docs/videos"), lang);
  fs.mkdirSync(outDir, { recursive: true });
  const outMp4 = path.join(outDir, `${scenario.slug}.mp4`);

  const cfgLang = CONFIG.languages?.[lang] || {
    voice: CONFIG.voice,
    rate: CONFIG.rate,
    series_pill: "Nornia Eğitim Serisi",
    outro_title: "İzlediğiniz İçin Teşekkürler",
    outro_desc: "dokuman.nornia.com.tr",
    footer: "dokuman.nornia.com.tr • Nornia"
  };

  console.log(`\n=== [${scenario.slug}] Dil: ${lang.toUpperCase()} ===`);
  const audioJobs = synthesizeScenesAudio(scenario.scenes, lang, workDir);
  const audioById = Object.fromEntries(audioJobs.map((j) => [j.id, j]));

  const { dir: profileDir, shared } = getSharedProfileDir(`nornia-video-${lang}`);
  const chrome = spawn(CHROME, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    `--window-size=${CONFIG.viewport.width},${CONFIG.viewport.height}`,
    "--hide-scrollbars",
    "--disable-gpu",
    "--autoplay-policy=no-user-gesture-required",
    "about:blank"
  ], { stdio: "ignore" });

  let cdp;
  const frameEntries = [];
  let frameIdx = 0;

  async function recordFor(ms, scheduledActions = []) {
    const start = Date.now();
    const pending = scheduledActions.map((a) => ({ ...a, done: false }));
    let lastTs = start;

    while (true) {
      const now = Date.now();
      const elapsed = now - start;
      for (const act of pending) {
        if (!act.done && elapsed >= act.atMs) {
          act.done = true;
          try { await act.run(); } catch (e) { console.warn("  [ACT WARN]", e.message); }
        }
      }
      await cdp.eval(`window.__norniaMaskAll && window.__norniaMaskAll()`);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 86 });
      const capTs = Date.now();
      const fname = `f_${String(++frameIdx).padStart(5, "0")}.jpg`;
      fs.writeFileSync(path.join(framesDir, fname), Buffer.from(data, "base64"));
      const dt = Math.max(0.035, (capTs - lastTs) / 1000);
      if (frameEntries.length > 0) {
        frameEntries[frameEntries.length - 1].dur = dt;
      }
      frameEntries.push({ file: fname, dur: 0.05 });
      lastTs = capTs;

      if (capTs - start >= ms) break;
      const wait = Math.max(5, 52 - (Date.now() - now));
      await sleep(wait);
    }
  }

  async function moveAndClick(findJs, clickDelayMs = 620) {
    const pt = await cdp.eval(`window.__nv.rectOf(${JSON.stringify(findJs)})`);
    if (pt?.ok) {
      await cdp.eval(`window.__nv.moveTo(${pt.x}, ${pt.y})`);
      await sleep(clickDelayMs);
      await cdp.eval(`window.__nv.ripple(${pt.x}, ${pt.y}); (${findJs})?.click();`);
      return pt;
    }
    return null;
  }

  try {
    const wsUrl = await waitForCdp(port);
    cdp = new CDPClient(wsUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: CONFIG.viewport.width,
      height: CONFIG.viewport.height,
      deviceScaleFactor: 1,
      mobile: false
    });

    await ensureLiveLogin(cdp, PBX_URL, PBX_USER, PBX_PASS);

    const padMs = CONFIG.scene_pause_ms ?? 350;
    const meta = scenario.meta[lang];

    for (let i = 0; i < scenario.scenes.length; i++) {
      const scene = scenario.scenes[i];
      const audio = audioById[scene.id];
      const durMs = Math.round(audio.duration * 1000);
      const navPath = scene.startUrl || scene.navigateUrl;
      if (navPath) {
        await cdp.send("Page.navigate", { url: `${PBX_URL}${navPath}` });
        await sleep(i === 0 ? 3000 : 2500);
        await cdp.eval(`window.__nvLang = ${JSON.stringify(lang)};`);
        await cdp.eval(OVERLAY_SETUP_JS);
      }
      console.log(`  [SCENE ${i + 1}/${scenario.scenes.length}] ${scene.id} (${audio.duration.toFixed(2)}s)`);
      await scene.run({
        cdp,
        recordFor,
        moveAndClick,
        sleep,
        durMs,
        padMs,
        loc: scene[lang],
        meta,
        cfgLang
      });
    }

    // Build FFmpeg concat frames file
    const framesTxt = path.join(workDir, "frames.txt");
    const fLines = [];
    for (const fe of frameEntries) {
      fLines.push(`file '${path.join(framesDir, fe.file)}'`);
      fLines.push(`duration ${fe.dur.toFixed(4)}`);
    }
    fLines.push(`file '${path.join(framesDir, frameEntries[frameEntries.length - 1].file)}'`);
    fs.writeFileSync(framesTxt, fLines.join("\n") + "\n");

    // Concatenate audio with scene pause silence
    const silenceMp3 = path.join(workDir, "audio", "silence_pad.mp3");
    execFileSync(FFMPEG, [
      "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", (padMs / 1000).toFixed(2),
      "-q:a", "4", silenceMp3
    ], { stdio: "ignore" });

    const audioTxt = path.join(workDir, "audio.txt");
    const aLines = [];
    audioJobs.forEach((j, idx) => {
      aLines.push(`file '${j.out}'`);
      if (idx < audioJobs.length - 1) aLines.push(`file '${silenceMp3}'`);
    });
    fs.writeFileSync(audioTxt, aLines.join("\n") + "\n");

    const fullAudio = path.join(workDir, "full_voiceover.m4a");
    execFileSync(FFMPEG, [
      "-y", "-f", "concat", "-safe", "0", "-i", audioTxt,
      "-c:a", "aac", "-b:a", CONFIG.audio_bitrate || "128k", "-ar", "44100", "-ac", "2",
      fullAudio
    ], { stdio: "ignore" });

    console.log(`  [MUX] ${frameEntries.length} kare + ses birleştiriliyor -> ${outMp4}`);
    execFileSync(FFMPEG, [
      "-y",
      "-f", "concat", "-safe", "0", "-i", framesTxt,
      "-i", fullAudio,
      "-vf", `scale=${CONFIG.viewport.width}:${CONFIG.viewport.height}:flags=lanczos,format=yuv420p`,
      "-c:v", CONFIG.video_codec || "libx264",
      "-preset", "medium",
      "-crf", String(CONFIG.crf ?? 20),
      "-r", String(CONFIG.fps ?? 24),
      "-c:a", "aac", "-b:a", CONFIG.audio_bitrate || "128k",
      "-movflags", "+faststart",
      "-shortest",
      outMp4
    ], { stdio: "ignore" });

    const finalDur = probeDurationSec(outMp4);
    const sizeMb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(1) + " MB";
    console.log(`  [OK] ${outMp4} (${formatDurationLabel(finalDur, lang)} • ${sizeMb})`);
    return {
      outMp4,
      duration: formatDurationLabel(finalDur, lang),
      sizeMb,
      voice: cfgLang.voice
    };
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch {}
    if (!shared) try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
  }
}

function rebuildVideosManifest() {
  const root = CONFIG.videos_output_root || path.join(REPO_ROOT, "docs/videos");
  const catalog = {};

  for (const [slug, sc] of Object.entries(VIDEO_SCENARIOS)) {
    const entry = {
      slug,
      poster: sc.poster || `/screenshots/${slug}.png`
    };
    let hasAny = false;
    for (const lang of ["tr", "en"]) {
      const mp4 = path.join(root, lang, `${slug}.mp4`);
      if (fs.existsSync(mp4)) {
        hasAny = true;
        const durSec = probeDurationSec(mp4);
        const sizeMb = (fs.statSync(mp4).size / (1024 * 1024)).toFixed(1) + " MB";
        const meta = sc.meta[lang];
        const cfgLang = CONFIG.languages?.[lang] || {};
        entry[lang] = {
          src: `/videos/${lang}/${slug}.mp4`,
          downloadName: meta.downloadName || `nornia-${slug}-${lang}.mp4`,
          title: meta.title,
          description: meta.description,
          duration: formatDurationLabel(durSec, lang),
          sizeMb,
          voice: cfgLang.voice || CONFIG.voice
        };
      }
    }
    if (hasAny) {
      catalog[slug] = entry;
      for (const alias of sc.aliases || []) {
        catalog[alias] = { aliasOf: slug };
      }
    }
  }

  const content = `/**
 * Nornia Dokümantasyon Portalı — Eğitim Videoları Kataloğu (TR & EN)
 * -------------------------------------------------------------------
 * MP4 dosyaları Git'e dahil edilmez; panel sunucusunda
 * \`/var/www/nornia-docs/videos/{tr,en}/<slug>.mp4\` dizininden statik olarak sunulur.
 * \`scripts/portals/generate_training_videos.mjs\` tarafından otomatik güncellenir.
 */

export const TRAINING_VIDEOS = ${JSON.stringify(catalog, null, 2)};

export function getChapterVideo(chapterId) {
  if (!chapterId) return null;
  const entry = TRAINING_VIDEOS[chapterId];
  if (!entry) return null;
  if (entry.aliasOf) {
    return TRAINING_VIDEOS[entry.aliasOf] || null;
  }
  return entry;
}

export function hasChapterVideo(chapterId) {
  return Boolean(getChapterVideo(chapterId));
}
`;
  fs.writeFileSync(MANIFEST_JS_PATH, content, "utf8");
  console.log(`\n[MANIFEST] Güncellendi -> ${MANIFEST_JS_PATH}`);
}

async function main() {
  const opts = parseArgs(process.argv);
  for (const slug of opts.slugs) {
    const scenario = VIDEO_SCENARIOS[slug];
    if (!scenario) {
      console.error(`Senaryo bulunamadı: ${slug}`);
      process.exit(1);
    }
    for (const lang of opts.langs) {
      await recordScenarioLang(scenario, lang, opts.port);
    }
  }
  rebuildVideosManifest();
}

main().catch((err) => {
  console.error("VIDEO_GENERATOR_FAILED:", err);
  process.exit(1);
});
