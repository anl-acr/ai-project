// Centralized fire-and-forget user activity & audit logger for Reports, Audio Playback, Exports & Actions

const _RECENT_AUDIT_DEDUP = new Map();

function resolveAuditIdentity() {
  let userId = "";
  let tenantId = "tenant-default";
  let token = "";
  try {
    const rawUser =
      localStorage.getItem("nornia_user") ||
      localStorage.getItem("user") ||
      sessionStorage.getItem("nornia_user") ||
      "";
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      userId = String(parsed?.id || parsed?.username || parsed?.extension || parsed?.full_name || "").trim();
    }
    if (!userId) {
      userId = String(
        localStorage.getItem("user_id") ||
          localStorage.getItem("extension") ||
          localStorage.getItem("username") ||
          ""
      ).trim();
    }
    tenantId = String(
      localStorage.getItem("active_tenant_id") || localStorage.getItem("tenant_id") || "tenant-default"
    ).trim();
    token = String(
      localStorage.getItem("nornia_auth_token") ||
        sessionStorage.getItem("nornia_auth_token") ||
        localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        ""
    ).trim();
  } catch {
    // ignore storage errors
  }
  return { userId, tenantId, token };
}

export function trackUserAudit({
  backendHost,
  action,
  module = "Reports",
  screenName = "",
  summary = "",
  details = {},
  dedupKey = "",
  dedupWindowMs = 1500,
}) {
  if (typeof window === "undefined" || !action) return;

  const effDedup = dedupKey || `${action}|${module}|${screenName}|${summary}`;
  const now = Date.now();
  const prevTs = _RECENT_AUDIT_DEDUP.get(effDedup) || 0;
  if (now - prevTs < dedupWindowMs) return;
  _RECENT_AUDIT_DEDUP.set(effDedup, now);
  if (_RECENT_AUDIT_DEDUP.size > 200) {
    const cutoff = now - 30000;
    for (const [k, v] of _RECENT_AUDIT_DEDUP.entries()) {
      if (v < cutoff) _RECENT_AUDIT_DEDUP.delete(k);
    }
  }

  const host = backendHost || `${window.location.hostname}:8000`;
  const protocol = window.location.protocol === "https:" ? "https:" : "http:";
  const { userId, tenantId, token } = resolveAuditIdentity();

  const headers = {
    "Content-Type": "application/json",
    "X-Tenant-ID": tenantId || "tenant-default",
  };
  if (userId) headers["X-User-ID"] = userId;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  fetch(`${protocol}//${host}/api/audit/activity`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      action,
      module,
      screen_name: screenName || undefined,
      summary: summary || undefined,
      user_id: userId || undefined,
      details: details && typeof details === "object" ? details : {},
    }),
  }).catch(() => {
    // non-blocking audit log
  });
}
