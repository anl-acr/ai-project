/**
 * Nornia Enterprise Frontend Runtime Error Reporter
 *
 * Captures React ErrorBoundary crashes, window.onerror exceptions, and
 * unhandled Promise rejections, deduplicates identical signatures within 15s,
 * caps client reporting to 10 events/minute, and ships sanitized payloads to
 * POST /api/system/errors/ingest without ever triggering recursive error loops.
 */

const DEDUP_WINDOW_MS = 15000;
const MAX_REPORTS_PER_MINUTE = 10;

const recentSignatures = new Map();
const sentTimestamps = [];

function resolveIngestUrl() {
  if (typeof window === "undefined") return "";
  try {
    const proto = window.location.protocol || "http:";
    const hostname = window.location.hostname || "localhost";
    const port = window.location.port;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return `${proto}//${hostname}:8000/api/system/errors/ingest`;
    }
    if (port && port !== "80" && port !== "443") {
      return `${proto}//${hostname}:${port}/api/system/errors/ingest`;
    }
    return `${window.location.origin}/api/system/errors/ingest`;
  } catch {
    return "/api/system/errors/ingest";
  }
}

export function reportFrontendError({
  errorType = "FrontendError",
  message = "",
  stackTrace = "",
  severity = "error",
  endpoint = "",
  context = {},
} = {}) {
  if (typeof window === "undefined") return;
  try {
    const cleanMsg = String(message || "").trim();
    if (!cleanMsg) return;

    // Ignore benign ResizeObserver browser noise
    if (
      cleanMsg.includes("ResizeObserver loop limit exceeded") ||
      cleanMsg.includes("ResizeObserver loop completed with undelivered notifications")
    ) {
      return;
    }

    const now = Date.now();
    // Rate cap per minute
    while (sentTimestamps.length > 0 && now - sentTimestamps[0] > 60000) {
      sentTimestamps.shift();
    }
    if (sentTimestamps.length >= MAX_REPORTS_PER_MINUTE) {
      return;
    }

    const currentRoute =
      endpoint ||
      (window.location ? `${window.location.pathname}${window.location.search}` : "");
    const sig = `${errorType}|${currentRoute}|${cleanMsg.slice(0, 140)}`;
    const prevTs = recentSignatures.get(sig);
    if (prevTs && now - prevTs < DEDUP_WINDOW_MS) {
      return;
    }
    recentSignatures.set(sig, now);
    if (recentSignatures.size > 100) {
      const oldestKey = recentSignatures.keys().next().value;
      if (oldestKey) recentSignatures.delete(oldestKey);
    }
    sentTimestamps.push(now);

    const url = resolveIngestUrl();
    if (!url) return;

    const authToken =
      sessionStorage.getItem("nornia_auth_token") ||
      localStorage.getItem("nornia_auth_token") ||
      "";
    const userId =
      sessionStorage.getItem("current_user_id") ||
      localStorage.getItem("current_user_id") ||
      "";
    const tenantId = localStorage.getItem("active_tenant_id") || "tenant-default";

    const headers = {
      "Content-Type": "application/json",
      "X-Tenant-ID": tenantId,
    };
    if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
    if (userId) headers["X-User-ID"] = String(userId);

    const payload = {
      source: "frontend",
      severity: severity || "error",
      error_type: String(errorType || "FrontendError").slice(0, 120),
      message: cleanMsg.slice(0, 1800),
      stack_trace: String(stackTrace || "").slice(0, 10000),
      endpoint: String(currentRoute || "/").slice(0, 260),
      http_method: "CLIENT",
      status_code: 0,
      request_context: {
        href: window.location?.href?.slice(0, 400) || "",
        viewport: `${window.innerWidth || 0}x${window.innerHeight || 0}`,
        ...context,
      },
    };

    const fetcher = window.__NORNIA_RAW_FETCH__ || window.fetch;
    if (typeof fetcher === "function") {
      fetcher(url, {
        method: "POST",
        headers,
        credentials: "include",
        keepalive: true,
        body: JSON.stringify(payload),
      }).catch(() => {});
    }
  } catch {
    // Never throw from error reporter
  }
}

export function installGlobalFrontendErrorListeners() {
  if (typeof window === "undefined") return () => {};

  const onWindowError = (event) => {
    const err = event?.error;
    const msg = event?.message || err?.message || "Uncaught script error";
    const stack = err?.stack || `${event?.filename || ""}:${event?.lineno || 0}:${event?.colno || 0}`;
    reportFrontendError({
      errorType: err?.name || "WindowError",
      message: msg,
      stackTrace: stack,
      severity: "error",
      context: {
        filename: event?.filename || "",
        lineno: event?.lineno || 0,
        colno: event?.colno || 0,
      },
    });
  };

  const onUnhandledRejection = (event) => {
    const reason = event?.reason;
    const isErrObj = reason instanceof Error;
    const msg = isErrObj
      ? reason.message
      : typeof reason === "string"
        ? reason
        : (() => {
            try {
              return JSON.stringify(reason);
            } catch {
              return String(reason || "Unhandled Promise Rejection");
            }
          })();
    reportFrontendError({
      errorType: isErrObj ? reason.name || "UnhandledRejection" : "UnhandledRejection",
      message: msg,
      stackTrace: isErrObj ? reason.stack || "" : "",
      severity: "error",
      context: { kind: "unhandledrejection" },
    });
  };

  window.addEventListener("error", onWindowError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);

  return () => {
    window.removeEventListener("error", onWindowError);
    window.removeEventListener("unhandledrejection", onUnhandledRejection);
  };
}
