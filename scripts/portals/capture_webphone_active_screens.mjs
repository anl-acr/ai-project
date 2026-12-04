#!/usr/bin/env node
/**
 * Captures updated live WebPhone screens for Nornia Docs:
 * - 02-gelen-cagri-calarken.jpg (Centered Hero Ringing card)
 * - 03-aktif-gorusme.jpg (Full-height InCall card with labeled controls, VU bars & multi-line notes)
 * - 04-aktif-gorusme-transfer.jpg (InCall + Transfer popover)
 * - 05-aktif-gorusme-konferans.jpg (InCall + Conference popover)
 * - 06-cift-hat-danismali-bekletme.jpg (Multi-line Hold/Active swap)
 * - 07-cagri-sonrasi-acw-not.jpg (Full-height ACW Wrap-Up card without Recent Calls/Directory)
 */
import fs from "fs";
import path from "path";
import { spawn } from "child_process";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE_URL = process.env.CAPTURE_BASE_URL || "https://app.nornia.com.tr";
const OUT_DIR = "/Users/anilacar/ai-project/portals/docs-portal/public/screenshots/tabs/call-panel/active";
const CDP_PORT = 9347;
const EMAIL = "anl.acr@gmail.com";
const PASS = "test";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.mkdirSync(OUT_DIR, { recursive: true });

class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data.toString());
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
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
    const res = await this.send("Runtime.evaluate", {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  }
  close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function waitForChrome() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(300);
  }
  throw new Error("Chrome CDP timeout");
}

