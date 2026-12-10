import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "../../utils/theme";

/**
 * Subtle, non-intrusive live WebRTC call quality icon (Download + Upload).
 * Displays only a compact 4-bar signal icon whose color shifts by quality tier
 * (emerald = good, amber = fair, rose = poor). Full technical metrics appear
 * strictly on mouse hover via a viewport-clamped portal tooltip.
 */
export default function CallQualityIcon({
  quality = null,
  variant = "surface", // "surface" | "onPrimary" | "compact"
  className = ""
}) {
  const { text, borderLight } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [coords, setCoords] = useState(null);
  const [isIosWebView, setIsIosWebView] = useState(false);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (typeof document !== "undefined") {
      setIsIosWebView(document.documentElement.classList.contains("aida-ios-mobile"));
    }
  }, []);

  const updateCoords = () => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const tooltipW = 264;
    const tooltipH = quality?.connection_path === "tunnel" ? 218 : 175;
    let left = rect.left + rect.width / 2 - tooltipW / 2;
    left = Math.max(10, Math.min(window.innerWidth - tooltipW - 10, left));
    const preferTop = rect.bottom + tooltipH + 14 > window.innerHeight && rect.top > tooltipH + 14;
    const top = preferTop ? rect.top - tooltipH - 8 : rect.bottom + 8;
    setCoords({ left, top, preferTop });
  };

  useEffect(() => {
    if (!hovered) return;
    updateCoords();
    const onScroll = () => updateCoords();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [hovered]);

  if (isIosWebView) return null;

  const tier = quality?.tier || "measuring"; // "good" | "fair" | "poor" | "measuring"
  const activeBars = tier === "good" ? 4 : tier === "fair" ? 3 : tier === "poor" ? 1 : 2;

  const colorMap = {
    surface: {
      good: "text-emerald-600 dark:text-emerald-400 bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60",
      fair: "text-amber-600 dark:text-amber-400 bg-amber-50/90 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/60",
      poor: "text-rose-600 dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60 animate-pulse",
      measuring: "text-slate-400 dark:text-slate-500 bg-slate-100/80 dark:bg-slate-800/70 border-slate-200/70 dark:border-slate-700/70"
    },
    onPrimary: {
      good: "text-emerald-300 bg-white/15 hover:bg-white/25 border-white/15",
      fair: "text-amber-300 bg-amber-400/20 hover:bg-amber-400/30 border-amber-300/40",
      poor: "text-rose-200 bg-rose-500/40 hover:bg-rose-500/50 border-rose-300/50 animate-pulse",
      measuring: "text-white/70 bg-white/10 hover:bg-white/20 border-white/10"
    },
    compact: {
      good: "text-emerald-500 dark:text-emerald-400",
      fair: "text-amber-500 dark:text-amber-400",
      poor: "text-rose-500 dark:text-rose-400 animate-pulse",
      measuring: "text-slate-400"
    }
  };

  const palette = (colorMap[variant] || colorMap.surface)[tier] || colorMap.surface.measuring;

  const sizeClass =
    variant === "compact"
      ? "inline-flex items-center justify-center p-0.5 rounded-md cursor-default"
      : variant === "onPrimary"
      ? "inline-flex items-center justify-center h-6 w-6 rounded-lg border transition-colors cursor-default"
      : "inline-flex items-center justify-center h-11 w-10 rounded-2xl border transition-colors cursor-default";

  const tierLabel =
    tier === "good"
      ? "İyi"
      : tier === "fair"
      ? "Dalgalı"
      : tier === "poor"
      ? "Zayıf"
      : "Ölçülüyor...";

  const tierBadgeClass =
    tier === "good"
      ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
      : tier === "fair"
      ? "bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
      : tier === "poor"
      ? "bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30"
      : "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";

  const fmtNum = (val, digits = 1) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return "0";
    return digits === 0 ? String(Math.round(n)) : n.toFixed(digits);
  };

  const dirSuffix =
    quality?.issue_direction === "upload"
      ? " (Giden / Upload)"
      : quality?.issue_direction === "download"
      ? " (Gelen / Download)"
      : quality?.issue_direction === "both"
      ? " (Çift Yönlü)"
      : "";

  const issueText =
    quality?.root_cause_segment === "tunnel_link"
      ? `Santral ↔ Tünel (wg0) hattında dalgalanma${dirSuffix}`
      : quality?.root_cause_segment === "mixed"
      ? `Hem kullanıcı interneti hem tünel hattı dalgalı${dirSuffix}`
      : quality?.root_cause_segment === "user_network"
      ? (quality?.connection_path === "tunnel"
          ? `Kullanıcı interneti (Kullanıcı ↔ Tünel) kaynaklı${dirSuffix}`
          : `Yerel ağ / internet hattı kaynaklı${dirSuffix}`)
      : quality?.issue_direction === "upload"
      ? "Giden (Upload) hatta dalgalanma / paket kaybı"
      : quality?.issue_direction === "download"
      ? "Gelen (Download) hatta dalgalanma / paket kaybı"
      : quality?.issue_direction === "both"
      ? "Gelen ve giden ses hattında dalgalanma"
      : "";

  return (
    <>
      <span
        ref={triggerRef}
        role="status"
        tabIndex={0}
        aria-label={`Hat Kalitesi: ${tierLabel}`}
        onMouseEnter={() => {
          updateCoords();
          setHovered(true);
        }}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => {
          updateCoords();
          setHovered(true);
        }}
        onBlur={() => setHovered(false)}
        className={`${sizeClass} ${palette} shrink-0 select-none ${className}`}
      >
        <svg
          width={variant === "surface" ? 16 : 14}
          height={variant === "surface" ? 16 : 14}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="1.5"
            y="10.5"
            width="2.4"
            height="4"
            rx="0.9"
            fill="currentColor"
            opacity={activeBars >= 1 ? 1 : 0.28}
          />
          <rect
            x="5.1"
            y="7.8"
            width="2.4"
            height="6.7"
            rx="0.9"
            fill="currentColor"
            opacity={activeBars >= 2 ? 1 : 0.28}
          />
          <rect
            x="8.7"
            y="5"
            width="2.4"
            height="9.5"
            rx="0.9"
            fill="currentColor"
            opacity={activeBars >= 3 ? 1 : 0.28}
          />
          <rect
            x="12.3"
            y="2"
            width="2.4"
            height="12.5"
            rx="0.9"
            fill="currentColor"
            opacity={activeBars >= 4 ? 1 : 0.28}
          />
        </svg>
      </span>

      {hovered &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              width: "264px",
              zIndex: 99999
            }}
            className={`pointer-events-none rounded-2xl bg-white/98 dark:bg-slate-900/98 text-slate-800 dark:text-slate-100 border ${borderLight} dark:border-slate-700/80 shadow-xl shadow-slate-900/10 dark:shadow-2xl p-3 text-[11px] backdrop-blur-md`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
              <span className={`font-extrabold tracking-wide ${text}`}>Hat Kalitesi</span>
              <div className="flex items-center gap-1.5">
                {quality?.mos != null && (
                  <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-300">
                    MOS {fmtNum(quality.mos, 2)}
                  </span>
                )}
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${tierBadgeClass}`}>
                  {tierLabel}
                </span>
              </div>
            </div>

            {quality ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">Gelen (Download)</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                    {fmtNum(quality.rx_jitter_ms, 1)} ms • %{fmtNum(quality.rx_packet_loss_pct, 1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">Giden (Upload)</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                    {quality.tx_available
                      ? `${fmtNum(quality.tx_jitter_ms, 1)} ms • %${fmtNum(quality.tx_packet_loss_pct, 1)}`
                      : "RTCP bekleniyor..."}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10.5px] pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">Gecikme (RTT) / Kodek</span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {fmtNum(quality.rtt_ms, 0)} ms • {quality.codec || "opus"}
                  </span>
                </div>
                {quality.connection_path === "tunnel" && (
                  <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400 font-semibold">Santral ↔ Tünel (wg0)</span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                        {quality.tunnel_jitter_ms != null
                          ? `±${fmtNum(quality.tunnel_jitter_ms, 1)} ms • ${fmtNum(quality.tunnel_rtt_ms, 0)} ms`
                          : "Ölçülüyor..."}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400 font-semibold">Kullanıcı ↔ Tünel (Fark)</span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                        ±{fmtNum(quality.user_leg_jitter_ms, 1)} ms
                      </span>
                    </div>
                  </div>
                )}
                {issueText && (
                  <div className="mt-1.5 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-[10px] font-semibold text-rose-700 dark:text-rose-200 leading-snug">
                    {issueText}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Canlı RTP ses metrikleri toplanıyor...
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
