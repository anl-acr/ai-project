#!/usr/bin/env node
/**
 * Fast surgical re-recorder for ONLY the modified beats in Web Telefon (w05_idle, w12_acw, w14_tab7_security)
 * and RUNA Masaüstü (d08_acw_flip, d09_profiles) while preserving all untouched synced clips!
 */
import fs from "fs";
import os from "os";
import path from "path";
import { spawn, execFileSync } from "child_process";
import { getSharedProfileDir, ensureLiveLogin } from "./_shared_live_login.mjs";

const PBX_URL = "https://app.nornia.com.tr";
const PBX_USER = "anl.acr@gmail.com";
const PBX_PASS = "test";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FFMPEG = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1";
const V2_ROOT = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_v2";
const TIMING = JSON.parse(fs.readFileSync(path.join(V2_ROOT, "beats_timing_tr.json"), "utf-8"));
const VIEW_W = 1280, VIEW_H = 800, BEAT_PAD_MS = 250;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function beatDurMs(slug, bid) { return (TIMING[slug][bid].dur_ms) + BEAT_PAD_MS; }

class CDP {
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
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r?.result?.value;
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function waitCdp(port) {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); const p = (await r.json()).find(t => t.type === "page"); if (p) return p.webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error("CDP timeout");
}

const OVERLAY_JS = `(() => {
  try { document.documentElement.classList.remove("dark"); } catch {}
  const maskStr = (raw) => String(raw)
    .replace(/(?<![0-9a-fA-F\\-])(?:\\+?90[\\s\\-\\.()]*)?0?\\(?((?:5\\d{2}|850|2\\d{2}|3\\d{2}|4\\d{2}))\\)?[\\s\\-\\.]*(\\d{3})[\\s\\-\\.]*(\\d{2})[\\s\\-\\.]*(\\d{2})(?![0-9a-fA-F\\-])/g, (_, p1, _p2, p3, p4) => "0" + p1 + "***" + p3 + p4);
  window.__norniaMaskAll = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement;
      if (!p || p.tagName === "SCRIPT" || p.tagName === "STYLE" || p.closest("#nv-live-layer")) continue;
      const v = n.nodeValue;
      if (v && /\\d{7,}/.test(v.replace(/[\\s\\-\\.()+]/g, ""))) { const m = maskStr(v); if (m !== v) n.nodeValue = m; }
    }
  };
  window.__norniaMaskAll();
  if (!window.__norniaMaskObs) {
    window.__norniaMaskObs = new MutationObserver(() => { try { window.__norniaMaskAll(); } catch {} });
    window.__norniaMaskObs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (!document.getElementById("nv-live-layer")) {
    const st = document.createElement("style");
    st.textContent = \`#nv-live-layer{position:fixed;inset:0;pointer-events:none;z-index:999999;}#nv-cur{position:fixed;left:50%;top:50%;width:28px;height:28px;transform:translate(-4px,-4px);transition:left .52s cubic-bezier(.22,1,.36,1),top .52s cubic-bezier(.22,1,.36,1);filter:drop-shadow(0 4px 10px rgba(0,0,0,.4));}#nv-rip{position:fixed;width:46px;height:46px;border-radius:9999px;border:3px solid #10b981;background:rgba(16,185,129,.25);transform:translate(-50%,-50%) scale(.2);opacity:0;}#nv-ring{position:fixed;border-radius:14px;border:2.5px solid rgba(16,185,129,.92);box-shadow:0 0 0 5px rgba(16,185,129,.18);opacity:0;transition:all .35s cubic-bezier(.22,1,.36,1);}\`;
    document.head.appendChild(st);
    const layer = document.createElement("div");
    layer.id = "nv-live-layer";
    layer.innerHTML = '<div id="nv-ring"></div><div id="nv-rip"></div><svg id="nv-cur" viewBox="0 0 28 28" fill="none"><path d="M4.5 3.5L23.5 13.2L15.2 15.8L12.1 24L4.5 3.5Z" fill="#10b981" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>';
    document.body.appendChild(layer);
  }
  window.__nvl = {
    move(x,y){const c=document.getElementById("nv-cur");if(c){c.style.left=Math.round(x)+"px";c.style.top=Math.round(y)+"px";}},
    ripple(x,y){const r=document.getElementById("nv-rip");if(!r)return;r.style.transition="none";r.style.left=Math.round(x)+"px";r.style.top=Math.round(y)+"px";r.style.opacity=".95";r.style.transform="translate(-50%,-50%) scale(.2)";void r.offsetWidth;r.style.transition="transform .42s cubic-bezier(.16,1,.3,1),opacity .42s ease";r.style.transform="translate(-50%,-50%) scale(1.5)";r.style.opacity="0";},
    highlightRect(rect){const rg=document.getElementById("nv-ring");if(!rg)return;if(!rect){rg.style.opacity="0";return;}rg.style.left=Math.max(2,rect.left-3)+"px";rg.style.top=Math.max(2,rect.top-3)+"px";rg.style.width=Math.min(window.innerWidth-8,rect.width+6)+"px";rg.style.height=Math.min(window.innerHeight-8,rect.height+6)+"px";rg.style.opacity="1";},
    clearHighlight(){const rg=document.getElementById("nv-ring");if(rg)rg.style.opacity="0";},
    findBtn(q,scope="body",exact=false){const lq=String(q).toLocaleLowerCase("tr-TR");const root=document.querySelector(scope)||document.body;for(const el of root.querySelectorAll('button,[role="tab"],a')){if(el.closest("#nv-live-layer"))continue;const r=el.getBoundingClientRect();if(r.width<10||r.height<10||r.bottom<0||r.top>window.innerHeight)continue;const t=(el.innerText||"").replace(/\\s+/g," ").trim().toLocaleLowerCase("tr-TR");if(exact?t===lq:t.includes(lq))return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),left:r.left,top:r.top,width:r.width,height:r.height,el};}return null;},
    hoverAndClick(q,scope="body",exact=false){const h=window.__nvl.findBtn(q,scope,exact);if(!h)return false;window.__nvl.move(h.x,h.y);window.__nvl.highlightRect(h);window.__nvl.ripple(h.x,h.y);h.el.click();return true;},
    hoverOnly(q,scope="body",exact=false){const h=window.__nvl.findBtn(q,scope,exact);if(!h)return false;window.__nvl.move(h.x,h.y);window.__nvl.highlightRect(h);return true;}
  };
})()`;

