// ==============================================================================
// Nornia Full-Stack Mixed BPO Stress Test (Grafana k6)
// ==============================================================================
// Eşzamanlı 4 gerçek dünya trafik katmanını AYNI ANDA çalıştırır:
//   1. web_frontend         : Next.js (aida-app) ana sayfa & UI yükü
//   2. agent_panel_api      : Kimlik doğrulamalı temsilci & süpervizör trafiği
//                             (Aktif Çağrılar, CDR, Dahililer, Wallboard, Agent Stats,
//                              Omnichannel Inbox, CX/VoC Overview, HA Ready)
//   3. whatsapp_omnichannel : WhatsApp/Omnichannel gelen mesaj -> PostgreSQL yazımı
//                             + canlı WebSocket yayını (loadtest-wa-* izole, 0 Meta/LLM)
//   4. live_websockets      : Canlı açık tutulan /ws/omnichannel temsilci soketleri
//
// Kullanım:
//   k6 run -e BASE_URL=https://172.20.5.252 -e AUTH_TOKEN="<BEARER>" \
//     -e WEB_VUS=20 -e AGENT_VUS=60 -e WA_RATE=10 -e WS_VUS=40 -e DURATION=60s \
//     scripts/loadtest/k6/nornia_full_bpo_stress.js
// ==============================================================================

import http from "k6/http";
import ws from "k6/ws";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "https://172.20.5.252").replace(/\/+$/, "");
const WS_BASE = BASE_URL.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
const AUTH_TOKEN = __ENV.AUTH_TOKEN || "";
const DURATION = __ENV.DURATION || "60s";

const WEB_VUS = Number(__ENV.WEB_VUS || 20);
const AGENT_VUS = Number(__ENV.AGENT_VUS || 60);
const WA_RATE = Number(__ENV.WA_RATE || 10); // WhatsApp msg/sec
const WS_VUS = Number(__ENV.WS_VUS || 40);

const webLatency = new Trend("nornia_web_ms", true);
const agentApiLatency = new Trend("nornia_agent_api_ms", true);
const wallboardLatency = new Trend("nornia_wallboard_ms", true);
const cdrLatency = new Trend("nornia_cdr_ms", true);
const waWriteLatency = new Trend("nornia_whatsapp_write_ms", true);
const wsEventsReceived = new Counter("nornia_ws_events_received");
const wsConnectErrors = new Rate("nornia_ws_error_rate");
const fullStackErrors = new Rate("nornia_fullstack_error_rate");

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: {
    web_frontend: {
      executor: "constant-vus",
      exec: "webFrontendScenario",
      vus: WEB_VUS,
      duration: DURATION,
    },
    agent_panel_api: {
      executor: "constant-vus",
      exec: "agentPanelScenario",
      vus: AGENT_VUS,
      duration: DURATION,
    },
    whatsapp_omnichannel: {
      executor: "constant-arrival-rate",
      exec: "whatsappOmnichannelScenario",
      rate: WA_RATE,
      timeUnit: "1s",
      duration: DURATION,
      preAllocatedVUs: Math.max(10, WA_RATE * 2),
      maxVUs: Math.max(30, WA_RATE * 4),
    },
    live_websockets: {
      executor: "constant-vus",
      exec: "liveWebsocketScenario",
      vus: WS_VUS,
      duration: DURATION,
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.02"],
    nornia_fullstack_error_rate: ["rate<0.02"],
    nornia_web_ms: ["p(95)<1000"],
    nornia_agent_api_ms: ["p(95)<1000"],
    nornia_whatsapp_write_ms: ["p(95)<1500"],
  },
};

function authHeaders() {
  const h = { "X-Tenant-ID": "tenant-default" };
  if (AUTH_TOKEN) {
    h.Authorization = `Bearer ${AUTH_TOKEN}`;
  }
  return h;
}

// 1. Next.js Web Frontend Traffic
export function webFrontendScenario() {
  const res = http.get(`${BASE_URL}/`, { tags: { layer: "web_nextjs" } });
  webLatency.add(res.timings.duration);
  const ok = check(res, {
    "web / 200": (r) => r.status === 200,
    "web has html": (r) => String(r.body || "").includes("<!DOCTYPE html") || String(r.body || "").includes("__NEXT_DATA__"),
  });
  fullStackErrors.add(!ok);
  sleep(2 + Math.random() * 2);
}

