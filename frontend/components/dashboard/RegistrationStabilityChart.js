import React, { useState, useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  MapPin,
  Radio,
  Wifi,
  WifiOff,
  Clock
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { AnimatedNumber } from "../../utils/uiMotion";

const WINDOW_OPTIONS = [
  { id: "15m", label: "15 Dk" },
  { id: "1h", label: "1 Saat" },
  { id: "6h", label: "6 Saat" },
  { id: "24h", label: "24 Saat" },
];

export default function RegistrationStabilityChart({
  telemetry,
  windowKey = "15m",
  onWindowChange,
  fallbackOnline = 0,
  fallbackTotal = 0,
}) {
  const { bg, text, lightBg, borderLight } = useTheme();
  const [hoverIdx, setHoverIdx] = useState(null);
  const [detailTab, setDetailTab] = useState("events"); // events | regions

  const summary = telemetry?.summary || {
    online: fallbackOnline,
    offline: Math.max(0, fallbackTotal - fallbackOnline),
    total: fallbackTotal,
    online_pct: fallbackTotal > 0 ? Math.round((fallbackOnline / fallbackTotal) * 100) : 0,
    window_connected: 0,
    window_dropped: 0,
    last_5m_connected: 0,
    last_5m_dropped: 0,
  };

  const buckets = Array.isArray(telemetry?.buckets) ? telemetry.buckets : [];
  const outageAlerts = Array.isArray(telemetry?.outage_alerts) ? telemetry.outage_alerts : [];
  const affectedGroups = Array.isArray(telemetry?.affected_groups) ? telemetry.affected_groups : [];
  const recentEvents = Array.isArray(telemetry?.recent_events) ? telemetry.recent_events : [];

  const hasOutage = outageAlerts.length > 0;
  const hasRecentDrops = Number(summary.last_5m_dropped || 0) > 0;

  // Dual-layer SVG geometry
  const geom = useMemo(() => {
    const W = 640;
    const H = 216;
    const padL = 34;
    const padR = 12;
    const innerW = W - padL - padR;

    // Upper online-count chart
    const topY = 14;
    const topH = 104;
    const topBottom = topY + topH;

    // Lower bidirectional connect(+)/drop(-) histogram
    const barTop = 132;
    const barMid = 162; // zero line
    const barHalfH = 26;
    const axisY = 204;

    const maxOnline = Math.max(
      1,
      Number(summary.total || 0),
      ...buckets.map((b) => Math.max(Number(b.total || 0), Number(b.online || 0)))
    );
    const maxDelta = Math.max(
      2,
      ...buckets.map((b) => Math.max(Number(b.connected || 0), Number(b.dropped || 0)))
    );

    const n = buckets.length;
    const stepX = n > 1 ? innerW / (n - 1) : innerW;
    const barW = Math.max(3, Math.min(11, n > 0 ? (innerW / n) * 0.62 : 8));

    const pts = buckets.map((b, idx) => {
      const x = n > 1 ? padL + idx * stepX : padL + innerW / 2;
      const onVal = Math.max(0, Number(b.online || 0));
      const y = topBottom - (onVal / maxOnline) * topH;
      const cVal = Math.max(0, Number(b.connected || 0));
      const dVal = Math.max(0, Number(b.dropped || 0));
      const upH = cVal > 0 ? Math.max(3, (cVal / maxDelta) * barHalfH) : 0;
      const downH = dVal > 0 ? Math.max(3, (dVal / maxDelta) * barHalfH) : 0;
      return { x, y, onVal, cVal, dVal, upH, downH, bucket: b, idx };
    });

    const linePath =
      pts.length > 1
        ? `M ${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ")}`
        : pts.length === 1
        ? `M ${padL},${pts[0].y.toFixed(1)} L ${W - padR},${pts[0].y.toFixed(1)}`
        : "";

    const areaPath =
      pts.length > 1
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)},${topBottom} L ${pts[0].x.toFixed(1)},${topBottom} Z`
        : pts.length === 1
        ? `${linePath} L ${W - padR},${topBottom} L ${padL},${topBottom} Z`
        : "";

    const totalRefY =
      summary.total > 0 ? topBottom - (Math.min(summary.total, maxOnline) / maxOnline) * topH : null;

    // 5 evenly spaced X labels
    const xTicks = [];
    if (pts.length > 0) {
      const tickCount = Math.min(5, pts.length);
      for (let t = 0; t < tickCount; t++) {
        const ti = tickCount === 1 ? 0 : Math.round((t / (tickCount - 1)) * (pts.length - 1));
        xTicks.push({ x: pts[ti].x, label: pts[ti].bucket.label });
      }
    }

    return {
      W,
      H,
      padL,
      padR,
      innerW,
      topY,
      topH,
      topBottom,
      barTop,
      barMid,
      barHalfH,
      axisY,
      maxOnline,
      maxDelta,
      barW,
      pts,
      linePath,
      areaPath,
      totalRefY,
      xTicks,
    };
  }, [buckets, summary.total]);

  const hoveredPt = hoverIdx !== null && geom.pts[hoverIdx] ? geom.pts[hoverIdx] : null;

  const handleSvgMouseMove = (e) => {
    if (geom.pts.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((e.clientX - rect.left) / rect.width) * geom.W;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < geom.pts.length; i++) {
      const d = Math.abs(geom.pts[i].x - relX);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    setHoverIdx(bestIdx);
  };

  return (
    <div className={`xl:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col gap-3`}>
      {/* Header + Window Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2 truncate">
            <Activity size={15} className={hasOutage ? "text-rose-500 animate-pulse" : text} />
            <span>Canlı Abone Kayıt &amp; Kopma Monitörü</span>
          </h3>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 inline-flex items-center gap-1 ${
              hasOutage
                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 animate-pulse"
                : hasRecentDrops
                ? "bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                : "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            <Radio size={10} />
            {hasOutage ? "Ağ Kesintisi Şüphesi" : hasRecentDrops ? "Bağlantı Hareketli" : "Ağ Stabil"}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {WINDOW_OPTIONS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => onWindowChange && onWindowChange(w.id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                windowKey === w.id
                  ? `${bg} text-white shadow-xs`
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Kayıtlı Abone</div>
          <div className="text-sm font-black text-slate-900 dark:text-white flex items-baseline gap-1.5 mt-0.5">
            <span>
              <AnimatedNumber value={summary.online} /> / <AnimatedNumber value={summary.total} />
            </span>
            <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
              %{Math.round(Number(summary.online_pct || 0))}
            </span>
          </div>
        </div>
        <div className="px-3 py-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
          <div className="text-[10px] font-bold text-emerald-700/80 dark:text-emerald-400 uppercase flex items-center gap-1">
            <ArrowUpRight size={11} /> Bağlanan ({WINDOW_OPTIONS.find((w) => w.id === windowKey)?.label})
          </div>
          <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
            +<AnimatedNumber value={summary.window_connected} />
          </div>
        </div>
        <div className={`px-3 py-2 rounded-xl border ${
          summary.window_dropped > 0
            ? "bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/50"
            : "bg-slate-50/80 dark:bg-slate-950/60 border-slate-100 dark:border-slate-800"
        }`}>
          <div className={`text-[10px] font-bold uppercase flex items-center gap-1 ${
            summary.window_dropped > 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-400"
          }`}>
            <ArrowDownRight size={11} /> Kopan ({WINDOW_OPTIONS.find((w) => w.id === windowKey)?.label})
          </div>
          <div className={`text-sm font-black mt-0.5 ${
            summary.window_dropped > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-300"
          }`}>
            -{<AnimatedNumber value={summary.window_dropped} />}
          </div>
        </div>
        <div className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Son 5 Dk Hareket</div>
          <div className="text-xs font-black mt-1 flex items-center gap-2 font-mono">
            <span className="text-emerald-600 dark:text-emerald-400">+{summary.last_5m_connected || 0}</span>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className={summary.last_5m_dropped > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-500"}>
              -{summary.last_5m_dropped || 0}
            </span>
          </div>
        </div>
      </div>

      {/* Regional Mass-Disconnect Outage Alert Banner */}
      {hasOutage && (
        <div className="space-y-1.5">
          {outageAlerts.slice(0, 2).map((al, i) => (
            <div
              key={`${al.group_name}-${i}`}
              className={`px-3.5 py-2.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                al.severity === "critical"
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800/70 text-rose-800 dark:text-rose-200"
                  : "bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800/70 text-amber-800 dark:text-amber-200"
              }`}
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-rose-500" />
              <div className="min-w-0 flex-1">
                <div className="font-extrabold leading-snug">{al.message}</div>
                {Array.isArray(al.extensions) && al.extensions.length > 0 && (
                  <div className="text-[10px] opacity-85 mt-0.5 font-mono truncate">
                    Etkilenen dahililer: {al.extensions.join(", ")} • Son olay: {al.last_event_tr}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dual-Layer Interactive SVG Real-Time Chart */}
      <div className="relative rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/90 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1 text-[10px] font-bold text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <span className={`w-2.5 h-0.5 rounded-full ${bg}`} /> Kayıtlı Abone
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Bağlandı (+)
            </span>
            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
              <span className="w-2 h-2 rounded-xs bg-rose-500" /> Bağlantı Koptu (-)
            </span>
          </div>
          <span className="font-mono text-[9.5px]">
            {telemetry?.generated_at_tr ? `Güncelleme: ${telemetry.generated_at_tr}` : "Canlı Akış"}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${geom.W} ${geom.H}`}
          className="w-full h-48 sm:h-52 select-none overflow-visible cursor-crosshair"
          onMouseMove={handleSvgMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="regOnlineAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--color-primary))" stopOpacity="0.28" />
              <stop offset="100%" stopColor="rgb(var(--color-primary))" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Upper chart grid + Y axis labels */}
          {[0, 0.5, 1].map((g, i) => {
            const gy = geom.topY + geom.topH * g;
            const yVal = Math.round(geom.maxOnline * (1 - g));
            return (
              <g key={i}>
                <line
                  x1={geom.padL}
                  y1={gy}
                  x2={geom.W - geom.padR}
                  y2={gy}
                  stroke="currentColor"
                  strokeDasharray="3 4"
                  className="text-slate-200 dark:text-slate-800"
                />
                <text
                  x={geom.padL - 6}
                  y={gy + 3}
                  textAnchor="end"
                  fontSize="9"
                  fontWeight="700"
                  className="fill-slate-400 dark:fill-slate-500 font-mono"
                >
                  {yVal}
                </text>
              </g>
            );
          })}

          {/* Total subscriber capacity dashed line */}
          {geom.totalRefY !== null && summary.total > 0 && (
            <line
              x1={geom.padL}
              y1={geom.totalRefY}
              x2={geom.W - geom.padR}
              y2={geom.totalRefY}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.55"
            />
          )}

          {/* Online subscriber smooth area & line */}
          {geom.areaPath && <path d={geom.areaPath} fill="url(#regOnlineAreaGrad)" />}
          {geom.linePath && (
            <path
              d={geom.linePath}
              fill="none"
              stroke="rgb(var(--color-primary))"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Highlight points on online line where drops occurred */}
          {geom.pts.map(
            (p) =>
              p.dVal > 0 && (
                <circle
                  key={`drop-pt-${p.idx}`}
                  cx={p.x}
                  cy={p.y}
                  r={p.dVal >= 3 ? 4 : 2.8}
                  fill="#f43f5e"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              )
          )}

          {/* Lower bidirectional bar baseline */}
          <line
            x1={geom.padL}
            y1={geom.barMid}
            x2={geom.W - geom.padR}
            y2={geom.barMid}
            stroke="currentColor"
            strokeWidth="1"
            className="text-slate-300 dark:text-slate-700"
          />
          <text
            x={geom.padL - 6}
            y={geom.barMid - 12}
            textAnchor="end"
            fontSize="8.5"
            fontWeight="800"
            className="fill-emerald-500 font-mono"
          >
            +{geom.maxDelta}
          </text>
          <text
            x={geom.padL - 6}
            y={geom.barMid + 3}
            textAnchor="end"
            fontSize="8.5"
            fontWeight="700"
            className="fill-slate-400 font-mono"
          >
            0
          </text>
          <text
            x={geom.padL - 6}
            y={geom.barMid + 20}
            textAnchor="end"
            fontSize="8.5"
            fontWeight="800"
            className="fill-rose-500 font-mono"
          >
            -{geom.maxDelta}
          </text>

          {/* Bidirectional Connect (+) / Drop (-) Bars */}
          {geom.pts.map((p) => {
            const isActive = hoverIdx === p.idx;
            return (
              <g key={`bar-${p.idx}`}>
                {p.upH > 0 && (
                  <rect
                    x={p.x - geom.barW / 2}
                    y={geom.barMid - p.upH}
                    width={geom.barW}
                    height={p.upH}
                    rx="1.5"
                    fill="#10b981"
                    opacity={isActive ? 1 : 0.82}
                  />
                )}
                {p.downH > 0 && (
                  <rect
                    x={p.x - geom.barW / 2}
                    y={geom.barMid + 0.5}
                    width={geom.barW}
                    height={p.downH}
                    rx="1.5"
                    fill="#f43f5e"
                    opacity={isActive ? 1 : 0.9}
                  />
                )}
              </g>
            );
          })}

          {/* Hover Crosshair + Active Marker */}
          {hoveredPt && (
            <g>
              <line
                x1={hoveredPt.x}
                y1={geom.topY}
                x2={hoveredPt.x}
                y2={geom.barMid + geom.barHalfH}
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="3 3"
                className="text-slate-400 dark:text-slate-500"
              />
              <circle
                cx={hoveredPt.x}
                cy={hoveredPt.y}
                r="4.2"
                fill="rgb(var(--color-primary))"
                stroke="#ffffff"
                strokeWidth="1.8"
              />
            </g>
          )}

          {/* X-axis timestamps */}
          {geom.xTicks.map((tk, i) => (
            <text
              key={`xt-${i}`}
              x={tk.x}
              y={geom.axisY}
              textAnchor={i === 0 ? "start" : i === geom.xTicks.length - 1 ? "end" : "middle"}
              fontSize="9"
              fontWeight="700"
              className="fill-slate-400 dark:fill-slate-500 font-mono"
            >
              {tk.label}
            </text>
          ))}
        </svg>

        {/* Interactive Floating Tooltip */}
        {hoveredPt && (
          <div
            className="pointer-events-none absolute top-9 z-20 w-56 rounded-xl bg-slate-900/95 dark:bg-slate-950/95 text-white border border-slate-700/80 shadow-xl p-2.5 text-[11px] space-y-1.5"
            style={{
              left: hoveredPt.x > geom.W * 0.58 ? "auto" : `${Math.min(62, (hoveredPt.x / geom.W) * 100 + 2)}%`,
              right: hoveredPt.x > geom.W * 0.58 ? `${Math.min(62, ((geom.W - hoveredPt.x) / geom.W) * 100 + 2)}%` : "auto",
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-700/70 pb-1">
              <span className="font-mono font-bold text-slate-300">{hoveredPt.bucket.full_label}</span>
              <span className="font-extrabold text-white">
                {hoveredPt.onVal}/{hoveredPt.bucket.total} Aktif
              </span>
            </div>
            <div className="flex items-center justify-between font-mono text-[10.5px]">
              <span className="text-emerald-400 font-bold">+{hoveredPt.cVal} Bağlandı</span>
              <span className="text-rose-400 font-bold">-{hoveredPt.dVal} Koptu</span>
            </div>
            {Array.isArray(hoveredPt.bucket.dropped_items) && hoveredPt.bucket.dropped_items.length > 0 && (
              <div className="pt-1 border-t border-slate-800 space-y-0.5">
                <div className="text-[9.5px] font-extrabold text-rose-300 uppercase">Bağlantısı Kopanlar:</div>
                {hoveredPt.bucket.dropped_items.slice(0, 4).map((di, j) => (
                  <div key={j} className="text-[10px] text-slate-200 truncate flex items-center justify-between gap-1">
                    <span className="truncate font-mono">{di.ext} {di.name}</span>
                    <span className="text-[9px] text-slate-400 shrink-0">{di.location}</span>
                  </div>
                ))}
                {hoveredPt.bucket.dropped_items.length > 4 && (
                  <div className="text-[9.5px] text-slate-400">
                    +{hoveredPt.bucket.dropped_items.length - 4} abone daha...
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Compact Drill-Down Strip: Recent Events | Region/Subnet Health */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDetailTab("events")}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold transition cursor-pointer inline-flex items-center gap-1 ${
                detailTab === "events"
                  ? `${lightBg} ${text} border ${borderLight}`
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Clock size={11} />
              <span>Son Hareketler ({recentEvents.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab("regions")}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold transition cursor-pointer inline-flex items-center gap-1 ${
                detailTab === "regions"
                  ? `${lightBg} ${text} border ${borderLight}`
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <MapPin size={11} />
              <span>Bölge &amp; IP Sağlığı ({affectedGroups.length})</span>
            </button>
          </div>
        </div>

        {detailTab === "events" ? (
          recentEvents.length === 0 ? (
            <div className="py-3.5 px-3 rounded-xl bg-slate-50/70 dark:bg-slate-950/40 border border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-500" />
              <span>Henüz kayıt/kopma hareketi gözlenmedi — tüm aboneler stabil.</span>
            </div>
          ) : (
            <div className="max-h-32 overflow-y-auto pr-1 space-y-1 scrollbar-thin">
              {recentEvents.slice(0, 10).map((ev, i) => {
                const isDrop = ev.event === "dropped";
                return (
                  <div
                    key={`${ev.ts}-${ev.extension}-${i}`}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                      isDrop
                        ? "bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/70 dark:border-rose-900/40"
                        : "bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200/50 dark:border-emerald-900/30"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isDrop ? (
                        <WifiOff size={12} className="text-rose-500 shrink-0" />
                      ) : (
                        <Wifi size={12} className="text-emerald-500 shrink-0" />
                      )}
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">{ev.time_tr}</span>
                      <span className="font-mono font-extrabold text-slate-800 dark:text-white shrink-0">
                        {ev.extension}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {ev.full_name}
                      </span>
                      {(ev.location_name || ev.ip_address) && (
                        <span className="hidden sm:inline text-[10px] font-mono text-slate-400 truncate">
                          • {ev.location_name || ev.ip_address}
                        </span>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold shrink-0 ${
                        isDrop
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                          : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {isDrop ? "Koptu" : "Bağlandı"}
                    </span>
                  </div>
                );
              })}
            </div>
          )
        ) : affectedGroups.length === 0 ? (
          <div className="py-3.5 px-3 rounded-xl bg-slate-50/70 dark:bg-slate-950/40 border border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-400 text-center">
            Bölge veya IP alt ağı verisi henüz oluşmadı.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-1 scrollbar-thin">
            {affectedGroups.map((g, i) => {
              const pct = g.total > 0 ? Math.round((g.online / g.total) * 100) : 0;
              return (
                <div
                  key={`${g.group_name}-${i}`}
                  className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                    g.status === "outage"
                      ? "bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800/60"
                      : g.status === "degraded"
                      ? "bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/50"
                      : "bg-slate-50/70 dark:bg-slate-950/50 border-slate-100 dark:border-slate-800"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-800 dark:text-white truncate">{g.group_name}</div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {g.online}/{g.total} kayıtlı (%{pct})
                      {g.recent_drops_15m > 0 ? ` • -${g.recent_drops_15m} kopma` : ""}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold shrink-0 ${
                      g.status === "outage"
                        ? "bg-rose-500 text-white"
                        : g.status === "degraded"
                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {g.status === "outage" ? "Kesinti!" : g.status === "degraded" ? "Dalgalı" : "Stabil"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
