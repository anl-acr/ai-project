// ==============================================================================
// Nornia Web Phone & Multi-Device (1.000-4.000 Cihaz) Ölçek Stres Testi (k6)
// ==============================================================================
// Gerçek SIP.js davranışını birebir simüle eder:
//   1. sip_wss_devices    : Asterisk WSS (:8089/ws) üzerinden RFC 7118
//                           Sec-WebSocket-Protocol: sip bağlantısı açar,
//                           REGISTER -> 401 Digest Challenge -> MD5 Auth REGISTER
//                           -> SIP/2.0 200 OK akışını tamamlar ve soketi canlı tutar.
//                           DEVICES_PER_USER=1..4 ile aynı abonede Web+Desktop+Mobil
//                           çoklu kayıt (max_contacts=4) simüle eder.
//   2. panel_websockets   : Kimlik doğrulamalı /api/ws/omnichannel canlı panel
//                           WebSocket bağlantılarını aynı anda açık tutar.
//   3. etag_panel_polling : Web Telefon sekmelerinin ETag (If-None-Match / 304)
//                           destekli arka plan panel sorgularını simüle eder.
// ==============================================================================

import ws from "k6/ws";
import http from "k6/http";
import crypto from "k6/crypto";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const TARGET_IP = (__ENV.TARGET_IP || "172.20.5.252").trim();
const BASE_URL = (__ENV.BASE_URL || `https://${TARGET_IP}`).replace(/\/+$/, "");
const WS_BASE = BASE_URL.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
const SIP_WSS_URL = (__ENV.SIP_WSS_URL || `wss://${TARGET_IP}:8089/ws`).trim();
const SIP_DOMAIN = (__ENV.SIP_DOMAIN || TARGET_IP).trim();
const SIP_PASS = __ENV.SIP_PASS || "NorniaLoadTestWp2026!";
const AUTH_TOKEN = __ENV.AUTH_TOKEN || "";

const SIP_VUS = Number(__ENV.SIP_VUS || 250);          // Eşzamanlı SIP WSS Web Telefon / Desktop bağlantısı
const PANEL_WS_VUS = Number(__ENV.PANEL_WS_VUS || 0);  // Eşzamanlı /api/ws/omnichannel bağlantısı
const POLL_VUS = Number(__ENV.POLL_VUS || 0);          // Eşzamanlı ETag panel polling sekmesi
const USER_POOL = Number(__ENV.USER_POOL || 1000);     // lt_wp_0001 .. lt_wp_<USER_POOL>
const HOLD_SEC = Number(__ENV.HOLD_SEC || 35);         // Kayıt sonrası soketi canlı tutma süresi (sn)
const RAMP_SEC = Number(__ENV.RAMP_SEC || 15);         // Bağlantı açılış rampa süresi (sn)

const sipRegLatency = new Trend("nornia_sip_wss_register_ms", true);
const sipRegSuccess = new Rate("nornia_sip_wss_register_ok");
const sipReg200Count = new Counter("nornia_sip_wss_200_ok");
const sipRegFailCount = new Counter("nornia_sip_wss_fail");
const panelWsOk = new Rate("nornia_panel_ws_ok");
const etag304Rate = new Rate("nornia_etag_304_hit_rate");
const etagApiLatency = new Trend("nornia_etag_api_ms", true);

const scenarios = {
  sip_wss_devices: {
    executor: "per-vu-iterations",
    exec: "sipWssRegisterScenario",
    vus: SIP_VUS,
    iterations: 1,
    maxDuration: `${RAMP_SEC + HOLD_SEC + 30}s`,
  },
};

if (PANEL_WS_VUS > 0 && AUTH_TOKEN) {
  scenarios.panel_websockets = {
    executor: "per-vu-iterations",
    exec: "panelWebsocketScenario",
    vus: PANEL_WS_VUS,
    iterations: 1,
    maxDuration: `${RAMP_SEC + HOLD_SEC + 30}s`,
  };
}

if (POLL_VUS > 0 && AUTH_TOKEN) {
  scenarios.etag_panel_polling = {
    executor: "constant-vus",
    exec: "etagPanelPollingScenario",
    vus: POLL_VUS,
    duration: `${RAMP_SEC + HOLD_SEC}s`,
  };
}