const DESKTOP_BAR_JS = `(() => {
  if (document.getElementById('runa-mac-titlebar')) return;
  const bar = document.createElement('div');
  bar.id = 'runa-mac-titlebar';
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:26px;background:linear-gradient(180deg,#1e293b,#0f172a);border-bottom:1px solid rgba(148,163,184,0.22);display:flex;align-items:center;justify-content:space-between;padding:0 12px;z-index:999990;font-family:-apple-system,sans-serif;';
  bar.innerHTML = '<div style="display:flex;align-items:center;gap:7px;"><span style="width:11px;height:11px;border-radius:999px;background:#ff5f57;display:inline-block;"></span><span style="width:11px;height:11px;border-radius:999px;background:#febc2e;display:inline-block;"></span><span style="width:11px;height:11px;border-radius:999px;background:#28c840;display:inline-block;"></span></div><div style="font-size:10px;font-weight:700;color:#34d399;">● Sistem Tepsisi Aktif</div>';
  document.body.appendChild(bar);
  document.body.style.paddingTop = '26px';
})()`;

async function captureBeat(cdp, slug, bid, actions, desktopChrome = false) {
  const outMp4 = path.join(V2_ROOT, "clips", slug, `${bid}.mp4`);
  const durMs = beatDurMs(slug, bid);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nornia_patch_"));
  const entries = [];
  let idx = 0, start = Date.now(), lastTs = start;
  const pending = actions.map(a => ({ atMs: typeof a.atFrac === "number" ? Math.round(durMs * a.atFrac) : (a.atMs || 0), run: a.run, done: false }));
  try {
    await cdp.eval(OVERLAY_JS);
    if (desktopChrome) await cdp.eval(DESKTOP_BAR_JS);
    while (true) {
      const now = Date.now();
      for (const act of pending) {
        if (!act.done && now - start >= act.atMs) { act.done = true; try { await act.run(); } catch {} }
      }
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 86 });
      const fp = path.join(tmpDir, `f_${String(idx).padStart(4, "0")}.jpg`);
      fs.writeFileSync(fp, Buffer.from(data, "base64"));
      const tNow = Date.now();
      const dt = Math.max(0.05, (tNow - lastTs) / 1000);
      if (entries.length > 0) entries[entries.length - 1].dur = dt;
      entries.push({ file: fp, dur: 0.12 });
      lastTs = tNow; idx++;
      if (tNow - start >= durMs) break;
      await sleep(75);
    }
    const targetSec = durMs / 1000;
    const sumPrev = entries.slice(0, -1).reduce((a, b) => a + b.dur, 0);
    if (entries.length > 0) entries[entries.length - 1].dur = Math.max(0.05, targetSec - sumPrev);
    const flist = path.join(tmpDir, "frames.txt");
    const lines = [];
    for (const e of entries) { lines.push(`file '${e.file}'`, `duration ${e.dur.toFixed(4)}`); }
    lines.push(`file '${entries[entries.length - 1].file}'`);
    fs.writeFileSync(flist, lines.join("\n") + "\n");
    execFileSync(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", flist, "-vf", `scale=${VIEW_W}:${VIEW_H}:flags=lanczos,fps=24,format=yuv420p`, "-t", targetSec.toFixed(3), "-c:v", "libx264", "-preset", "fast", "-crf", "21", outMp4], { stdio: "ignore" });
    console.log(`  [PATCHED] ${slug}/${bid}.mp4 (${idx}f, exact ${targetSec.toFixed(2)}s)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function injectAcw(cdp, noteText) {
  await cdp.eval(`(() => {
    const maxId = setTimeout(() => {}, 0);
    for (let i = 1; i <= maxId; i++) { clearInterval(i); clearTimeout(i); }
    window.setInterval = () => 0;
    for (const el of document.querySelectorAll('main *, #__next *')) {
      const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      if (!fk) continue;
      let f = el[fk], d = 0;
      while (f && d < 60) {
        let h = f.memoizedState, hasWp = false, hasAcw = false; const hooks = [];
        while (h) {
          hooks.push(h);
          const s = h.memoizedState;
          if (s && typeof s === 'object' && 'callStatus' in s && 'registered' in s && 'isWebphoneScreenActive' in s) hasWp = true;
          if (s && typeof s === 'object' && 'active' in s && 'remaining' in s && 'queueName' in s && 'duration' in s) hasAcw = true;
          h = h.next;
        }
        if (hasWp && hasAcw) {
          const wpHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'callStatus' in x.memoizedState);
          const acwHook = hooks.find(x => x.memoizedState && typeof x.memoizedState === 'object' && 'active' in x.memoizedState && 'remaining' in x.memoizedState);
          const dispIdx = hooks.findIndex(x => Array.isArray(x.memoizedState) && x.memoizedState.includes('Satış Yapıldı'));
          const oWp = wpHook.queue.dispatch; wpHook.queue.dispatch = () => {};
          const oAcw = acwHook.queue.dispatch; acwHook.queue.dispatch = () => {};
          oWp(prev => ({ ...prev, registered:true, isWebphoneScreenActive:true, callStatus:'Idle', remoteNumber:'', remoteDisplayName:'', queueName:'', callDuration:0, lines:[] }));
          oAcw(prev => ({ ...prev, active:true, remaining:24, duration:30, queueName:'Satış Kuyruğu', callId:'demo-acw', callerNumber:'0532***1234', callerName:'Ahmet Yılmaz' }));
          if (dispIdx >= 0) {
            hooks[dispIdx + 2]?.queue?.dispatch?.('Bilgi Verildi');
            hooks[dispIdx + 3]?.queue?.dispatch?.(${JSON.stringify(noteText)});
          }
          return;
        }
        f = f.return; d++;
      }
    }
  })()`);
}

async function main() {
  const { dir } = getSharedProfileDir("nornia_v2_patch_wd");
  const proc = spawn(CHROME, ["--headless=new","--disable-gpu","--no-sandbox","--ignore-certificate-errors","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--remote-debugging-port=9396",`--user-data-dir=${dir}`,`--window-size=${VIEW_W},${VIEW_H}`,"about:blank"], { stdio: "ignore" });
  const cdp = new CDP(await waitCdp(9396));
  await cdp.connect();
  try {
    await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1.25, mobile: false });
    await ensureLiveLogin(cdp, PBX_URL, PBX_USER, PBX_PASS);

    // 1) Web w05_idle (collapsed outer sidebar + clean non-overlapping CSS matching our AgentWebphoneTab.js fix!)
    await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=cagri-merkezi` });
    await sleep(2500);
    await cdp.eval(OVERLAY_JS);
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside');
      const toggleBtn = aside && Array.from(aside.querySelectorAll('button')).find(b => {
        const t = (b.getAttribute('title') || '').toLowerCase();
        return t.includes('daralt') || t.includes('gizle') || b.querySelector('svg.lucide-panel-left-close');
      });
      if (toggleBtn) toggleBtn.click();
    })()`);
    await sleep(500);
    await cdp.eval(`window.__nvl.hoverAndClick('Web Telefon', 'main', true)`);
    await sleep(1000);
    // Apply our exact AgentWebphoneTab.js responsive non-overlap layout polish on the live DOM too!
    await cdp.eval(`(() => {
      const st = document.createElement('style');
      st.textContent = \`
        main .rounded-2xl.flex.items-center.justify-between > div:first-child { flex: 1 1 0%; min-width: 0; overflow: hidden; }
        main .rounded-2xl.flex.items-center.justify-between > div:first-child > div:last-child { flex: 1 1 0%; min-width: 0; overflow: hidden; }
        main .rounded-2xl.flex.items-center.justify-between button { flex-shrink: 0; padding-left: 10px !important; padding-right: 10px !important; }
      \`;
      document.head.appendChild(st);
    })()`);
    await sleep(250);
    await captureBeat(cdp, "uygulama-web-telefon-egitimi", "w05_idle", [
      { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.move(430, 360)`) },
      { atFrac: 0.62, run: async () => cdp.eval(`window.__nvl.move(740, 290)`) },
      { atFrac: 0.82, run: async () => cdp.eval(`window.__nvl.move(1050, 290)`) },
    ]);

    // 2) Web w12_acw (new ACW = Ey Ci Vi duration)
    await injectAcw(cdp, "Müşteriye teklif iletildi, yarın 10:00'da geri arama planlandı.");
    await sleep(400);
    await captureBeat(cdp, "uygulama-web-telefon-egitimi", "w12_acw", [
      { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.hoverOnly('Bilgi Verildi', 'main') || window.__nvl.move(760, 290)`) },
      { atFrac: 0.52, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Not Çıkar', 'main')`) },
      { atFrac: 0.72, run: async () => cdp.eval(`window.__nvl.hoverOnly('Geri Arama Planla', 'main')`) },
      { atFrac: 0.88, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kaydet', 'main')`) },
    ]);

    // 3) Web w14_tab7_security (new 2FA özelliğini duration)
    await cdp.send("Page.navigate", { url: `${PBX_URL}/?tab=santral-panosu` });
    await sleep(2200);
    await cdp.eval(OVERLAY_JS);
    await cdp.eval(`(() => { const h=document.querySelector('header'); const av=Array.from(h?.querySelectorAll('button')||[]).find(b=>(b.innerText||'').includes('Anıl')||(b.innerText||'').includes('Müsait')); if(av) av.click(); })()`);
    await sleep(600);
    await cdp.eval(`window.__nvl.hoverAndClick('Profil Ayarları', 'header')`);
    await sleep(950);
    await captureBeat(cdp, "uygulama-web-telefon-egitimi", "w14_tab7_security", [
      { atMs: 150, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Güvenlik', '.aida-settings-modal-sidebar')`) },
      { atFrac: 0.55, run: async () => cdp.eval(`(() => { window.__nvl.move(740, 360); window.__nvl.clearHighlight(); })()`) },
    ]);

    // 4) Desktop d08_acw_flip & d09_profiles inside REAL `/?desktop=1`
    await cdp.send("Page.navigate", { url: `${PBX_URL}/?desktop=1` });
    await sleep(2600);
    await cdp.eval(OVERLAY_JS);
    await cdp.eval(DESKTOP_BAR_JS);
    await cdp.eval(`window.__nvl.hoverAndClick('Web Telefon', 'main', true)`);
    await sleep(900);
    await injectAcw(cdp, "RUNA Masaüstü üzerinden destek bilgisi paylaşıldı.");
    await sleep(400);
    await captureBeat(cdp, "uygulama-runa-masaustu-egitimi", "d08_acw_flip", [
      { atFrac: 0.25, run: async () => cdp.eval(`window.__nvl.hoverOnly('AI Not Çıkar', 'main')`) },
      { atFrac: 0.65, run: async () => cdp.eval(`window.__nvl.hoverOnly('Kaydet', 'main')`) },
    ], true);

    await cdp.send("Page.navigate", { url: `${PBX_URL}/?desktop=1` });
    await sleep(2300);
    await cdp.eval(OVERLAY_JS);
    await cdp.eval(DESKTOP_BAR_JS);
    await cdp.eval(`(() => { const h=document.querySelector('header'); const av=Array.from(h?.querySelectorAll('button')||[]).find(b=>(b.innerText||'').includes('Anıl')||(b.innerText||'').includes('Müsait')); if(av) av.click(); })()`);
    await sleep(600);
    await cdp.eval(`window.__nvl.hoverAndClick('Profil Ayarları', 'header')`);
    await sleep(950);
    await captureBeat(cdp, "uygulama-runa-masaustu-egitimi", "d09_profiles", [
      { atFrac: 0.1, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Profiller & Yönlendirme', '.aida-settings-modal-sidebar')`) },
      { atFrac: 0.42, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Donanım', '.aida-settings-modal-sidebar')`) },
      { atFrac: 0.75, run: async () => cdp.eval(`window.__nvl.hoverAndClick('Güvenlik', '.aida-settings-modal-sidebar')`) },
    ], true);

    console.log("[SURGICAL PATCH DONE]");
  } finally {
    cdp.close();
    try { proc.kill("SIGKILL"); } catch {}
  }
}
main().catch(e => { console.error(e); process.exit(1); });
