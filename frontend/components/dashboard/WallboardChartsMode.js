import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Activity,
  Users,
  CheckCircle2,
  Clock,
  ShieldCheck,
  PhoneMissed,
  Timer,
  PhoneIncoming,
  RefreshCw,
  Coffee,
  Layers,
  AlertTriangle,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { AnimatedMetricText } from "../../utils/uiMotion";

const WINDOW_OPTIONS = [
  { id: "15m", label: "Son 15 dk" },
  { id: "1h", label: "Son 1 saat" },
  { id: "6h", label: "Son 6 saat" },
  { id: "24h", label: "Son 24 saat" },
];

const SLICE_OPTIONS = [
  { val: 5, label: "5 sn" },
  { val: 15, label: "15 sn" },
  { val: 30, label: "30 sn" },
  { val: 60, label: "1 dk" },
];

function buildSmoothPath(points) {
  if (!points || points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C ${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

function buildAreaPath(points, baseY) {
  if (!points || points.length === 0) return "";
  const line = buildSmoothPath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;
}

function niceMax(rawMax, minFloor = 4) {
  const v = Math.max(Number(rawMax) || 0, minFloor);
  if (v <= 5) return 5;
  if (v <= 10) return 10;
  if (v <= 20) return 20;
  if (v <= 50) return Math.ceil(v / 10) * 10;
  if (v <= 200) return Math.ceil(v / 25) * 25;
  return Math.ceil(v / 50) * 50;
}

/**
 * Reusable interactive mini/medium time-series KPI chart card (for the 4x2 KPI grid).
 */
function KpiChartCard({
  title,
  valueDisplay,
  unit,
  badge,
  alarm,
  alarmText,
  icon,
  colorHex,
  series,
  valueKey,
  chartType = "area", // "area" | "bar"
  yMaxFixed = null,
  thresholdVal = null,
  thresholdLabel = "",
  valueFormatter = (v) => String(v),
  gradientId,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const W = 320;
  const H = 96;
  const padL = 26;
  const padR = 8;
  const padT = 10;
  const padB = 18;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baseY = padT + plotH;

  const vals = useMemo(
    () => (series || []).map((pt) => Number(pt?.[valueKey] ?? 0)),
    [series, valueKey]
  );

  const rawPeak = useMemo(() => {
    let m = 0;
    for (let i = 0; i < vals.length; i++) {
      if (vals[i] > m) m = vals[i];
    }
    if (thresholdVal !== null && thresholdVal > m && yMaxFixed === null) {
      m = Math.max(m, thresholdVal);
    }
    return m;
  }, [vals, thresholdVal, yMaxFixed]);

  const yMax = yMaxFixed !== null ? yMaxFixed : niceMax(rawPeak, chartType === "bar" ? 4 : 4);
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const coords = useMemo(() => {
    const n = vals.length;
    if (n === 0) return [];
    return vals.map((v, i) => {
      const clamped = Math.max(0, Math.min(yMax, v));
      const x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
      const y = baseY - (clamped / (yMax || 1)) * plotH;
      return { x, y, val: v, label: series[i]?.label || "" };
    });
  }, [vals, yMax, plotW, plotH, baseY, series]);

  const lineD = useMemo(() => buildSmoothPath(coords), [coords]);
  const areaD = useMemo(() => buildAreaPath(coords, baseY), [coords, baseY]);

  const hovered = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;

  const xTickIndices = useMemo(() => {
    const n = coords.length;
    if (n <= 1) return n === 1 ? [0] : [];
    if (n <= 3) return [0, n - 1];
    return [0, Math.floor((n - 1) / 2), n - 1];
  }, [coords.length]);

  const handleMouseMove = (e) => {
    if (!coords.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / (plotW || 1)));
    const idx = Math.round(ratio * (coords.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div
      className={`p-4 bg-white dark:bg-slate-900 border rounded-2xl shadow-sm relative overflow-hidden flex flex-col justify-between transition-all ${
        alarm
          ? "border-rose-400 dark:border-rose-600 ring-2 ring-rose-500/20"
          : "border-slate-200 dark:border-slate-800"
      }`}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="min-w-0">
          <div className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest truncate">
            {title}
          </div>
          <div className="flex items-baseline gap-1.5 mt-1 flex-wrap">
            <span className="text-2xl font-black text-slate-850 dark:text-white tracking-tight font-mono">
              <AnimatedMetricText value={valueDisplay} />
            </span>
            {unit && (
              <span className="text-[10px] font-bold text-slate-400 uppercase">{unit}</span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <div
            style={{ backgroundColor: `${colorHex}1e`, color: colorHex }}
            className="p-2 rounded-xl"
          >
            {icon}
          </div>
          {hovered ? (
            <span
              style={{ borderColor: `${colorHex}55`, color: colorHex, backgroundColor: `${colorHex}14` }}
              className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border whitespace-nowrap"
            >
              {hovered.label} · {valueFormatter(hovered.val)}
            </span>
          ) : alarm && alarmText ? (
            <span className="text-[9px] font-extrabold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-800 animate-pulse">
              {alarmText}
            </span>
          ) : badge ? (
            <span className="text-[9px] font-extrabold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-1.5 py-0.5 rounded">
              {badge}
            </span>
          ) : null}
        </div>
      </div>

      {/* Interactive SVG Spark Chart */}
      <div className="w-full mt-2 select-none">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[96px] overflow-visible"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colorHex} stopOpacity="0.34" />
              <stop offset="100%" stopColor={colorHex} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y Labels */}
          {yTicks.map((tk) => {
            const ty = baseY - (tk / (yMax || 1)) * plotH;
            return (
              <g key={tk}>
                <line
                  x1={padL}
                  y1={ty}
                  x2={W - padR}
                  y2={ty}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="2 3"
                  strokeWidth="1"
                />
                <text
                  x={padL - 4}
                  y={ty + 3}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[8px] font-mono"
                >
                  {tk}
                </text>
              </g>
            );
          })}

          {/* Optional Threshold Reference Line */}
          {thresholdVal !== null && thresholdVal >= 0 && thresholdVal <= yMax && (
            <g>
              <line
                x1={padL}
                y1={baseY - (thresholdVal / (yMax || 1)) * plotH}
                x2={W - padR}
                y2={baseY - (thresholdVal / (yMax || 1)) * plotH}
                stroke={colorHex}
                strokeOpacity="0.55"
                strokeDasharray="4 3"
                strokeWidth="1"
              />
              {thresholdLabel && (
                <text
                  x={W - padR - 2}
                  y={baseY - (thresholdVal / (yMax || 1)) * plotH - 3}
                  textAnchor="end"
                  fill={colorHex}
                  fillOpacity="0.85"
                  className="text-[7.5px] font-bold font-mono"
                >
                  {thresholdLabel}
                </text>
              )}
            </g>
          )}

          {/* Chart Body */}
          {chartType === "bar" ? (
            coords.map((pt, idx) => {
              const barW = Math.max(2, (plotW / Math.max(coords.length, 1)) * 0.65);
              const bh = Math.max(0, baseY - pt.y);
              const isHov = hoverIdx === idx;
              return (
                <rect
                  key={idx}
                  x={pt.x - barW / 2}
                  y={pt.y}
                  width={barW}
                  height={bh}
                  rx="1.5"
                  fill={colorHex}
                  fillOpacity={isHov ? 1 : pt.val > 0 ? 0.78 : 0.12}
                />
              );
            })
          ) : (
            <>
              {areaD && <path d={areaD} fill={`url(#${gradientId})`} />}
              {lineD && (
                <path
                  d={lineD}
                  fill="none"
                  stroke={colorHex}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </>
          )}

          {/* Hover Crosshair & Active Point */}
          {hovered && (
            <g>
              <line
                x1={hovered.x}
                y1={padT}
                x2={hovered.x}
                y2={baseY}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-500"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
              <circle
                cx={hovered.x}
                cy={hovered.y}
                r="3.5"
                fill={colorHex}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* X Axis Ticks */}
          {xTickIndices.map((idx) => {
            const pt = coords[idx];
            if (!pt) return null;
            return (
              <text
                key={idx}
                x={pt.x}
                y={H - 3}
                textAnchor={idx === 0 ? "start" : idx === coords.length - 1 ? "end" : "middle"}
                className="fill-slate-400 dark:fill-slate-500 text-[8px] font-mono"
              >
                {pt.label}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Bottom Iconic Accent Bar */}
      <span
        style={{ backgroundColor: colorHex }}
        className="absolute bottom-0 inset-x-0 h-1 opacity-85"
      />
    </div>
  );
}

export default function WallboardChartsMode({
  apiBase,
  effectiveSlSeconds = 20,
  thresholds = { maxQueueWaiters: 3, minServiceLevel: 80 },
  statusColors = {},
  scopedQueues = [],
  liveKpis = {},
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();

  const [windowKey, setWindowKey] = useState("1h");
  const [queueSliceSec, setQueueSliceSec] = useState(5);
  const [selectedQueue, setSelectedQueue] = useState("__all__");
  const [telemetry, setTelemetry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Interactive legend visibility for Top Agent & Call Load Chart
  const [visibleSeries, setVisibleSeries] = useState({
    available: true,
    on_break: true,
    busy: true,
    waiting: true,
  });
  const [loadHoverIdx, setLoadHoverIdx] = useState(null);
  const [queueHoverIdx, setQueueHoverIdx] = useState(null);

  const availHex = statusColors?.available || "#10b981";
  const breakHex = "#6366f1"; // Indigo/Purple matching reference screenshot for top chart
  const breakCardHex = statusColors?.break || "#eab308"; // Yellow/Amber matching Image 2 KPI card
  const busyHex = "#f59e0b"; // Amber/Orange matching reference screenshot
  const waitingHex = "#ef4444"; // Red area fill matching reference screenshot

  const fetchTelemetry = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const params = new URLSearchParams({
          window: windowKey,
          slice_sec: String(queueSliceSec),
          queue: selectedQueue,
          sl_seconds: String(effectiveSlSeconds || 20),
        });
        const res = await fetch(`${apiBase}/api/wallboard/telemetry?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setTelemetry(data);
        }
      } catch (err) {
        console.error("Failed to fetch wallboard telemetry:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBase, windowKey, queueSliceSec, selectedQueue, effectiveSlSeconds]
  );

  useEffect(() => {
    fetchTelemetry(false);
    const timer = setInterval(() => fetchTelemetry(true), 5000);
    return () => clearInterval(timer);
  }, [fetchTelemetry]);

  const series = useMemo(() => telemetry?.series || [], [telemetry]);
  const queueSeries = useMemo(() => telemetry?.queue_series || [], [telemetry]);
  const current = telemetry?.current || {};
  const qSummary = telemetry?.queue_summary || {};

  // Merge queues list from backend telemetry and scopedQueues prop
  const queueOptions = useMemo(() => {
    const map = new Map();
    map.set("__all__", "Tüm Kuyruklar");
    (telemetry?.queues || []).forEach((q) => {
      if (q?.key && q.key !== "__all__") map.set(String(q.key), q.name || String(q.key));
    });
    (scopedQueues || []).forEach((q) => {
      const k = String(q?.extension || q?.name || "").trim();
      if (k && !map.has(k)) map.set(k, q.name || `Kuyruk ${k}`);
    });
    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
  }, [telemetry?.queues, scopedQueues]);

  // Live merged KPI values (prefer WallboardPanel's 2s live values when provided)
  const curWaiting = liveKpis.queueCount ?? current.waiting ?? 0;
  const curAiResolved = liveKpis.aiResolvedCount ?? current.ai_resolved ?? 0;
  const curSl = liveKpis.serviceLevel ?? current.service_level ?? 100.0;
  const curAvailable = liveKpis.availableCount ?? current.available ?? 0;
  const curBusy = liveKpis.busyCount ?? current.busy ?? 0;
  const curBreak = liveKpis.breakCount ?? current.on_break ?? 0;
  const curMissed = liveKpis.missedCallsCount ?? current.missed_calls ?? 0;
  const curShortAbandoned = liveKpis.shortAbandonedCount ?? 0;
  const curAht = liveKpis.avgHoldTime ?? current.avg_hold_time ?? 0;
  const curTotalCalls = liveKpis.totalTodayCalls ?? current.total_calls ?? 0;

  // =========================================================================
  // 1. TOP CHART GEOMETRY: Temsilci & Çağrı Yükü (4 Multi-Series)
  // =========================================================================
  const LOAD_W = 1100;
  const LOAD_H = 250;
  const LP_L = 42;
  const LP_R = 16;
  const LP_T = 14;
  const LP_B = 34;
  const LP_W = LOAD_W - LP_L - LP_R;
  const LP_H = LOAD_H - LP_T - LP_B;
  const LP_BASE = LP_T + LP_H;

  const loadSeriesMeta = [
    { key: "available", label: "Çağrı Alan (Aktif / Müsait)", color: availHex, liveVal: curAvailable, filled: false },
    { key: "on_break", label: "Moladaki", color: breakHex, liveVal: curBreak, filled: false },
    { key: "busy", label: "Meşgul / Görüşmede", color: busyHex, liveVal: curBusy, filled: false },
    { key: "waiting", label: "Bekleyen Çağrı", color: waitingHex, liveVal: curWaiting, filled: true },
  ];

  const loadYMax = useMemo(() => {
    let m = 0;
    for (const pt of series) {
      if (visibleSeries.available) m = Math.max(m, Number(pt.available || 0));
      if (visibleSeries.on_break) m = Math.max(m, Number(pt.on_break || 0));
      if (visibleSeries.busy) m = Math.max(m, Number(pt.busy || 0));
      if (visibleSeries.waiting) m = Math.max(m, Number(pt.waiting || 0));
    }
    return niceMax(m, 4);
  }, [series, visibleSeries]);

  const loadYTicks = useMemo(() => {
    const step = loadYMax / 4;
    return [0, Math.round(step), Math.round(step * 2), Math.round(step * 3), loadYMax];
  }, [loadYMax]);

  const loadCoordsByKey = useMemo(() => {
    const n = series.length;
    const out = { available: [], on_break: [], busy: [], waiting: [] };
    if (n === 0) return out;
    series.forEach((pt, i) => {
      const x = n === 1 ? LP_L + LP_W / 2 : LP_L + (i / (n - 1)) * LP_W;
      ["available", "on_break", "busy", "waiting"].forEach((k) => {
        const v = Number(pt[k] || 0);
        const y = LP_BASE - (Math.min(loadYMax, Math.max(0, v)) / (loadYMax || 1)) * LP_H;
        out[k].push({ x, y, val: v, label: pt.label });
      });
    });
    return out;
  }, [series, loadYMax, LP_W, LP_H, LP_BASE]);

  const loadXTicks = useMemo(() => {
    const n = series.length;
    if (n <= 1) return n === 1 ? [0] : [];
    const desired = 9;
    const step = Math.max(1, Math.floor((n - 1) / (desired - 1)));
    const arr = [];
    for (let i = 0; i < n; i += step) arr.push(i);
    if (arr[arr.length - 1] !== n - 1) arr.push(n - 1);
    return arr;
  }, [series.length]);

  const handleLoadMouseMove = (e) => {
    if (!series.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * LOAD_W;
    const ratio = Math.max(0, Math.min(1, (relX - LP_L) / (LP_W || 1)));
    setLoadHoverIdx(Math.round(ratio * (series.length - 1)));
  };

  // =========================================================================
  // 2. MIDDLE CHART GEOMETRY: Kuyruk Trafiği (Full-Width High-Res Spike Bars)
  // =========================================================================
  const Q_W = 1100;
  const Q_H = 210;
  const QP_L = 38;
  const QP_R = 16;
  const QP_T = 14;
  const QP_B = 34;
  const QP_W = Q_W - QP_L - QP_R;
  const QP_H = Q_H - QP_T - QP_B;
  const QP_BASE = QP_T + QP_H;

  const qYMax = useMemo(() => {
    let m = 0;
    for (const pt of queueSeries) {
      if ((pt.entered || 0) > m) m = pt.entered;
    }
    return niceMax(m, 4);
  }, [queueSeries]);

  const qYTicks = useMemo(() => {
    const step = qYMax / 4;
    return [0, Math.round(step), Math.round(step * 2), Math.round(step * 3), qYMax];
  }, [qYMax]);

  const qXTicks = useMemo(() => {
    const n = queueSeries.length;
    if (n <= 1) return n === 1 ? [0] : [];
    const desired = 9;
    const step = Math.max(1, Math.floor((n - 1) / (desired - 1)));
    const arr = [];
    for (let i = 0; i < n; i += step) arr.push(i);
    if (arr[arr.length - 1] !== n - 1) arr.push(n - 1);
    return arr;
  }, [queueSeries.length]);

  const handleQueueMouseMove = (e) => {
    if (!queueSeries.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * Q_W;
    const ratio = Math.max(0, Math.min(1, (relX - QP_L) / (QP_W || 1)));
    setQueueHoverIdx(Math.round(ratio * (queueSeries.length - 1)));
  };

  const toggleSeries = (key) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  const isQueueAlarm = curWaiting >= (Number(thresholds?.maxQueueWaiters) || 3) && curWaiting > 0;
  const isSlAlarm = curSl < (Number(thresholds?.minServiceLevel) || 80);

  const windowLabel = WINDOW_OPTIONS.find((w) => w.id === windowKey)?.label || "Son 1 saat";
  const effSliceSec = telemetry?.queue_slice_sec || queueSliceSec;
  const effSliceLabel = effSliceSec >= 60 ? `${Math.round(effSliceSec / 60)} dk` : `${effSliceSec} sn`;

  return (
    <div className="space-y-5">
      {/* Top Global Time-Range & Live Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
            <Activity size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black text-slate-800 dark:text-white tracking-tight">
                Canlı Grafik İzleme Merkezi
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                CANLI · 5 sn
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Temsilci yük dağılımı, yüksek çözünürlüklü kuyruk trafiği ve 8 temel çağrı merkezi KPI zaman serisi
              {telemetry?.server_time_tr ? ` · Güncelleme: ${telemetry.server_time_tr}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80">
            {WINDOW_OPTIONS.map((opt) => {
              const active = windowKey === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWindowKey(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    active
                      ? `${bg} text-white shadow-sm`
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => fetchTelemetry(false)}
            disabled={refreshing}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
            title="Grafikleri Şimdi Yenile"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* KATMAN A: ÜST TAM GENİŞLİK — Temsilci & Çağrı Yükü (4 Seri)          */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-black text-slate-800 dark:text-white tracking-tight">
              Temsilci &amp; Çağrı Yükü
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {windowLabel} · {telemetry?.kpi_bucket_sec || 60} sn aralık · Serilere tıklayarak görünürlüğü açıp kapatabilirsiniz
            </p>
          </div>

          {/* Interactive Legend Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {loadSeriesMeta.map((s) => {
              const on = visibleSeries[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    on
                      ? "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      : "bg-transparent border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-600 opacity-55 line-through"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.label}</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white">
                    {s.liveVal}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* SVG Chart Container */}
        <div className="relative w-full select-none">
          {loading && series.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-slate-400">
              Canlı yük grafiği hazırlanıyor...
            </div>
          ) : (
            <>
              <svg
                viewBox={`0 0 ${LOAD_W} ${LOAD_H}`}
                className="w-full h-[240px] md:h-[260px] overflow-visible"
                onMouseMove={handleLoadMouseMove}
                onMouseLeave={() => setLoadHoverIdx(null)}
              >
                <defs>
                  <linearGradient id="wbLoadWaitingGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={waitingHex} stopOpacity="0.34" />
                    <stop offset="100%" stopColor={waitingHex} stopOpacity="0.03" />
                  </linearGradient>
                  <linearGradient id="wbLoadAvailGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={availHex} stopOpacity="0.14" />
                    <stop offset="100%" stopColor={availHex} stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines & Y Labels */}
                {loadYTicks.map((tk) => {
                  const ty = LP_BASE - (tk / (loadYMax || 1)) * LP_H;
                  return (
                    <g key={tk}>
                      <line
                        x1={LP_L}
                        y1={ty}
                        x2={LOAD_W - LP_R}
                        y2={ty}
                        stroke="currentColor"
                        className="text-slate-200 dark:text-slate-800"
                        strokeDasharray="3 4"
                        strokeWidth="1"
                      />
                      <text
                        x={LP_L - 8}
                        y={ty + 3.5}
                        textAnchor="end"
                        className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                      >
                        {tk}
                      </text>
                    </g>
                  );
                })}

                {/* Area Fills */}
                {visibleSeries.available && loadCoordsByKey.available.length > 0 && (
                  <path
                    d={buildAreaPath(loadCoordsByKey.available, LP_BASE)}
                    fill="url(#wbLoadAvailGrad)"
                  />
                )}
                {visibleSeries.waiting && loadCoordsByKey.waiting.length > 0 && (
                  <path
                    d={buildAreaPath(loadCoordsByKey.waiting, LP_BASE)}
                    fill="url(#wbLoadWaitingGrad)"
                  />
                )}

                {/* Series Lines */}
                {loadSeriesMeta.map((s) => {
                  if (!visibleSeries[s.key]) return null;
                  const pts = loadCoordsByKey[s.key];
                  if (!pts || pts.length === 0) return null;
                  return (
                    <path
                      key={s.key}
                      d={buildSmoothPath(pts)}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.key === "waiting" ? "2.4" : "2"}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}

                {/* Hover Crosshair & Active Dots */}
                {loadHoverIdx !== null && series[loadHoverIdx] && (
                  <g>
                    <line
                      x1={loadCoordsByKey.available[loadHoverIdx]?.x || LP_L}
                      y1={LP_T}
                      x2={loadCoordsByKey.available[loadHoverIdx]?.x || LP_L}
                      y2={LP_BASE}
                      stroke="currentColor"
                      className="text-slate-400 dark:text-slate-500"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    {loadSeriesMeta.map((s) => {
                      if (!visibleSeries[s.key]) return null;
                      const pt = loadCoordsByKey[s.key]?.[loadHoverIdx];
                      if (!pt) return null;
                      return (
                        <circle
                          key={s.key}
                          cx={pt.x}
                          cy={pt.y}
                          r="4"
                          fill={s.color}
                          stroke="#ffffff"
                          strokeWidth="1.8"
                        />
                      );
                    })}
                  </g>
                )}

                {/* X Axis Timestamps */}
                {loadXTicks.map((idx) => {
                  const pt = loadCoordsByKey.available[idx];
                  if (!pt) return null;
                  return (
                    <text
                      key={idx}
                      x={pt.x}
                      y={LOAD_H - 10}
                      textAnchor={idx === 0 ? "start" : idx === series.length - 1 ? "end" : "middle"}
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                    >
                      {pt.label}
                    </text>
                  );
                })}
              </svg>

              {/* Floating Hover Tooltip */}
              {loadHoverIdx !== null && series[loadHoverIdx] && (
                <div
                  className="pointer-events-none absolute top-2 z-20 bg-slate-900/95 dark:bg-slate-950/95 text-white border border-slate-700 rounded-xl px-3 py-2 shadow-xl text-[11px] min-w-[190px]"
                  style={{
                    left:
                      loadHoverIdx > series.length * 0.7
                        ? undefined
                        : `${Math.min(72, Math.max(4, (loadHoverIdx / Math.max(1, series.length - 1)) * 88 + 4))}%`,
                    right: loadHoverIdx > series.length * 0.7 ? "18px" : undefined,
                  }}
                >
                  <div className="font-mono font-bold text-slate-300 border-b border-slate-800 pb-1 mb-1.5">
                    Saat: {series[loadHoverIdx].label}
                  </div>
                  <div className="space-y-1">
                    {loadSeriesMeta.map((s) => (
                      <div key={s.key} className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.label}
                        </span>
                        <span className="font-mono font-black text-white">
                          {series[loadHoverIdx][s.key] ?? 0}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* KATMAN B: ORTA TAM GENİŞLİK — Kuyruk Trafiği (Yüksek Çözünürlüklü)   */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-slate-800 dark:text-white tracking-tight">
                Kuyruk Trafiği
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800/70">
                {telemetry?.selected_queue_label || "Tüm Kuyruklar"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {windowLabel} · {effSliceLabel} dilim ·{" "}
              <span className="text-slate-700 dark:text-slate-300 font-semibold">
                Son {effSliceLabel}: {qSummary.last_slice_count || 0}
              </span>{" "}
              ·{" "}
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                Cevaplanan: {qSummary.window_answered || 0}
              </span>{" "}
              ·{" "}
              <span className="text-rose-500 font-semibold">
                Terk: {qSummary.window_abandoned || 0}
              </span>{" "}
              ·{" "}
              <span className="text-slate-500 dark:text-slate-400">
                Zirve: {qSummary.peak_per_slice || 0} çağrı/{effSliceLabel}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Queue Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Kuyruk</span>
              <select
                value={selectedQueue}
                onChange={(e) => setSelectedQueue(e.target.value)}
                className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-1.5 outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                {queueOptions.map((q) => (
                  <option key={q.key} value={q.key}>
                    {q.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Slice Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Dilim</span>
              <select
                value={queueSliceSec}
                onChange={(e) => setQueueSliceSec(Number(e.target.value))}
                className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                {SLICE_OPTIONS.map((sl) => (
                  <option key={sl.val} value={sl.val}>
                    {sl.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Prominent Total Counter (like 1551 in reference screenshot) */}
            <div className="pl-3 border-l border-slate-200 dark:border-slate-800 text-right">
              <div className="text-2xl md:text-3xl font-black font-mono text-slate-900 dark:text-white leading-none">
                <AnimatedMetricText value={qSummary.window_total ?? 0} />
              </div>
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-1">
                {windowLabel} Toplamı
              </div>
            </div>
          </div>
        </div>

        {/* High-Resolution Spike / Bar SVG */}
        <div className="relative w-full select-none">
          <svg
            viewBox={`0 0 ${Q_W} ${Q_H}`}
            className="w-full h-[200px] md:h-[215px] overflow-visible"
            onMouseMove={handleQueueMouseMove}
            onMouseLeave={() => setQueueHoverIdx(null)}
          >
            <defs>
              <linearGradient id="wbQueueBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.45" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y Labels */}
            {qYTicks.map((tk) => {
              const ty = QP_BASE - (tk / (qYMax || 1)) * QP_H;
              return (
                <g key={tk}>
                  <line
                    x1={QP_L}
                    y1={ty}
                    x2={Q_W - QP_R}
                    y2={ty}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={QP_L - 8}
                    y={ty + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                  >
                    {tk}
                  </text>
                </g>
              );
            })}

            {/* Spike Bars */}
            {queueSeries.map((pt, idx) => {
              const n = Math.max(1, queueSeries.length);
              const slotW = QP_W / n;
              const barW = Math.max(1.8, Math.min(14, slotW * 0.72));
              const x = QP_L + idx * slotW + (slotW - barW) / 2;
              const ent = Number(pt.entered || 0);
              const abn = Number(pt.abandoned || 0);
              const bh = ent > 0 ? Math.max(2.5, (Math.min(qYMax, ent) / (qYMax || 1)) * QP_H) : 0;
              const abnH = abn > 0 ? Math.min(bh, (Math.min(qYMax, abn) / (qYMax || 1)) * QP_H) : 0;
              const isHov = queueHoverIdx === idx;

              return (
                <g key={idx}>
                  {isHov && (
                    <rect
                      x={QP_L + idx * slotW}
                      y={QP_T}
                      width={Math.max(slotW, 4)}
                      height={QP_H}
                      fill="currentColor"
                      className="text-blue-500/10"
                    />
                  )}
                  {bh > 0 && (
                    <rect
                      x={x}
                      y={QP_BASE - bh}
                      width={barW}
                      height={bh}
                      rx="1"
                      fill={isHov ? "#38bdf8" : "url(#wbQueueBarGrad)"}
                    />
                  )}
                  {abnH > 0 && (
                    <rect
                      x={x}
                      y={QP_BASE - abnH}
                      width={barW}
                      height={abnH}
                      rx="1"
                      fill="#f43f5e"
                      fillOpacity="0.85"
                    />
                  )}
                </g>
              );
            })}

            {/* X Axis Timestamps */}
            {qXTicks.map((idx) => {
              const pt = queueSeries[idx];
              if (!pt) return null;
              const n = Math.max(1, queueSeries.length);
              const x = QP_L + (idx / Math.max(1, n - 1)) * QP_W;
              return (
                <text
                  key={idx}
                  x={x}
                  y={Q_H - 10}
                  textAnchor={idx === 0 ? "start" : idx === queueSeries.length - 1 ? "end" : "middle"}
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                >
                  {pt.label}
                </text>
              );
            })}
          </svg>

          {/* Floating Tooltip for Queue Traffic */}
          {queueHoverIdx !== null && queueSeries[queueHoverIdx] && (
            <div
              className="pointer-events-none absolute top-2 z-20 bg-slate-900/95 dark:bg-slate-950/95 text-white border border-slate-700 rounded-xl px-3 py-2 shadow-xl text-[11px] min-w-[175px]"
              style={{
                left:
                  queueHoverIdx > queueSeries.length * 0.72
                    ? undefined
                    : `${Math.min(74, Math.max(4, (queueHoverIdx / Math.max(1, queueSeries.length - 1)) * 88 + 4))}%`,
                right: queueHoverIdx > queueSeries.length * 0.72 ? "18px" : undefined,
              }}
            >
              <div className="font-mono font-bold text-slate-300 border-b border-slate-800 pb-1 mb-1.5">
                {queueSeries[queueHoverIdx].label} ({effSliceLabel})
              </div>
              <div className="space-y-1">
                <div className="flex justify-between gap-4">
                  <span className="text-blue-300">Gelen Çağrı</span>
                  <span className="font-mono font-black">{queueSeries[queueHoverIdx].entered}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-emerald-300">Cevaplanan</span>
                  <span className="font-mono font-black">{queueSeries[queueHoverIdx].answered}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-rose-300">Terk</span>
                  <span className="font-mono font-black">{queueSeries[queueHoverIdx].abandoned}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* KATMAN C: ALT 4x2 SİMETRİK GRİD — 8 KPI ZAMAN SERİSİ GRAFİĞİ         */}
      {/* ===================================================================== */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2">
            <Layers size={14} className={text} />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Temel KPI Zaman Serileri (8 Gösterge · {windowLabel})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            Detaylı saat/değer okumak için grafiklerin üzerine gelin
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* 1. SIRADA BEKLEYEN */}
          <KpiChartCard
            title="SIRADA BEKLEYEN"
            valueDisplay={curWaiting}
            unit="Kişi"
            alarm={isQueueAlarm}
            alarmText="Eşik Aşıldı"
            icon={<Users size={15} />}
            colorHex="#f43f5e"
            series={series}
            valueKey="waiting"
            chartType="area"
            thresholdVal={Number(thresholds?.maxQueueWaiters) || 3}
            thresholdLabel={`Eşik ${Number(thresholds?.maxQueueWaiters) || 3}`}
            valueFormatter={(v) => `${v} kişi`}
            gradientId="wbKpiWaiting"
          />

          {/* 2. AI BAŞARILI ÇÖZÜM */}
          <KpiChartCard
            title="AI BAŞARILI ÇÖZÜM"
            valueDisplay={curAiResolved}
            unit="Çağrı"
            badge={`+${series.reduce((a, b) => a + (b.ai_resolved_delta || 0), 0)} dönem`}
            icon={<CheckCircle2 size={15} />}
            colorHex="#8b5cf6"
            series={series}
            valueKey="ai_resolved"
            chartType="area"
            valueFormatter={(v) => `${v} çağrı`}
            gradientId="wbKpiAiSolved"
          />

          {/* 3. SERVİS SEVİYESİ (SL) */}
          <KpiChartCard
            title={`SERVİS SEVİYESİ (SL ≤ ${effectiveSlSeconds} SN)`}
            valueDisplay={`${curSl}%`}
            unit={`Ort. ${curAht}s`}
            alarm={isSlAlarm}
            alarmText={`< %${thresholds?.minServiceLevel || 80}`}
            icon={<Clock size={15} />}
            colorHex="#f59e0b"
            series={series}
            valueKey="service_level"
            chartType="area"
            yMaxFixed={100}
            thresholdVal={Number(thresholds?.minServiceLevel) || 80}
            thresholdLabel={`Hedef %${Number(thresholds?.minServiceLevel) || 80}`}
            valueFormatter={(v) => `%${v}`}
            gradientId="wbKpiSl"
          />

          {/* 4. MÜSAİT TEMSİLCİ */}
          <KpiChartCard
            title="MÜSAİT"
            valueDisplay={curAvailable}
            unit="Temsilci"
            icon={<ShieldCheck size={15} />}
            colorHex={availHex}
            series={series}
            valueKey="available"
            chartType="area"
            valueFormatter={(v) => `${v} temsilci`}
            gradientId="wbKpiAvail"
          />

          {/* 5. MOLADA TEMSİLCİ */}
          <KpiChartCard
            title="MOLADA"
            valueDisplay={curBreak}
            unit="Temsilci"
            icon={<Coffee size={15} />}
            colorHex={breakCardHex}
            series={series}
            valueKey="on_break"
            chartType="area"
            valueFormatter={(v) => `${v} molada`}
            gradientId="wbKpiBreak"
          />

          {/* 6. CEVAPSIZ ÇAĞRI */}
          <KpiChartCard
            title="CEVAPSIZ ÇAĞRI"
            valueDisplay={curMissed}
            unit={curShortAbandoned > 0 ? `(+${curShortAbandoned} kısa terk hariç)` : "Çağrı"}
            badge={`+${series.reduce((a, b) => a + (b.missed_delta || 0), 0)} dönem`}
            icon={<PhoneMissed size={15} />}
            colorHex="#ef4444"
            series={series}
            valueKey="missed_delta"
            chartType="bar"
            valueFormatter={(v) => `+${v} cevapsız`}
            gradientId="wbKpiMissed"
          />

          {/* 7. ORT. KONUŞMA (AHT) */}
          <KpiChartCard
            title="ORT. KONUŞMA (AHT)"
            valueDisplay={`${curAht}s`}
            unit="Süre"
            icon={<Timer size={15} />}
            colorHex="#06b6d4"
            series={series}
            valueKey="avg_hold_time"
            chartType="area"
            valueFormatter={(v) => `${v} sn`}
            gradientId="wbKpiAht"
          />

          {/* 8. BUGÜNKÜ TOPLAM ÇAĞRI */}
          <KpiChartCard
            title="BUGÜNKÜ TOPLAM ÇAĞRI"
            valueDisplay={curTotalCalls}
            unit="Çağrı"
            badge={`+${series.reduce((a, b) => a + (b.total_delta || 0), 0)} dönem`}
            icon={<PhoneIncoming size={15} />}
            colorHex="#3b82f6"
            series={series}
            valueKey="total_calls"
            chartType="area"
            valueFormatter={(v) => `${v} çağrı`}
            gradientId="wbKpiTotal"
          />
        </div>
      </div>
    </div>
  );
}
