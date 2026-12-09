import React, { useState, useEffect, useCallback } from "react";
import { Megaphone, CheckCircle2, Monitor, AlertTriangle, Info, ShieldCheck, X } from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";
import { screenShareManager } from "../../utils/screenShareManager";
import { webphoneManager } from "../../utils/webphoneManager";

/**
 * Compact top workspace bar inside AgentPanel:
 * 1. Displays active unacknowledged Supervisor Broadcast / Crisis Ticker banners with 1-click "Okudum / Anladım".
 * 2. Displays a one-time shift Screen Monitoring consent prompt (when enabled in System Settings)
 *    so the supervisor can watch live anytime without prompting the agent again.
 */
export default function AgentSupervisorBar({ backendHost = "localhost:8000", currentUser = null }) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [broadcasts, setBroadcasts] = useState([]);
  const [ackingId, setAckingId] = useState(null);
  const [screenState, setScreenState] = useState(() => screenShareManager.getState());
  const [consentBusy, setConsentBusy] = useState(false);

  const buildHeaders = useCallback(() => {
    const uid =
      currentUser?.id ||
      (typeof window !== "undefined" &&
        (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
      "";
    const tenantId =
      (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) || "tenant-default";
    return {
      "Content-Type": "application/json",
      "X-User-ID": String(uid),
      "X-User-Name": String(currentUser?.full_name || currentUser?.name || currentUser?.username || uid),
      "X-User-Extension": String(currentUser?.extension || ""),
      "X-User-Role": String(currentUser?.role || "agent"),
      "X-Tenant-ID": String(tenantId),
    };
  }, [currentUser]);

  // Configure persistent screenShareManager & sync live call status
  useEffect(() => {
    if (!currentUser?.extension) return;
    screenShareManager.configure({
      apiBase: API_BASE,
      headersFn: buildHeaders,
      agentExt: String(currentUser.extension),
      agentName: String(currentUser.full_name || currentUser.name || currentUser.extension),
    });
    const unsubScreen = screenShareManager.subscribe(setScreenState);
    const unsubWp = webphoneManager.subscribe((st) => {
      const activeLine = st?.lines?.find((l) => l.callStatus === "InCall" || l.status === "InCall") || null;
      screenShareManager.configure({
        inCall: Boolean(activeLine),
        activeCallId: String(activeLine?.sipCallId || activeLine?.callId || activeLine?.id || ""),
      });
    });
    return () => {
      unsubScreen();
      unsubWp();
    };
  }, [API_BASE, currentUser, buildHeaders]);

  // Poll active supervisor broadcasts every 15s
  const fetchActiveBroadcasts = useCallback(async () => {
    if (!currentUser?.extension && !currentUser?.id) return;
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/broadcasts/active`, {
        headers: buildHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setBroadcasts(Array.isArray(data.items) ? data.items : []);
      }
    } catch (e) {}
  }, [API_BASE, currentUser, buildHeaders]);

  useEffect(() => {
    fetchActiveBroadcasts();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      fetchActiveBroadcasts();
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchActiveBroadcasts]);

  const handleAck = async (bid) => {
    setAckingId(bid);
    try {
      await fetch(`${API_BASE}/api/supervisor/broadcasts/${bid}/ack`, {
        method: "POST",
        headers: buildHeaders(),
      });
      setBroadcasts((prev) => prev.filter((b) => b.id !== bid));
    } catch (e) {
    } finally {
      setAckingId(null);
    }
  };

  const handleStartConsent = async () => {
    setConsentBusy(true);
    await screenShareManager.startConsent();
    setConsentBusy(false);
  };

  const showConsentBanner =
    Boolean(currentUser?.extension) &&
    Boolean(screenState?.settings?.enabled) &&
    Boolean(screenState?.settings?.require_login_consent) &&
    !screenState?.screenReady &&
    !screenState?.consentDismissed;

  if (broadcasts.length === 0 && !showConsentBanner) {
    return null;
  }

  return (
    <div className="w-full space-y-2 mb-2 shrink-0">
      {/* One-time shift Screen Monitoring consent banner */}
      {showConsentBanner && (
        <div className={`px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${lightBg} ${borderLight}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <Monitor size={17} className={`shrink-0 ${text}`} />
            <div className="text-xs">
              <span className="font-extrabold text-slate-900 dark:text-white">
                Vardiya Ekran İzleme Onayı:
              </span>{" "}
              <span className="text-slate-600 dark:text-slate-300">
                Girişte bir kez onay verdiğinizde vardiya boyunca tekrar sorulmadan süpervizör canlı destek/izleme yapabilir.
              </span>
              {screenState.lastError && (
                <span className="ml-2 text-rose-600 font-bold">{screenState.lastError}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={consentBusy}
              onClick={handleStartConsent}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 ${bg} ${hover} disabled:opacity-50`}
            >
              <ShieldCheck size={14} />
              {consentBusy ? "Başlatılıyor..." : "Tek Seferlik Onayı Başlat"}
            </button>
            <button
              type="button"
              onClick={() => screenShareManager.dismissConsentPrompt()}
              title="Şimdilik Gizle"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Active Supervisor Broadcast Banners */}
      {broadcasts.map((b) => {
        const isCrit = b.severity === "critical";
        const isWarn = b.severity === "warning";
        const bannerCls = isCrit
          ? "bg-rose-600 text-white border-rose-500 shadow-lg shadow-rose-600/20"
          : isWarn
          ? "bg-amber-500 text-slate-950 border-amber-400 shadow-md"
          : "bg-sky-600 text-white border-sky-500 shadow-md";
        const Icon = isCrit ? AlertTriangle : isWarn ? Megaphone : Info;
        return (
          <div
            key={b.id}
            role="alert"
            className={`px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top-2 duration-200 ${bannerCls}`}
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
              <Icon size={17} className="shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-xs leading-snug min-w-0">
                {b.title && <span className="font-black mr-1.5 uppercase tracking-wide">[{b.title}]</span>}
                <span className="font-semibold">{b.message}</span>
                <span className="ml-2 text-[10px] opacity-80 font-bold">— {b.sender_name}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={ackingId === b.id}
              onClick={() => handleAck(b.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition shrink-0 flex items-center gap-1.5 ${
                isWarn
                  ? "bg-slate-950 text-white hover:bg-slate-800"
                  : "bg-white/20 hover:bg-white/30 text-white border border-white/30"
              }`}
            >
              <CheckCircle2 size={14} />
              {ackingId === b.id ? "..." : "Okudum / Anladım"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