// 2. Authenticated Agent & Supervisor Panel Traffic (Polling + Heavy DB Reads)
export function agentPanelScenario() {
  const headers = authHeaders();

  // Live active calls polling (most frequent agent panel call)
  const rActive = http.get(`${BASE_URL}/api/calls/active`, { headers, tags: { layer: "agent_active" } });
  agentApiLatency.add(rActive.timings.duration);
  const ok1 = check(rActive, { "active calls 200": (r) => r.status === 200 });
  fullStackErrors.add(!ok1);

  // Presence & extension directory
  const rUsers = http.get(`${BASE_URL}/api/settings/users`, { headers, tags: { layer: "agent_users" } });
  agentApiLatency.add(rUsers.timings.duration);
  const ok2 = check(rUsers, { "users 200": (r) => r.status === 200 });
  fullStackErrors.add(!ok2);

  // Omnichannel inbox list
  const rOmni = http.get(`${BASE_URL}/api/omnichannel/chats`, { headers, tags: { layer: "agent_omnichannel" } });
  agentApiLatency.add(rOmni.timings.duration);
  const ok3 = check(rOmni, { "omnichannel chats 200": (r) => r.status === 200 });
  fullStackErrors.add(!ok3);

  // Rotate heavier supervisor/analytics queries (~33% each iteration to mimic real usage)
  const roll = Math.random();
  if (roll < 0.34) {
    const rCdr = http.get(`${BASE_URL}/api/calls?limit=25`, { headers, tags: { layer: "agent_cdr" } });
    cdrLatency.add(rCdr.timings.duration);
    const okC = check(rCdr, { "cdr 200": (r) => r.status === 200 });
    fullStackErrors.add(!okC);
  } else if (roll < 0.67) {
    const rWb = http.get(`${BASE_URL}/api/reports/wallboard`, { headers, tags: { layer: "agent_wallboard" } });
    wallboardLatency.add(rWb.timings.duration);
    const okW = check(rWb, { "wallboard 200": (r) => r.status === 200 });
    fullStackErrors.add(!okW);
  } else {
    const rCx = http.get(`${BASE_URL}/api/cx/overview`, { headers, tags: { layer: "agent_cx" } });
    agentApiLatency.add(rCx.timings.duration);
    const okX = check(rCx, { "cx overview 200": (r) => r.status === 200 });
    fullStackErrors.add(!okX);
  }

  // HA readiness check
  const rReady = http.get(`${BASE_URL}/api/system/ready`, { headers, tags: { layer: "ready" } });
  const okR = check(rReady, { "ready 200": (r) => r.status === 200 });
  fullStackErrors.add(!okR);

  sleep(2 + Math.random() * 1.5);
}

// 3. WhatsApp & Omnichannel Inbound Message Ingestion (PostgreSQL + Live WS Broadcast)
export function whatsappOmnichannelScenario() {
  const customerIdx = (__VU * 1000 + __ITER) % 200; // 200 active simulated WhatsApp customers
  const payload = JSON.stringify({
    channel: "whatsapp",
    sender_info: `loadtest-wa-90555${String(customerIdx).padStart(7, "0")}`,
    text: `Merhaba, sipariş #${__ITER} hakkında destek almak istiyorum.`,
  });
  const res = http.post(`${BASE_URL}/api/omnichannel/chats/simulate`, payload, {
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    tags: { layer: "whatsapp_write" },
  });
  waWriteLatency.add(res.timings.duration);
  const ok = check(res, { "whatsapp simulate 200": (r) => r.status === 200 });
  fullStackErrors.add(!ok);
}

// 4. Live Authenticated Agent WebSockets (/ws/omnichannel)
export function liveWebsocketScenario() {
  if (!AUTH_TOKEN) {
    sleep(5);
    return;
  }
  const url = `${WS_BASE}/api/ws/omnichannel?token=${encodeURIComponent(AUTH_TOKEN)}&tenant_id=tenant-default`;
  const res = ws.connect(url, {}, function (socket) {
    socket.on("message", function () {
      wsEventsReceived.add(1);
    });
    socket.on("error", function () {
      wsConnectErrors.add(1);
    });
    socket.setTimeout(function () {
      socket.close();
    }, 25000);
  });
  const ok = check(res, { "ws omnichannel 101": (r) => r && r.status === 101 });
  wsConnectErrors.add(!ok);
  sleep(1);
}