async function shot(cdp, filename) {
  await sleep(500);
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 86,
  });
  const outPath = path.join(OUT_DIR, filename);
  const buf = Buffer.from(data, "base64");
  fs.writeFileSync(outPath, buf);
  console.log(`  [SHOT] ${filename} (${Math.round(buf.length / 1024)} KB)`);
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
          const name = f.type && (f.type.name || f.type.displayName || '');
          let h = f.memoizedState;
          let hasWp = false;
          let hasAcw = false;
          while (h) {
            const s = h.memoizedState;
            if (s && typeof s === 'object' && 'callStatus' in s && 'registered' in s && 'isWebphoneScreenActive' in s) {
              hasWp = true;
            }
            if (s && typeof s === 'object' && 'active' in s && 'remaining' in s && 'queueName' in s && 'duration' in s) {
              hasAcw = true;
            }
            h = h.next;
          }
          if (hasWp && hasAcw) return { fiber: f, name };
          f = f.return;
          depth++;
        }
      }
      return null;
    }

    const found = findWebphoneFiber();
    if (!found) return 'ERR:AgentWebphoneTab fiber not found';

    const hooks = [];
    let h = found.fiber.memoizedState;
    while (h) {
      hooks.push(h);
      h = h.next;
    }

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
        // Block background webphoneManager ticks from resetting our injected screenshot state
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
      // Order right after dispositionCodes: defaultAcwSeconds (+1), selectedDisposition (+2), callNote (+3)
      const selHook = hooks[dispListIdx + 2];
      const noteHook = hooks[dispListIdx + 3];
      if (disposition !== null && selHook?.queue?.dispatch) {
        selHook.queue.dispatch(disposition);
      }
      if (noteText !== null && noteHook?.queue?.dispatch) {
        noteHook.queue.dispatch(noteText);
      }
    }

    return 'OK:' + found.name + ' hooks=' + hooks.length + ' wp=' + Boolean(wpHook) + ' acw=' + Boolean(acwHook) + ' audio=' + Boolean(audioHook) + ' dispIdx=' + dispListIdx;
  })()`);
}

async function clickByText(cdp, text) {
  return await cdp.eval(`(() => {
    const q = ${JSON.stringify(text)}.toLocaleLowerCase('tr-TR');
    const btns = Array.from(document.querySelectorAll('main button'));
    for (const b of btns) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const t = (b.innerText || '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
      if (t === q || t.includes(q)) {
        b.click();
        return 'OK:' + t;
      }
    }
    return 'MISS:' + q;
  })()`);
}

async function main() {
  const userDataDir = `/tmp/nornia_cdp_wp_active_${Date.now()}`;
  const proc = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--ignore-certificate-errors",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp;
  try {
    cdp = new CDP(await waitForChrome());
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1.5,
      mobile: false,
    });

    console.log(`Navigating to ${BASE_URL}/login ...`);
    await cdp.send("Page.navigate", { url: `${BASE_URL}/login` });
    await sleep(2500);
    await cdp.eval(`(() => {
      const s = (e, v) => {
        if (!e) return;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v);
        e.dispatchEvent(new Event('input', { bubbles: true }));
      };
      s(document.querySelector('input[type="text"], input[type="email"]'), ${JSON.stringify(EMAIL)});
      s(document.querySelector('input[type="password"]'), ${JSON.stringify(PASS)});
      document.querySelector('button[type="submit"]')?.click();
    })()`);
    await sleep(4500);

    // Open Temsilci Çağrı Paneli -> Web Telefon
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside, nav');
      const b = Array.from(aside?.querySelectorAll('button') || []).find(x => (x.innerText||'').includes('Temsilci Çağrı Paneli') || (x.innerText||'').includes('Çağrı Paneli'));
      if (b) b.click();
    })()`);
    await sleep(2200);
    console.log("Click Web Telefon tab:", await clickByText(cdp, "Web Telefon"));
    await sleep(1200);

    // Collapse the outer left navigation sidebar so the WebPhone workspace has spacious breathing room
    await cdp.eval(`(() => {
      const aside = document.querySelector('aside');
      if (!aside) return;
      const btns = Array.from(aside.querySelectorAll('button'));
      const toggleBtn = btns.find(b => {
        const t = (b.getAttribute('title') || '').toLowerCase();
        return t.includes('daralt') || t.includes('gizle') || t.includes('menü') || b.querySelector('svg.lucide-panel-left-close');
      }) || btns[0];
      if (toggleBtn) toggleBtn.click();
    })()`);
    await sleep(600);

    // Capture fresh Idle WebPhone screenshot (02-webphone.jpg) too
    console.log("\n[0] Capturing ../02-webphone.jpg (Idle Mode with Recent Calls & Quick Directory)...");
    {
      await sleep(400);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 86 });
      const idlePath = path.resolve(OUT_DIR, "../02-webphone.jpg");
      fs.writeFileSync(idlePath, Buffer.from(data, "base64"));
      console.log(`  [SHOT] 02-webphone.jpg (${Math.round(Buffer.from(data, "base64").length / 1024)} KB)`);
    }

    // Freeze background heartbeat/countdown timers so webphoneManager & ACW countdown stay rock-solid during screenshot capture
    await cdp.eval(`(() => {
      const maxId = setTimeout(() => {}, 0);
      for (let i = 1; i <= maxId; i++) {
        clearInterval(i);
        clearTimeout(i);
      }
      // Also prevent newly scheduled WebPhone heartbeat intervals from resetting injected state
      window.setInterval = () => 0;
    })()`);

    // 1. RINGING SCREEN (02-gelen-cagri-calarken.jpg)
    console.log("\n[1] Capturing 02-gelen-cagri-calarken.jpg (Centered Hero Ringing)...");
    console.log(
      "  inject:",
      await injectWebphoneState(cdp, {
        wpPatch: {
          registered: true,
          isWebphoneScreenActive: true,
          callStatus: "Ringing",
          remoteNumber: "05325551234",
          remoteDisplayName: "Ahmet Yılmaz",
          queueName: "Satış Kuyruğu",
          callDuration: 0,
          isMuted: false,
          isOnHold: false,
          activeLineId: "line-1",
          lines: [
            {
              id: "line-1",
              lineNumber: 1,
              callStatus: "Ringing",
              remoteNumber: "05325551234",
              remoteDisplayName: "Ahmet Yılmaz",
              queueName: "Satış Kuyruğu",
              callDuration: 0,
              isMuted: false,
              isOnHold: false,
            },
          ],
        },
        acwPatch: { active: false, remaining: 0 },
      })
    );
    await shot(cdp, "02-gelen-cagri-calarken.jpg");

    // 2. ACTIVE CALL SCREEN (03-aktif-gorusme.jpg)
    console.log("\n[2] Capturing 03-aktif-gorusme.jpg (Full-Height InCall + Labeled Controls + Multi-line Notes)...");
    console.log(
      "  inject:",
      await injectWebphoneState(cdp, {
        wpPatch: {
          registered: true,
          isWebphoneScreenActive: true,
          callStatus: "InCall",
          remoteNumber: "05325551234",
          remoteDisplayName: "Ahmet Yılmaz",
          queueName: "Satış Kuyruğu",
          callDuration: 134,
          isMuted: false,
          isOnHold: false,
          noiseSuppressionMode: "ai",
          activeLineId: "line-1",
          lines: [
            {
              id: "line-1",
              lineNumber: 1,
              callStatus: "InCall",
              remoteNumber: "05325551234",
              remoteDisplayName: "Ahmet Yılmaz",
              queueName: "Satış Kuyruğu",
              callDuration: 134,
              isMuted: false,
              isOnHold: false,
            },
          ],
        },
        acwPatch: { active: false, remaining: 0 },
        audioPatch: { micLevel: 44, speakerLevel: 68 },
        disposition: "Bilgi Verildi",
        noteText: "Müşteri kurumsal santral paketleri ve yıllık bakım sözleşmesi hakkında bilgi aldı. Teklif PDF'i e-posta adresine iletilecek.",
      })
    );
    await shot(cdp, "03-aktif-gorusme.jpg");

    // 3. TRANSFER POPOVER (04-aktif-gorusme-transfer.jpg)
    console.log("\n[3] Capturing 04-aktif-gorusme-transfer.jpg...");
    console.log("  click Transfer:", await clickByText(cdp, "Transfer"));
    await sleep(300);
    await cdp.eval(`(() => {
      document.querySelectorAll('main .absolute.w-72').forEach(el => {
        el.style.left = 'auto';
        el.style.right = '0px';
      });
    })()`);
    await shot(cdp, "04-aktif-gorusme-transfer.jpg");
    await clickByText(cdp, "Transfer"); // close
    await sleep(200);

    // 4. CONFERENCE POPOVER (05-aktif-gorusme-konferans.jpg)
    console.log("\n[4] Capturing 05-aktif-gorusme-konferans.jpg...");
    console.log("  click Konferans:", await clickByText(cdp, "Konferans"));
    await sleep(300);
    await cdp.eval(`(() => {
      document.querySelectorAll('main .absolute.w-72').forEach(el => {
        el.style.left = 'auto';
        el.style.right = '0px';
      });
    })()`);
    await shot(cdp, "05-aktif-gorusme-konferans.jpg");
    await clickByText(cdp, "Konferans"); // close
    await sleep(200);

    // 5. MULTI-LINE CALL (06-cift-hat-danismali-bekletme.jpg)
    console.log("\n[5] Capturing 06-cift-hat-danismali-bekletme.jpg...");
    console.log(
      "  inject:",
      await injectWebphoneState(cdp, {
        wpPatch: {
          registered: true,
          isWebphoneScreenActive: true,
          callStatus: "InCall",
          remoteNumber: "1001",
          remoteDisplayName: "Murat BATTAL",
          queueName: "",
          callDuration: 28,
          isMuted: false,
          isOnHold: false,
          activeLineId: "line-2",
          lines: [
            {
              id: "line-1",
              lineNumber: 1,
              callStatus: "InCall",
              remoteNumber: "05325551234",
              remoteDisplayName: "Ahmet Yılmaz",
              queueName: "Satış Kuyruğu",
              callDuration: 162,
              isMuted: false,
              isOnHold: true,
            },
            {
              id: "line-2",
              lineNumber: 2,
              callStatus: "InCall",
              remoteNumber: "1001",
              remoteDisplayName: "Murat BATTAL",
              queueName: "",
              callDuration: 28,
              isMuted: false,
              isOnHold: false,
            },
          ],
        },
        audioPatch: { micLevel: 38, speakerLevel: 54 },
      })
    );
    await shot(cdp, "06-cift-hat-danismali-bekletme.jpg");

    // 6. ACW WRAP-UP SCREEN (07-cagri-sonrasi-acw-not.jpg)
    console.log("\n[6] Capturing 07-cagri-sonrasi-acw-not.jpg (Full-Height ACW without Recent/Directory)...");
    console.log(
      "  inject:",
      await injectWebphoneState(cdp, {
        wpPatch: {
          registered: true,
          isWebphoneScreenActive: true,
          callStatus: "Idle",
          remoteNumber: "",
          remoteDisplayName: "",
          queueName: "",
          callDuration: 0,
          isMuted: false,
          isOnHold: false,
          activeLineId: null,
          lines: [],
        },
        acwPatch: {
          active: true,
          remaining: 18,
          callId: "demo-call-acw",
          remoteNumber: "05325551234",
          displayName: "Ahmet Yılmaz",
          queueName: "Satış Kuyruğu",
          duration: 134,
          isInternal: false,
        },
        disposition: "Satış Yapıldı",
        noteText: "Pro paket siparişi onaylandı. Kurulum ekibi yarın 10:00 için planlandı.",
      })
    );
    await shot(cdp, "07-cagri-sonrasi-acw-not.jpg");

    console.log("\n[OK] All 6 WebPhone active screenshots captured successfully!");
  } finally {
    if (cdp) cdp.close();
    try {
      proc.kill("SIGKILL");
    } catch {}
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
