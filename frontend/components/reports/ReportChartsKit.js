import React from "react";
import { BarChart2, Table as TableIcon, PieChart } from "lucide-react";
import { useTheme } from "../../utils/theme";
import { AnimatedNumber, AnimatedMetricText } from "../../utils/uiMotion";

/**
 * Unified toolbar icon button matching CDR's Grafik <-> Tablo toggle.
 */
export function ReportChartToggleButton({
  showCharts,
  onToggle,
  titleOn = "Tablo Görünümüne Dön",
  titleOff = "Grafik Görünümü",
  className = "",
}) {
  const { bg, border } = useTheme();
  return (
    <button
      type="button"
      onClick={onToggle}
      title={showCharts ? titleOn : titleOff}
      aria-label={showCharts ? titleOn : titleOff}
      aria-pressed={showCharts}
      className={`h-8 w-8 rounded-xl border transition-all flex items-center justify-center shrink-0 ${
        showCharts
          ? `${bg} text-white ${border} shadow-sm`
          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
      } ${className}`}
    >
      {showCharts ? <TableIcon size={14} /> : <BarChart2 size={14} />}
    </button>
  );
}

/**
 * Safe UTC / ISO date parser matching ReportsPanel behavior.
 */
export function safeParseReportDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();
  if (!s) return null;
  // Handle "YYYY-MM-DD HH:MM:SS" (assume UTC if no timezone suffix and contains space)
  let normalized = s;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    normalized = s.replace(" ", "T") + "Z";
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    normalized = s + "Z";
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    normalized = s + "T12:00:00";
  }
  const d = new Date(normalized);
  if (!isNaN(d.getTime())) return d;
  const fallback = new Date(s);
  return isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Formats seconds into readable Turkish duration string.
 */
export function formatChartDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} sa ${m} dk`;
  if (m > 0) return `${m} dk ${r} sn`;
  return `${r} sn`;
}

/**
 * Builds 24-hour (00:00-23:00) stacked series from rows.
 */
export function buildHourlySeries(rows, getDate, isPrimaryFn = null) {
  const hourly = Array.from({ length: 24 }, (_, h) => ({
    key: String(h),
    hour: h,
    label: `${String(h).padStart(2, "0")}:00`,
    shortLabel: h % 3 === 0 ? String(h).padStart(2, "0") : "",
    total: 0,
    primary: 0,
    secondary: 0,
  }));

  (rows || []).forEach((row) => {
    const dt = safeParseReportDate(getDate(row));
    if (!dt) return;
    const h = dt.getHours();
    if (h < 0 || h > 23) return;
    hourly[h].total += 1;
    if (isPrimaryFn) {
      if (isPrimaryFn(row)) hourly[h].primary += 1;
      else hourly[h].secondary += 1;
    } else {
      hourly[h].primary += 1;
    }
  });

  return hourly;
}

/**
 * Builds daily stacked series (up to last `maxDays` days) from rows.
 */
export function buildDailySeries(rows, getDate, isPrimaryFn = null, maxDays = 14) {
  const map = new Map();
  (rows || []).forEach((row) => {
    const dt = safeParseReportDate(getDate(row));
    if (!dt) return;
    const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    const ddmm = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const entry = map.get(ymd) || {
      key: ymd,
      ymd,
      label: ddmm,
      total: 0,
      primary: 0,
      secondary: 0,
    };
    entry.total += 1;
    if (isPrimaryFn) {
      if (isPrimaryFn(row)) entry.primary += 1;
      else entry.secondary += 1;
    } else {
      entry.primary += 1;
    }
    map.set(ymd, entry);
  });

  return Array.from(map.values())
    .sort((a, b) => a.ymd.localeCompare(b.ymd))
    .slice(-maxDays);
}

/**
 * Standard 2-column responsive grid wrapper for Chart View.
 */
export function ReportChartGrid({ children, embedded = false, className = "" }) {
  if (embedded) {
    return (
      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 aida-stagger-grid aida-panel-enter ${className}`}>
        {children}
      </div>
    );
  }
  return (
    <div
      className={`p-5 overflow-y-auto flex-1 min-h-0 scrollbar-thin bg-slate-50/30 dark:bg-slate-900/10 aida-panel-enter ${className}`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 aida-stagger-grid">{children}</div>
    </div>
  );
}