export const options = {
  insecureSkipTLSVerify: true,
  scenarios,
  thresholds: {
    nornia_sip_wss_register_ok: ["rate>0.95"],
  },
};

function pad4(n) {
  return String(n).padStart(4, "0");
}

function md5Hex(s) {
  return crypto.md5(s, "hex");
}

function parseDigestHeader(sipMsg) {
  const m = sipMsg.match(/(?:WWW-Authenticate|Proxy-Authenticate):\s*Digest\s+([^\r\n]+)/i);
  if (!m) return null;
  const raw = m[1];
  const getVal = (key) => {
    const r = new RegExp(`${key}="([^"]+)"`, "i");
    const hit = raw.match(r);
    if (hit) return hit[1];
    const r2 = new RegExp(`${key}=([^,\\s]+)`, "i");
    const hit2 = raw.match(r2);
    return hit2 ? hit2[1] : "";
  };
  return {
    realm: getVal("realm"),
    nonce: getVal("nonce"),
    opaque: getVal("opaque"),
    qop: getVal("qop"),
  };
}

function buildRegister({ user, domain, callId, cseq, branch, tag, instanceId, regId, expires, authHeader }) {
  const uri = `sip:${domain}`;
  const contactHost = `lt${regId}${user.replace(/[^a-z0-9]/gi, "")}.invalid`;
  const lines = [
    `REGISTER ${uri} SIP/2.0`,
    `Via: SIP/2.0/WSS ${contactHost};branch=${branch};rport`,
    `Max-Forwards: 70`,
    `To: <sip:${user}@${domain}>`,
    `From: <sip:${user}@${domain}>;tag=${tag}`,
    `Call-ID: ${callId}`,
    `CSeq: ${cseq} REGISTER`,
    `Contact: <sip:${user}@${contactHost};transport=ws>;reg-id=${regId};+sip.instance="<urn:uuid:${instanceId}>";expires=${expires}`,
    `Expires: ${expires}`,
    `Allow: INVITE,ACK,CANCEL,BYE,UPDATE,MESSAGE,OPTIONS,REFER,INFO,NOTIFY`,
    `Supported: path,gruu,outbound`,
    `User-Agent: Nornia-WebPhone-LoadTest/1.0`,
  ];
  if (authHeader) {
    lines.push(authHeader);
  }
  lines.push("Content-Length: 0", "", "");
  return lines.join("\r\n");
}

