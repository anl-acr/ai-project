import React, { useState, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { webphoneManager } from "../../utils/webphoneManager";

/**
 * Top bar'ın en solunda yalnızca Web Telefon / bağlantı / donanım sorunu
 * tespit edildiğinde görünen, temadan bağımsız kırmızı ve kalp atış ritmiyle
 * yanıp sönen ikaz butonu. Sorun çözüldüğünde ekrandan tamamen kaybolur.
 */
export default function WebPhoneAlertButton() {
  const [mounted, setMounted] = useState(false);
  const [wpState, setWpState] = useState(null);

  useEffect(() => {
    setMounted(true);
    setWpState({ ...webphoneManager.getState() });
    const unsub = webphoneManager.subscribe((nextState) => {
      setWpState({ ...nextState });
    });
    return () => unsub();
  }, []);

  if (!mounted || !wpState) return null;

  // Hide desktop browser diagnostics warning button inside iOS / Android Runa Mobile WebView
  if (
    typeof window !== "undefined" &&
    (sessionStorage.getItem("aida_mobile_mode") === "1" ||
      document.documentElement.classList.contains("aida-ios-mobile"))
  ) {
    return null;
  }

  const curUser = wpState.currentUser;
  const report = wpState.healthReport;
  if (!curUser || !report) return null;

  const isSuperAdminWithoutExt =
    (curUser?.username === "admin" || curUser?.id === "admin") &&
    !curUser?.extension &&
    !wpState.webrtcConfig?.agentExtension;

  if (isSuperAdminWithoutExt) return null;

  const criticalCount = Number(report.criticalCount || 0);
  const warningCount = Number(report.warningCount || 0);
  const totalIssues = criticalCount + warningCount;

  if (totalIssues <= 0) return null;

  const issueTitles = (report.items || [])
    .filter((i) => i.status === "error" || i.status === "warning")
    .map((i) => i.title)
    .slice(0, 3)
    .join(" • ");

  const tooltip = `Web Telefon Sistem Uyarısı (${totalIssues} Sorun)${
    issueTitles ? `: ${issueTitles}` : ""
  } — Kontrol penceresini açmak için tıklayın`;

  return (
    <button
      type="button"
      onClick={() => webphoneManager.openDiagnosticsModal()}
      title={tooltip}
      aria-label={tooltip}
      className="nornia-alert-heartbeat relative h-9 w-9 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white border border-red-500/90 flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
      style={{ backgroundColor: "#dc2626", borderColor: "#ef4444", color: "#ffffff" }}
    >
      <AlertTriangle size={17} strokeWidth={2.4} className="shrink-0" />
      {totalIssues > 1 && (
        <span
          className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black leading-none flex items-center justify-center border border-white dark:border-slate-900 shadow-sm"
          style={{ backgroundColor: "#991b1b", color: "#ffffff" }}
        >
          {totalIssues}
        </span>
      )}
    </button>
  );
}