/**
 * Clean empty state card when chart mode has 0 records.
 */
export function ChartEmptyState({
  title = "Grafik için kayıt bulunamadı",
  subtitle = "Seçili tarih aralığı veya filtrelerde görselleştirilecek veri bulunmuyor.",
}) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 text-center flex flex-col items-center justify-center gap-2 shadow-sm">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
        <PieChart size={22} />
      </div>
      <h4 className="text-sm font-extrabold text-slate-700 dark:text-slate-200">{title}</h4>
      <p className="text-xs text-slate-400 max-w-md">{subtitle}</p>
    </div>
  );
}

function getBadgeClasses(tone, theme) {
  if (tone === "emerald") {
    return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
  }
  if (tone === "rose") {
    return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
  }
  if (tone === "amber") {
    return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  }
  if (tone === "sky") {
    return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
  }
  return `${theme.lightBg} ${theme.text} ${theme.borderLight}`;
}

/**
 * SVG Donut Chart Card with center KPI and right-side percentage bar legend.
 */
export function DonutChartCard({
  title,
  subtitle,
  badge,
  badgeTone = "theme",
  centerValue,
  centerLabel = "Toplam",
  centerColorClass = "text-slate-900 dark:text-white",
  segments = [],
  emptyText = "Dağılım verisi bulunamadı.",
  valueSuffix = "",
}) {
  const theme = useTheme();
  const safeSegments = (segments || []).filter((s) => Number(s.value) >= 0);
  const totalVal = safeSegments.reduce((acc, s) => acc + (Number(s.value) || 0), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const arcs = safeSegments
    .filter((s) => (Number(s.value) || 0) > 0)
    .map((s) => {
      const ratio = totalVal > 0 ? (Number(s.value) || 0) / totalVal : 0;
      const length = ratio * circumference;
      const arc = { ...s, length, offset, circumference, radius };
      offset += length;
      return arc;
    });

  const displayCenter = centerValue !== undefined ? centerValue : totalVal;
  const isNumericCenter = typeof displayCenter === "number" && !Number.isNaN(displayCenter);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            {title}
          </h4>
          {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {badge && (
          <span
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border shrink-0 ${getBadgeClasses(
              badgeTone,
              theme
            )}`}
          >
            <AnimatedMetricText value={badge} />
          </span>
        )}
      </div>

      {totalVal <= 0 ? (
        <div className="h-36 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
              <circle
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="16"
                className="text-slate-100 dark:text-slate-800"
              />
              {arcs.map((arc) => (
                <circle
                  key={arc.label}
                  cx="66"
                  cy="66"
                  r={arc.radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="16"
                  strokeDasharray={`${arc.length} ${arc.circumference}`}
                  strokeDashoffset={-arc.offset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
              <span className={`text-xl font-black leading-none ${centerColorClass}`}>
                {isNumericCenter ? (
                  <AnimatedNumber value={displayCenter} />
                ) : (
                  <AnimatedMetricText value={String(displayCenter)} />
                )}
              </span>
              <span className="text-[10px] font-bold text-slate-400 mt-1 truncate max-w-full">{centerLabel}</span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2.5">
            {safeSegments.map((seg) => {
              const val = Number(seg.value) || 0;
              const pct = totalVal > 0 ? Math.round((val / totalVal) * 100) : 0;
              return (
                <div key={seg.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 min-w-0 truncate">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dot || ""}`}
                        style={!seg.dot ? { backgroundColor: seg.color } : undefined}
                      />
                      <span className="truncate">{seg.label}</span>
                    </span>
                    <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
                      <AnimatedMetricText value={`${seg.displayValue ?? val}${valueSuffix}`} />{" "}
                      <span className="text-[11px] text-slate-400 font-semibold">(%{pct})</span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${seg.dot || ""}`}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: !seg.dot ? seg.color : undefined,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Vertical Stacked/Single Bar Chart Card (hourly 00-23, daily trend, or category bars).
 */
export function VerticalBarTrendCard({
  title,
  subtitle,
  badge,
  badgeTone = "theme",
  legend = [],
  items = [],
  compact = false,
  primaryBarClass = null,
  secondaryBarClass = "bg-rose-500/85",
  emptyText = "Grafik verisi bulunamadı.",
  showValueLabels = !compact,
  formatTooltip = null,
  className = "",
}) {
  const theme = useTheme();
  const safeItems = items || [];
  const hasAny = safeItems.some((it) => (Number(it.total) || 0) > 0);
  const maxVal = Math.max(1, ...safeItems.map((it) => Number(it.total) || 0));
  const primaryCls = primaryBarClass || theme.bg;

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            {title}
          </h4>
          {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-bold">
          {legend.map((lg) => (
            <span key={lg.label} className={`inline-flex items-center gap-1 ${lg.textClass || "text-slate-500"}`}>
              <span className={`w-2 h-2 rounded-full ${lg.dotClass || theme.bg}`} />
              {lg.label}
            </span>
          ))}
          {badge && (
            <span
              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${getBadgeClasses(
                badgeTone,
                theme
              )}`}
            >
              <AnimatedMetricText value={badge} />
            </span>
          )}
        </div>
      </div>

      {!hasAny ? (
        <div className="h-44 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>
      ) : (
        <div className={`h-44 flex items-end ${compact ? "gap-1" : "gap-2"} pt-4`}>
          {safeItems.map((it) => {
            const total = Number(it.total) || 0;
            const primary = it.primary !== undefined ? Number(it.primary) || 0 : total;
            const secondary = it.secondary !== undefined ? Number(it.secondary) || 0 : Math.max(0, total - primary);
            const heightPct = total > 0 ? Math.max(compact ? 8 : 10, Math.round((total / maxVal) * 100)) : 0;
            const primaryShare = total > 0 ? Math.round((primary / total) * 100) : 100;
            const tip =
              it.tooltip ||
              (formatTooltip
                ? formatTooltip(it)
                : secondary > 0
                ? `${it.label} — Toplam: ${total} (${primary} / ${secondary})`
                : `${it.label} — ${it.displayTotal ?? total}`);

            return (
              <div
                key={it.key ?? it.label}
                className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1.5 group"
                title={tip}
              >
                {showValueLabels && (
                  <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 tabular-nums truncate max-w-full">
                    {total > 0 ? it.displayTotal ?? total : ""}
                  </span>
                )}
                <div className="w-full flex-1 flex items-end justify-center">
                  {total > 0 ? (
                    <div
                      className={`w-full ${
                        compact ? "max-w-[16px] rounded-t-md" : "max-w-[34px] rounded-t-lg shadow-xs"
                      } overflow-hidden flex flex-col justify-end ${
                        secondary > 0 ? secondaryBarClass : "bg-transparent"
                      } aida-chart-bar-y transition-opacity group-hover:opacity-100 opacity-90`}
                      style={{ height: `${heightPct}%` }}
                    >
                      <div
                        className={`w-full ${it.barColorClass || primaryCls}`}
                        style={{ height: `${primaryShare}%` }}
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-full ${
                        compact ? "max-w-[16px]" : "max-w-[34px]"
                      } h-[2px] rounded-full bg-slate-200 dark:bg-slate-800`}
                    />
                  )}
                </div>
                <span
                  className={`${
                    compact ? "text-[9px]" : "text-[10px]"
                  } font-bold text-slate-400 tabular-nums whitespace-nowrap truncate max-w-full`}
                >
                  {compact ? it.shortLabel ?? it.label : it.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Horizontal Ranked Comparison Card (Top Extensions, Trunks, DIDs, Groups, Callers).
 */
export function HorizontalRankCard({
  title,
  subtitle,
  badge,
  badgeTone = "theme",
  items = [],
  emptyText = "Sıralama verisi bulunamadı.",
  primaryBarClass = null,
  secondaryBarClass = "bg-rose-400/80",
  className = "",
}) {
  const theme = useTheme();
  const safeItems = (items || []).slice(0, 8);
  const maxVal = Math.max(1, ...safeItems.map((it) => Number(it.value) || 0));
  const primaryCls = primaryBarClass || theme.bg;

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            {title}
          </h4>
          {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {badge && (
          <span
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border shrink-0 ${getBadgeClasses(
              badgeTone,
              theme
            )}`}
          >
            <AnimatedMetricText value={badge} />
          </span>
        )}
      </div>

      {safeItems.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>
      ) : (
        <div className="space-y-3 my-auto">
          {safeItems.map((it) => {
            const val = Number(it.value) || 0;
            const totalW =
              it.pctOverride !== undefined
                ? Math.min(100, Math.max(val > 0 ? 4 : 0, Math.round(it.pctOverride)))
                : val > 0
                ? Math.max(6, Math.round((val / maxVal) * 100))
                : 0;
            const hasSplit = it.primaryValue !== undefined && val > 0;
            const primaryShare = hasSplit ? Math.min(100, Math.max(0, Math.round((it.primaryValue / val) * 100))) : 100;

            return (
              <div key={it.key ?? it.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate" title={it.label}>
                    {it.label}
                  </span>
                  <span className="font-extrabold text-slate-800 dark:text-slate-100 shrink-0 tabular-nums">
                    <AnimatedMetricText value={it.valueText ?? val} />
                    {it.subText && (
                      <span
                        className={`text-[11px] font-semibold ml-1 ${
                          it.subTextClass || "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {it.subText}
                      </span>
                    )}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  {hasSplit ? (
                    <div
                      className={`h-full rounded-full ${it.secondaryBarClass || secondaryBarClass} overflow-hidden flex aida-chart-bar-x`}
                      style={{ width: `${totalW}%` }}
                    >
                      <div className={`h-full ${it.barColorClass || primaryCls}`} style={{ width: `${primaryShare}%` }} />
                    </div>
                  ) : (
                    <div
                      className={`h-full rounded-full ${it.barColorClass || primaryCls} aida-chart-bar-x`}
                      style={{ width: `${totalW}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Distribution Buckets Card (Talk Duration, Wait Time, MOS Bands, Speed Tiers).
 */
export function BucketDistributionCard({
  title,
  subtitle,
  badge,
  badgeTone = "theme",
  buckets = [],
  totalOverride = null,
  emptyText = "Dağılım verisi bulunamadı.",
  className = "",
}) {
  const theme = useTheme();
  const safeBuckets = buckets || [];
  const computedTotal = safeBuckets.reduce((s, b) => s + (Number(b.count) || 0), 0);
  const total = totalOverride !== null ? Number(totalOverride) || 0 : computedTotal;
  const maxBucket = Math.max(1, ...safeBuckets.map((b) => Number(b.count) || 0));

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            {title}
          </h4>
          {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {badge && (
          <span
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border shrink-0 ${getBadgeClasses(
              badgeTone,
              theme
            )}`}
          >
            <AnimatedMetricText value={badge} />
          </span>
        )}
      </div>

      {computedTotal <= 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>
      ) : (
        <div className="space-y-3 my-auto">
          {safeBuckets.map((b) => {
            const cnt = Number(b.count) || 0;
            const widthPct = cnt > 0 ? Math.max(4, Math.round((cnt / maxBucket) * 100)) : 0;
            const sharePct = total > 0 ? Math.round((cnt / total) * 100) : 0;
            return (
              <div key={b.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{b.label}</span>
                  <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
                    <AnimatedMetricText value={b.displayValue ?? cnt} />{" "}
                    <span className="text-[11px] text-slate-400 font-semibold">(%{sharePct})</span>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${b.color || theme.bg} aida-chart-bar-x`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
