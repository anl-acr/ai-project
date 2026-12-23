#!/usr/bin/env node
/**
 * Nornia Kurumsal Tanıtım Filmi — 30fps Deterministik Hareketli Grafik Renderer (16:9 & 9:16)
 * Headless Chrome CDP + ffmpeg pipe -> Sıfır kare kaybı, 0ms ses/görüntü senkronu.
 */
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const SCRATCH = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/nornia_promo";
const TIMINGS_PATH = path.join(SCRATCH, "beats/promo_timings.json");
const MASTER_AUDIO = path.join(SCRATCH, "promo_master_audio.mp3");
const FFMPEG = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const modeArg = process.argv.find(a => a.startsWith("--mode=")) || "--mode=16x9";
const MODE = modeArg.split("=")[1]; // "16x9" or "9x16"
const FPS = Number((process.argv.find(a => a.startsWith("--fps=")) || "--fps=30").split("=")[1]);
const W = MODE === "9x16" ? 1080 : 1920;
const H = MODE === "9x16" ? 1920 : 1080;

const OUT_DIR = path.join(REPO_ROOT, "docs/videos");
fs.mkdirSync(OUT_DIR, { recursive: true });
const OUT_MP4 = path.join(OUT_DIR, MODE === "9x16" ? "nornia-tanitim-filmi-9x16.mp4" : "nornia-tanitim-filmi-16x9.mp4");

function toDataUri(fp) {
  const ext = path.extname(fp).toLowerCase();
  const mime = ext === ".svg" ? "image/svg+xml" : ext === ".png" ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${fs.readFileSync(fp).toString("base64")}`;
}

async function launchChrome(port) {
  const userDataDir = `/tmp/nornia-promo-chrome-${Date.now()}-${MODE}`;
  const proc = spawn(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--window-size=${W},${H}`,
    `--remote-debugging-port=${port}`,
    "--remote-allow-origins=*",
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ], { stdio: "ignore" });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find(x => x.type === "page");
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  if (!wsUrl) throw new Error("Chrome CDP başlatılamadı");
  return { proc, wsUrl, userDataDir };
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener("open", res);
      this.ws.addEventListener("error", rej);
    });
    this.ws.addEventListener("message", ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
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
  close() { this.ws.close(); }
}

async function main() {
  const timings = JSON.parse(fs.readFileSync(TIMINGS_PATH, "utf-8"));
  const totalDur = Number(timings.total_dur);
  const totalFrames = Math.ceil(totalDur * FPS);
  console.log(`[Nornia Promo] Mode=${MODE} (${W}x${H}) @ ${FPS}fps | Dur=${totalDur}s | Frames=${totalFrames}`);

  const port = MODE === "9x16" ? 9342 : 9341;
  const { proc, wsUrl, userDataDir } = await launchChrome(port);
  const cdp = new CDP(wsUrl);
  await cdp.ready;

  try {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: W, height: H, deviceScaleFactor: 1, mobile: false,
    });
    const stageUrl = `file://${path.join(__dirname, "promo_stage.html")}?mode=${MODE}`;
    await cdp.send("Page.navigate", { url: stageUrl });
    await new Promise(r => setTimeout(r, 800));

    const cfg = {
      timings,
      logoIcon: toDataUri(path.join(REPO_ROOT, "docs/brand/nornia-logo-icon.svg")),
      imgWeb: toDataUri(path.join(REPO_ROOT, "portals/web-portal/public/screenshots/active-call-panel.jpg")),
      imgDesk: toDataUri(path.join(REPO_ROOT, "portals/web-portal/public/screenshots/runa-desktop-real.jpg")),
      imgMob: toDataUri(path.join(REPO_ROOT, "portals/web-portal/public/screenshots/runa-mobile-real.jpg")),
    };

    await cdp.send("Runtime.evaluate", {
      expression: `window.setupPromo(${JSON.stringify(cfg)}); window.renderAt(0);`,
      awaitPromise: false,
    });
    await new Promise(r => setTimeout(r, 250));

    // Pipe JPEG frames directly to ffmpeg + mux mastered ElevenLabs soundtrack
    const ff = spawn(FFMPEG, [
      "-y",
      "-f", "image2pipe",
      "-vcodec", "mjpeg",
      "-framerate", String(FPS),
      "-i", "pipe:0",
      "-i", MASTER_AUDIO,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "19",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "192k",
      "-movflags", "+faststart",
      "-shortest",
      OUT_MP4,
    ], { stdio: ["pipe", "ignore", "pipe"] });

    let ffErr = "";
    ff.stderr.on("data", d => { ffErr += d.toString(); });

    const tStart = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const tSec = f / FPS;
      await cdp.send("Runtime.evaluate", {
        expression: `window.renderAt(${tSec.toFixed(4)});`,
      });
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 92,
      });
      const buf = Buffer.from(data, "base64");
      if (!ff.stdin.write(buf)) {
        await new Promise(r => ff.stdin.once("drain", r));
      }
      if (f % 150 === 0 || f === totalFrames - 1) {
        const pct = ((f + 1) / totalFrames * 100).toFixed(0);
        const sec = ((Date.now() - tStart) / 1000).toFixed(1);
        console.log(`  [${MODE}] ${f + 1}/${totalFrames} (${pct}%) — ${sec}s`);
      }
    }
    ff.stdin.end();
    const exitCode = await new Promise(r => ff.on("close", r));
    if (exitCode !== 0) {
      throw new Error(`ffmpeg failed (${exitCode}): ${ffErr.slice(-500)}`);
    }
    const szMb = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
    console.log(`[DONE] ${OUT_MP4} (${szMb} MB)`);
  } finally {
    cdp.close();
    proc.kill("SIGKILL");
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch(err => { console.error(err); process.exit(1); });
