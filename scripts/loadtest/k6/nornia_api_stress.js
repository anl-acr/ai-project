// Nornia API & Temsilci Oturumu Stres Testi (Grafana k6)
// Çalıştırma:
//   k6 run -e BASE_URL=https://app.nornia.com.tr -e AUTH_TOKEN="<BEARER>" -e VUS=50 -e DURATION=60s scripts/loadtest/k6/nornia_api_stress.js

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const AUTH_TOKEN = __ENV.AUTH_TOKEN || "";
const TARGET_VUS = Number(__ENV.VUS || 50);
const DURATION = __ENV.DURATION || "45s";

const readyLatency = new Trend("nornia_ready_ms");
const apiErrors = new Rate("nornia_api_error_rate");

export const options = {
  insecureSkipTLSVerify: true,
  stages: [
    { duration: "10s", target: Math.max(5, Math.floor(TARGET_VUS / 2)) },
    { duration: DURATION, target: TARGET_VUS },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<500"],
  },
};

export default function () {
  const headers = AUTH_TOKEN
    ? { Authorization: `Bearer ${AUTH_TOKEN}`, "X-Tenant-ID": "tenant-default" }
    : {};

  // 1. Deep readiness probe
  const rReady = http.get(`${BASE_URL}/api/system/ready`, { headers });
  readyLatency.add(rReady.timings.duration);
  const ok1 = check(rReady, { "ready 200": (r) => r.status === 200 });
  apiErrors.add(!ok1);

  // 2. Version metadata
  const rVer = http.get(`${BASE_URL}/api/settings/version`, { headers });
  const ok2 = check(rVer, { "version 200": (r) => r.status === 200 });
  apiErrors.add(!ok2);

  // 3. Authenticated agent panel traffic (if Bearer token provided)
  if (AUTH_TOKEN) {
    const rActive = http.get(`${BASE_URL}/api/calls/active`, { headers });
    const ok3 = check(rActive, { "active calls 200": (r) => r.status === 200 });
    apiErrors.add(!ok3);

    const rUsers = http.get(`${BASE_URL}/api/users`, { headers });
    const ok4 = check(rUsers, { "users 200": (r) => r.status === 200 });
    apiErrors.add(!ok4);
  }

  sleep(1.5 + Math.random());
}