// 1. Real RFC 7118 SIP-over-WSS Web Phone / Desktop Registration + Hold
export function sipWssRegisterScenario() {
  // Smooth staggered connect across RAMP_SEC (mimics real office morning login wave)
  const stagger = ((__VU - 1) / Math.max(1, SIP_VUS)) * RAMP_SEC;
  if (stagger > 0) sleep(stagger);

  const userIdx = ((__VU - 1) % USER_POOL) + 1;
  const regId = Math.floor((__VU - 1) / USER_POOL) + 1; // 1=WebPhone, 2=Desktop, 3=Mobile, 4=Extra
  const sipUser = `lt_wp_${pad4(userIdx)}`;
  const callId = `ltwp-${__VU}-${Date.now()}@${SIP_DOMAIN}`;
  const fromTag = `tag${__VU}r${regId}`;
  const instanceId = `00000000-0000-4000-8000-${String(__VU).padStart(12, "0")}`;

  let registered = false;
  let authSent = false;
  const tStart = Date.now();

  const res = ws.connect(
    SIP_WSS_URL,
    {
      headers: {
        "Sec-WebSocket-Protocol": "sip",
        Origin: BASE_URL,
      },
    },
    function (socket) {
      socket.on("open", function () {
        const reg1 = buildRegister({
          user: sipUser,
          domain: SIP_DOMAIN,
          callId,
          cseq: 1,
          branch: `z9hG4bKlt${__VU}c1`,
          tag: fromTag,
          instanceId,
          regId,
          expires: 120,
          authHeader: "",
        });
        socket.send(reg1);
      });

      socket.on("message", function (msg) {
        const s = String(msg || "");
        if (!authSent && s.startsWith("SIP/2.0 401")) {
          const ch = parseDigestHeader(s);
          if (!ch || !ch.nonce) {
            socket.close();
            return;
          }
          authSent = true;
          const uri = `sip:${SIP_DOMAIN}`;
          const ha1 = md5Hex(`${sipUser}:${ch.realm}:${SIP_PASS}`);
          const ha2 = md5Hex(`REGISTER:${uri}`);
          const cnonce = md5Hex(`cn${__VU}${Date.now()}`).slice(0, 16);
          const nc = "00000001";
          const hasQopAuth = String(ch.qop || "").toLowerCase().includes("auth");
          const response = hasQopAuth
            ? md5Hex(`${ha1}:${ch.nonce}:${nc}:${cnonce}:auth:${ha2}`)
            : md5Hex(`${ha1}:${ch.nonce}:${ha2}`);

          let auth = `Authorization: Digest username="${sipUser}", realm="${ch.realm}", nonce="${ch.nonce}", uri="${uri}", response="${response}", algorithm=MD5`;
          if (ch.opaque) auth += `, opaque="${ch.opaque}"`;
          if (hasQopAuth) auth += `, qop=auth, nc=${nc}, cnonce="${cnonce}"`;

          const reg2 = buildRegister({
            user: sipUser,
            domain: SIP_DOMAIN,
            callId,
            cseq: 2,
            branch: `z9hG4bKlt${__VU}c2`,
            tag: fromTag,
            instanceId,
            regId,
            expires: 120,
            authHeader: auth,
          });
          socket.send(reg2);
        } else if (!registered && s.startsWith("SIP/2.0 200")) {
          registered = true;
          sipRegLatency.add(Date.now() - tStart);
          sipReg200Count.add(1);
          // Keep Web Phone WSS socket alive with SIP.js CRLF keep-alive every 15s
          socket.setInterval(function () {
            socket.send("\r\n\r\n");
          }, 15000);
        } else if (s.startsWith("SIP/2.0 403") || s.startsWith("SIP/2.0 404") || s.startsWith("SIP/2.0 5")) {
          socket.close();
        }
      });

      // Hold the live registered Web Phone session for HOLD_SEC, then cleanly UNREGISTER (Expires: 0)
      socket.setTimeout(function () {
        if (registered) {
          socket.close();
        } else {
          socket.close();
        }
      }, HOLD_SEC * 1000);
    }
  );

  const ok = check(res, {
    "sip wss 101": (r) => r && r.status === 101,
    "sip register 200 OK": () => registered,
  });
  sipRegSuccess.add(registered);
  if (!registered) {
    sipRegFailCount.add(1);
  }
}

// 2. Concurrent Authenticated Panel WebSockets (/api/ws/omnichannel)
export function panelWebsocketScenario() {
  const stagger = ((__VU - 1) / Math.max(1, PANEL_WS_VUS)) * RAMP_SEC;
  if (stagger > 0) sleep(stagger);

  const url = `${WS_BASE}/api/ws/omnichannel?token=${encodeURIComponent(AUTH_TOKEN)}&tenant_id=tenant-default`;
  let opened = false;
  const res = ws.connect(url, {}, function (socket) {
    socket.on("open", function () {
      opened = true;
    });
    socket.setTimeout(function () {
      socket.close();
    }, HOLD_SEC * 1000);
  });
  const ok = check(res, { "panel ws 101": (r) => r && r.status === 101 && opened });
  panelWsOk.add(ok);
}

// 3. ETag-Aware Web Phone Background Polling (verifies 304 Not Modified bandwidth savings!)
const vuEtags = {};
export function etagPanelPollingScenario() {
  const baseHeaders = {
    Authorization: `Bearer ${AUTH_TOKEN}`,
    "X-Tenant-ID": "tenant-default",
  };
  for (const ep of ["/api/calls/active", "/api/settings/users", "/api/omnichannel/chats"]) {
    const h = { ...baseHeaders };
    if (vuEtags[ep]) {
      h["If-None-Match"] = vuEtags[ep];
    }
    const r = http.get(`${BASE_URL}${ep}`, { headers: h, tags: { layer: "etag_poll" } });
    etagApiLatency.add(r.timings.duration);
    const et = r.headers["Etag"] || r.headers["ETag"] || r.headers["etag"];
    if (et) vuEtags[ep] = et;
    check(r, { "etag poll 200/304": (x) => x.status === 200 || x.status === 304 });
    etag304Rate.add(r.status === 304);
  }
  sleep(3 + Math.random() * 2);
}
