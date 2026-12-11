import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  BellRing,
  Download,
  RefreshCw,
  Trophy,
  AlertTriangle,
  Zap,
  Hash,
  PhoneIncoming,
  Smartphone,
  Filter,
  Search,
  X,
  CheckCircle,
  Clock,
  Calendar
} from "lucide-react";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { useTheme } from "../../utils/theme";
import * as XLSX from "../../utils/excelHelper";
import TablePagination from "../ui/TablePagination";
import TableColumnGearButton from "../common/TableColumnGearButton";
import DateTimePickerInput from "../common/DateTimePickerInput";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";
import {
  ReportChartToggleButton,
  ReportChartGrid,
  DonutChartCard,
  VerticalBarTrendCard,
  HorizontalRankCard,
  ChartEmptyState,
  buildDailySeries,
} from "../reports/ReportChartsKit";

const STATUS_META = {
  queued: { label: "Sırada", cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700" },
  dialing: { label: "Aranıyor...", cls: "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30" },
  ringing: { label: "Çalıyor", cls: "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30" },
  answered: { label: "Açtı", cls: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30" },
  dtmf_received: { label: "Tuşlama Yaptı", cls: "bg-emerald-100 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40" },
  no_answer: { label: "Açmadı", cls: "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30" },
  busy: { label: "Meşgul", cls: "bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30" },
  failed: { label: "Başarısız", cls: "bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800" },
  cancelled: { label: "Durduruldu", cls: "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700" }
};

function formatLocalYmd(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(ymd) {
  const s = String(ymd || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const [y, m, d] = s.split("-");
  return `${d}.${m}.${y}`;
}

function getDefaultDates() {
  const today = formatLocalYmd(new Date());
  return { start: today, end: today };
}

export default function EmergencyAlertReportPanel({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);
  const panelRef = useRef(null);

  const [profiles, setProfiles] = useState([]);
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Active filter values
  const [repStartDate, setRepStartDate] = useState(() => getDefaultDates().start);
  const [repEndDate, setRepEndDate] = useState(() => getDefaultDates().end);
  const [repProfileId, setRepProfileId] = useState("");
  const [repTargetType, setRepTargetType] = useState("all");

  // Filter popup modal draft values
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState("");
  const [draftEndDate, setDraftEndDate] = useState("");
  const [draftProfileId, setDraftProfileId] = useState("");
  const [draftTargetType, setDraftTargetType] = useState("all");

  // Run detail modal (opened via magnifying glass icon)
  const [detailRun, setDetailRun] = useState(null);
  const [detailTab, setDetailTab] = useState("summary"); // summary | attempts

  // Pagination for Past Notification Sessions table
  const [runsPage, setRunsPage] = useState(1);
  const [runsPageSize, setRunsPageSize] = useState(10);
  const [showCharts, setShowCharts] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/profiles`);
        if (res.ok && active) {
          const list = await res.json();
          if (Array.isArray(list)) setProfiles(list);
        }
      } catch (e) {
        console.error("[EmergencyAlertReport] Profile load error:", e);
      }
    })();
    return () => {
      active = false;
    };
  }, [API_BASE]);

  const fetchReports = useCallback(async () => {
    setReportLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: repStartDate,
        end_date: repEndDate,
        target_type: repTargetType
      });
      if (repProfileId) qs.set("profile_id", repProfileId);
      const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/reports?${qs.toString()}`);
      if (res.ok) {
        setReportData(await res.json());
      }
    } catch (e) {
      console.error("[EmergencyAlertReport] Report error:", e);
    } finally {
      setReportLoading(false);
    }
  }, [API_BASE, repStartDate, repEndDate, repProfileId, repTargetType]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    setRunsPage(1);
  }, [repStartDate, repEndDate, repProfileId, repTargetType]);

  const filteredRuns = useMemo(() => {
    const rawRuns = Array.isArray(reportData?.runs) ? reportData.runs : [];
    const sDate = String(repStartDate || "").slice(0, 10);
    const eDate = String(repEndDate || "").slice(0, 10);
    return rawRuns.filter((run) => {
      const runYmd = String(run?.started_at || "").trim().slice(0, 10);
      if (runYmd && /^\d{4}-\d{2}-\d{2}$/.test(runYmd)) {
        if (sDate && runYmd < sDate) return false;
        if (eDate && runYmd > eDate) return false;
      }
      if (repProfileId && String(run?.profile_id || "") !== String(repProfileId)) {
        return false;
      }
      return true;
    });
  }, [reportData, repStartDate, repEndDate, repProfileId]);

  const paginatedRuns = useMemo(() => {
    const startIdx = (runsPage - 1) * runsPageSize;
    return filteredRuns.slice(startIdx, startIdx + runsPageSize);
  }, [filteredRuns, runsPage, runsPageSize]);

  const selectedDateRangeLabel =
    repStartDate && repEndDate && repStartDate !== repEndDate
      ? `${formatDisplayDate(repStartDate)} — ${formatDisplayDate(repEndDate)}`
      : formatDisplayDate(repStartDate || repEndDate);

  const defaultDates = getDefaultDates();
  const isCustomDateRange = repStartDate !== defaultDates.start || repEndDate !== defaultDates.end;
  const hasActiveFilter = isCustomDateRange || Boolean(repProfileId) || repTargetType !== "all";

  const openFilterModal = () => {
    setDraftStartDate(repStartDate);
    setDraftEndDate(repEndDate);
    setDraftProfileId(repProfileId);
    setDraftTargetType(repTargetType);
    setIsFilterOpen(true);
  };

  const applyFilters = (e) => {
    e.preventDefault();
    const def = getDefaultDates();
    let s = draftStartDate || def.start;
    let en = draftEndDate || def.end;
    if (s && en && s > en) {
      const tmp = s;
      s = en;
      en = tmp;
    }
    setRepStartDate(s);
    setRepEndDate(en);
    setRepProfileId(draftProfileId);
    setRepTargetType(draftTargetType);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    const def = getDefaultDates();
    setRepStartDate(def.start);
    setRepEndDate(def.end);
    setRepProfileId("");
    setRepTargetType("all");
    setDraftStartDate(def.start);
    setDraftEndDate(def.end);
    setDraftProfileId("");
    setDraftTargetType("all");
    setIsFilterOpen(false);
  };

  const setQuickRange = (days) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);
    setDraftStartDate(formatLocalYmd(start));
    setDraftEndDate(formatLocalYmd(end));
  };

  const exportReportCsv = () => {
    if (!reportData || !Array.isArray(reportData.recipient_stats)) return;
    const headers = ["Ad", "Numara", "Tur", "Toplam Bildirim", "Toplam Deneme", "Actigi", "Acmadigi", "Basari %", "Ort Calma (sn)", "En Sik Tuslama"];
    const csvLines = [
      headers.join(";"),
      ...reportData.recipient_stats.map((r) => [
        `"${String(r.target_name || "").replace(/"/g, '""')}"`,
        r.target_number,
        r.target_type === "internal" ? "Dahili" : "GSM",
        r.total_calls,
        r.total_attempts,
        r.answered_calls,
        r.missed_calls,
        r.answer_rate,
        r.avg_ring_sec ?? "-",
        `"${r.top_dtmf || "-"}"`
      ].join(";"))
    ];
    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `acil-durum-bildirim-raporu-${repStartDate}_${repEndDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getTriggerSourceLabel = (src) => {
    if (src === "web_panel") return "Web Panel";
    if (src === "did_inbound") return "DID Yönlendirme";
    return "Dahili Arama";
  };

  const getRunStatusBadge = (st) => {
    if (st === "running") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
          Aktif
        </span>
      );
    }
    if (st === "stopped") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          Durduruldu
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
        Tamamlandı
      </span>
    );
  };

  useStageRevealObserver(panelRef, `emergency-alert-${showCharts ? "charts" : "table"}-${reportLoading ? "loading" : "ready"}`);

  return (
    <div ref={panelRef} className="w-full space-y-5 aida-panel-enter">
      {/* Header & Top-Right Filter Button (Matches RingGroupReportPanel / CDR Reports) */}
      <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} flex items-center justify-center border ${borderLight}`}>
              <BellRing size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Acil Durum Bildirim &amp; En&apos;ler Raporu
              </h2>
              <p className="text-xs text-slate-500">
                Her tetiklenen bildirim ayrı çağrı oturumu olarak kaydedilir; alıcı açma/açmama, tekrar deneme ve tuşlama analitiği.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ReportChartToggleButton
              showCharts={showCharts}
              onToggle={() => setShowCharts((prev) => !prev)}
              titleOff="Acil Durum Bildirim Grafik Görünümü"
            />
            {!showCharts && (
              <TableColumnGearButton
                containerRef={panelRef}
                storageKey="emergency_alert_report"
                refreshKey={`${Boolean(reportData)}_${reportLoading}`}
              />
            )}
            <button
              type="button"
              onClick={fetchReports}
              title="Raporu Yenile"
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <RefreshCw size={14} className={reportLoading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={exportReportCsv}
              disabled={!reportData?.recipient_stats?.length}
              title="CSV İndir"
              className="h-8 w-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-40"
            >
              <Download size={14} />
            </button>
            <button
              type="button"
              onClick={openFilterModal}
              title="Filtrele"
              className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 ${
                hasActiveFilter
                  ? `${bg} ${hover} text-white ${border} shadow-sm`
                  : `${lightBg} ${text} ${borderLight} ${hover} hover:text-white`
              }`}
            >
              <Filter size={14} />
            </button>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
            <span className={`uppercase tracking-wider text-[10px] font-extrabold mr-1 ${text}`}>
              Aktif Filtreler:
            </span>
            {isCustomDateRange && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                <Calendar size={11} />
                Tarih: {selectedDateRangeLabel}
              </span>
            )}
            {repProfileId && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Bildirim: {profiles.find((p) => String(p.id) === String(repProfileId))?.name || repProfileId}
              </span>
            )}
            {repTargetType !== "all" && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Hedef: {repTargetType === "gsm" ? "Sadece GSM" : "Sadece Dahili"}
              </span>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Filtreleri Temizle
            </button>
          </div>
        )}
      </div>

      {reportLoading ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-center">
          <div className={`animate-spin rounded-full h-7 w-7 border-b-2 ${border}`} />
        </div>
      ) : !reportData ? null : showCharts ? (
        (() => {
          const totalTargets = filteredRuns.reduce((s, r) => s + (Number(r.total_targets) || 0), 0);
          const totalAnswered = filteredRuns.reduce((s, r) => s + (Number(r.answered_count) || 0), 0);
          const totalMissed = filteredRuns.reduce((s, r) => s + (Number(r.missed_count) || 0), 0);
          const totalDtmf = filteredRuns.reduce((s, r) => s + (Number(r.dtmf_count) || 0), 0);
          const ansPct = totalTargets > 0 ? Math.round((totalAnswered / totalTargets) * 100) : 0;

          if (filteredRuns.length === 0 && (reportData.recipient_stats || []).length === 0) {
            return <ChartEmptyState />;
          }

          const byProfileMap = new Map();
          filteredRuns.forEach((run) => {
            const k = run.profile_name || `Profil #${run.profile_extension || run.id}`;
            const cur = byProfileMap.get(k) || { name: k, runs: 0, targets: 0, answered: 0 };
            cur.runs += 1;
            cur.targets += Number(run.total_targets) || 0;
            cur.answered += Number(run.answered_count) || 0;
            byProfileMap.set(k, cur);
          });
          const profileItems = Array.from(byProfileMap.values()).sort((a, b) => b.targets - a.targets);
          const dailyRuns = buildDailySeries(filteredRuns, (r) => r.started_at);
          const recipientRanked = [...(reportData.recipient_stats || [])]
            .sort((a, b) => (Number(b.total_calls) || 0) - (Number(a.total_calls) || 0))
            .slice(0, 8);

          return (
            <ReportChartGrid embedded>
              <DonutChartCard
                title="Acil Bildirim Yanıt Dağılımı"
                subtitle="Tüm oturumlardaki hedeflerin açma ve açmama oranları"
                badge={`Tuşlama: ${totalDtmf}`}
                badgeTone="emerald"
                centerValue={`%${ansPct}`}
                centerLabel="Açma Oranı"
                centerColorClass="text-emerald-600 dark:text-emerald-400"
                segments={[
                  { label: "Çağrıyı Açanlar", value: totalAnswered, color: "#10b981", dot: "bg-emerald-500" },
                  { label: "Açmayan / Ulaşılamayan", value: totalMissed, color: "#f43f5e", dot: "bg-rose-500" },
                ]}
              />
              <VerticalBarTrendCard
                title="Günlük Bildirim Oturum Trendi"
                subtitle="Seçili aralıkta gün bazlı tetiklenen acil bildirim sayısı"
                badge={`${filteredRuns.length} Oturum`}
                items={dailyRuns}
                formatTooltip={(d) => `${d.label} — ${d.total} bildirim oturumu`}
              />
              <HorizontalRankCard
                title="Profil Bazlı Bildirim Hacmi"
                subtitle="Bildirim profillerine göre toplam hedef ve açma başarısı"
                badge={`${profileItems.length} Profil`}
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-400/85"
                items={profileItems.slice(0, 8).map((p) => ({
                  key: p.name,
                  label: p.name,
                  value: p.targets,
                  primaryValue: p.answered,
                  valueText: `${p.targets} hedef`,
                  subText: `(${p.runs} oturum • %${p.targets > 0 ? Math.round((p.answered / p.targets) * 100) : 0})`,
                }))}
              />
              <HorizontalRankCard
                title="Alıcı Bazlı Ulaşım Performansı (İlk 8)"
                subtitle="En çok aranan alıcıların açma / açmama dağılımı"
                badge={`${(reportData.recipient_stats || []).length} Alıcı`}
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-400/85"
                items={recipientRanked.map((r) => ({
                  key: `${r.target_type}:${r.target_number}`,
                  label: `${r.target_name || r.target_number} (${r.target_type === "internal" ? "Dahili" : "GSM"})`,
                  value: Number(r.total_calls) || 0,
                  primaryValue: Number(r.answered_calls) || 0,
                  valueText: `${r.answered_calls || 0}/${r.total_calls || 0}`,
                  subText: `(%${r.answer_rate || 0})`,
                }))}
              />
            </ReportChartGrid>
          );
        })()
      ) : (
        <>
          {/* CDR-Style Past Notification Sessions Table with Magnifying Glass Detail Modal */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                  Geçmiş Bildirim Oturumları ({filteredRuns.length})
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${lightBg} ${text} ${borderLight}`}>
                  <Calendar size={10} />
                  {selectedDateRangeLabel}
                </span>
              </div>
              <span className="text-[10px] font-semibold text-slate-400">
                Oturum içi açan/açmayan, tekrar deneme ve tuşlama detayları için büyüteç simgesine tıklayın
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                  <tr>
                    <th className="px-4 py-2.5">Oturum</th>
                    <th className="px-4 py-2.5">Tarih / Saat</th>
                    <th className="px-4 py-2.5">Bildirim</th>
                    <th className="px-4 py-2.5">Başlatan / Kaynak</th>
                    <th className="px-4 py-2.5 text-center">Hedef</th>
                    <th className="px-4 py-2.5 text-center">Açan</th>
                    <th className="px-4 py-2.5 text-center">Açmayan</th>
                    <th className="px-4 py-2.5 text-center">Tuşlama</th>
                    <th className="px-4 py-2.5">Durum</th>
                    <th className="px-4 py-2.5 text-center">Detay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRuns.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-slate-400 italic">
                        Seçili tarih aralığında ({selectedDateRangeLabel}) bildirim oturumu bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    paginatedRuns.map((run) => (
                      <tr key={run.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-lg font-mono text-[11px] font-black border ${lightBg} ${text} ${borderLight}`}>
                            #{run.id}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {run.started_at}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-black text-slate-500">[{run.profile_extension}]</span>
                            <span className="font-bold text-slate-800 dark:text-white">{run.profile_name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{run.triggered_by}</div>
                          <div className="text-[10px] text-slate-400">{getTriggerSourceLabel(run.trigger_source)}</div>
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-700 dark:text-slate-200">
                          {run.total_targets}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                          {run.answered_count}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono font-extrabold text-rose-600 dark:text-rose-400">
                          {run.missed_count}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono font-extrabold">
                          <span className={text}>{run.dtmf_count}</span>
                        </td>
                        <td className="px-4 py-2.5">{getRunStatusBadge(run.status)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailRun(run);
                              setDetailTab("summary");
                            }}
                            title="Oturum çağrı ve tuşlama detaylarını incele"
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border ${borderLight} ${lightBg} ${text} hover:opacity-85 transition cursor-pointer`}
                          >
                            <Search size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={runsPage}
              totalItems={filteredRuns.length}
              pageSize={runsPageSize}
              onPageChange={setRunsPage}
              onPageSizeChange={(nextSize) => {
                setRunsPageSize(nextSize);
                setRunsPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="oturum"
            />
          </div>

          {/* "EN'LER" TOP RANKING CARDS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* En Çok Çağrıyı Açanlar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/50 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <Trophy size={15} /> En Çok Çağrıyı Açanlar
                </span>
                <span className="text-[10px] font-bold text-slate-400">Top 5</span>
              </div>
              {(reportData.rankings?.top_answered || []).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-4 text-center">Henüz kayıt yok</div>
              ) : (
                <div className="space-y-2">
                  {reportData.rankings.top_answered.map((r, i) => (
                    <div key={r.target_number} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{r.target_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.target_number}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-black font-mono text-emerald-700 dark:text-emerald-300"><AnimatedMetricText value={`${r.answered_calls || 0} açtı`} /></div>
                        <div className="text-[10px] text-slate-400"><AnimatedMetricText value={`%${r.answer_rate || 0}`} /></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* En Çok Çağrıyı Açmayanlar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/50 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle size={15} /> En Çok Çağrıyı Açmayanlar
                </span>
                <span className="text-[10px] font-bold text-slate-400">Top 5</span>
              </div>
              {(reportData.rankings?.top_missed || []).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-4 text-center">Henüz cevapsız kayıt yok</div>
              ) : (
                <div className="space-y-2">
                  {reportData.rankings.top_missed.map((r, i) => (
                    <div key={r.target_number} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{r.target_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.target_number}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-black font-mono text-rose-700 dark:text-rose-300"><AnimatedMetricText value={`${r.missed_calls || 0} açmadı`} /></div>
                        <div className="text-[10px] text-slate-400"><AnimatedMetricText value={`${r.answered_calls || 0}/${r.total_calls || 0} açtı`} /></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* En Hızlı Yanıt Verenler */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-extrabold ${text} flex items-center gap-1.5`}>
                  <Zap size={15} /> En Hızlı Yanıt Verenler
                </span>
                <span className="text-[10px] font-bold text-slate-400">Ort. Çalma</span>
              </div>
              {(reportData.rankings?.fastest_responders || []).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-4 text-center">Henüz süre verisi yok</div>
              ) : (
                <div className="space-y-2">
                  {reportData.rankings.fastest_responders.map((r, i) => (
                    <div key={r.target_number} className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${lightBg} ${borderLight}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-5 h-5 rounded-full ${bg} text-white text-[10px] font-black flex items-center justify-center shrink-0`}>
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{r.target_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.target_number}</div>
                        </div>
                      </div>
                      <span className={`text-xs font-black font-mono ${text}`}><AnimatedMetricText value={`${r.avg_ring_sec || 0} sn`} /></span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Per-Number (GSM & Internal) Breakdown Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-extrabold text-slate-800 dark:text-white">
              Numara Bazlı Açma / Açmama ve Tuşlama Performansı
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                  <tr>
                    <th className="px-4 py-2.5">Kişi</th>
                    <th className="px-4 py-2.5">Numara</th>
                    <th className="px-4 py-2.5">Tür</th>
                    <th className="px-4 py-2.5">Toplam Bildirim</th>
                    <th className="px-4 py-2.5">Açtığı</th>
                    <th className="px-4 py-2.5">Açmadığı</th>
                    <th className="px-4 py-2.5">Başarı %</th>
                    <th className="px-4 py-2.5">En Sık Tuşlama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(reportData.recipient_stats || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400 italic">Seçili aralıkta kayıt bulunamadı.</td>
                    </tr>
                  ) : (
                    reportData.recipient_stats.map((r) => (
                      <tr key={`${r.target_type}:${r.target_number}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-white">{r.target_name}</td>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-600 dark:text-slate-300">{r.target_number}</td>
                        <td className="px-4 py-2.5">{r.target_type === "internal" ? "Dahili" : "GSM"}</td>
                        <td className="px-4 py-2.5 font-mono font-bold">{r.total_calls} <span className="text-[10px] text-slate-400">({r.total_attempts} deneme)</span></td>
                        <td className="px-4 py-2.5 font-mono font-extrabold text-emerald-600 dark:text-emerald-400">{r.answered_calls}</td>
                        <td className="px-4 py-2.5 font-mono font-extrabold text-rose-600 dark:text-rose-400">{r.missed_calls}</td>
                        <td className="px-4 py-2.5 font-mono font-bold">%{r.answer_rate}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{r.top_dtmf || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ==================== FILTER POPUP MODAL ==================== */}
      {isFilterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                  <Filter size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-white">Rapor Filtreleme</h3>
                  <p className="text-[11px] text-slate-400">Tarih aralığı, bildirim profili ve hedef türü seçin.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={applyFilters} className="p-6 space-y-4">
              {/* Quick Date Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "Bugün", days: 0 },
                  { label: "Son 7 Gün", days: 7 },
                  { label: "Son 30 Gün", days: 30 }
                ].map((pr) => {
                  const pEnd = formatLocalYmd(new Date());
                  const pStartDate = new Date();
                  pStartDate.setDate(pStartDate.getDate() - pr.days);
                  const pStart = formatLocalYmd(pStartDate);
                  const isActivePreset = draftStartDate === pStart && draftEndDate === pEnd;
                  return (
                    <button
                      key={pr.label}
                      type="button"
                      onClick={() => setQuickRange(pr.days)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        isActivePreset
                          ? `${bg} ${border} text-white shadow-sm`
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {pr.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/60 dark:bg-slate-950/30 p-3 rounded-2xl border border-slate-100 dark:border-slate-800/60">
                <DateTimePickerInput
                  label="Başlangıç Tarihi"
                  dateValue={draftStartDate}
                  timeValue="00:00"
                  defaultTime="00:00"
                  onDateChange={(newDate) => {
                    setDraftStartDate(newDate);
                    if (draftEndDate && newDate > draftEndDate) {
                      setDraftEndDate(newDate);
                    }
                  }}
                  onTimeChange={() => {}}
                  placeholder="Başlangıç"
                  allowClear={false}
                />
                <DateTimePickerInput
                  label="Bitiş Tarihi"
                  dateValue={draftEndDate}
                  timeValue="23:59"
                  defaultTime="23:59"
                  onDateChange={(newDate) => {
                    setDraftEndDate(newDate);
                    if (draftStartDate && newDate < draftStartDate) {
                      setDraftStartDate(newDate);
                    }
                  }}
                  onTimeChange={() => {}}
                  placeholder="Bitiş"
                  allowClear={false}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase text-slate-500">Bildirim Profili</label>
                <select
                  value={draftProfileId}
                  onChange={(e) => setDraftProfileId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
                >
                  <option value="">Tüm Bildirimler</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      [{p.extension}] {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase text-slate-500">Hedef Türü</label>
                <select
                  value={draftTargetType}
                  onChange={(e) => setDraftTargetType(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
                >
                  <option value="all">Tümü (GSM + Dahili)</option>
                  <option value="gsm">Sadece GSM Numaraları</option>
                  <option value="internal">Sadece Dahili Numaralar</option>
                </select>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  Filtreleri Sıfırla
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} shadow-sm cursor-pointer`}
                  >
                    <CheckCircle size={13} />
                    <span>Uygula</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== RUN DETAIL POPUP MODAL (MAGNIFYING GLASS) ==================== */}
      {detailRun && (() => {
        const summaryRows =
          Array.isArray(detailRun.targets) && detailRun.targets.length > 0
            ? detailRun.targets
            : (detailRun.attempts || []);
        const allAttempts = Array.isArray(detailRun.attempts) ? detailRun.attempts : summaryRows;
        const activeDetailRows = detailTab === "summary" ? summaryRows : allAttempts;
        const handleExportEmergencyDetailExcel = () => {
          if (!activeDetailRows.length) return;
          const rows = activeDetailRows.map((t) => {
            const m = STATUS_META[t.status] || STATUS_META.queued;
            return {
              "Oturum ID": detailRun.id,
              "Profil": `[${detailRun.profile_extension}] ${detailRun.profile_name || ""}`.trim(),
              "Alıcı": t.target_name || "-",
              "Numara": t.target_number || "-",
              "Tür": t.target_type === "internal" ? "Dahili" : "GSM",
              "Deneme No": Number(t.attempt_no || 1),
              "Durum": m.label,
              "Tuşlama (DTMF)": t.dtmf_digit ? `${t.dtmf_digit}${t.dtmf_label ? ` - ${t.dtmf_label}` : ""}` : "-",
              "Konuşma (sn)": Number(t.talk_duration_sec || 0),
              "Çalma (sn)": Number(t.ring_duration_sec || 0),
              "Başlangıç": t.started_at || detailRun.started_at || "-",
            };
          });
          const wb = XLSX.utils.book_new();
          const ws = XLSX.utils.json_to_sheet(rows);
          XLSX.utils.book_append_sheet(wb, ws, detailTab === "summary" ? "Alici_Sonuclari" : "Tum_Denemeler");
          XLSX.writeFile(
            wb,
            `Acil_Durum_Oturum_${detailRun.id}_${detailTab === "summary" ? "Alici_Sonuclari" : "Tum_Denemeler"}.xlsx`
          );
        };
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2.5 rounded-xl text-white shrink-0 ${bg}`}>
                    <BellRing size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-lg font-mono text-[11px] font-black border ${lightBg} ${text} ${borderLight}`}>
                        Oturum #{detailRun.id}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-800 dark:text-white truncate">
                        [{detailRun.profile_extension}] {detailRun.profile_name}
                      </h3>
                      {getRunStatusBadge(detailRun.status)}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Başlatan: <strong>{detailRun.triggered_by}</strong> ({getTriggerSourceLabel(detailRun.trigger_source)}) • {detailRun.started_at}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportEmergencyDetailExcel}
                    disabled={activeDetailRows.length === 0}
                    title={`Listeyi Excel Olarak İndir (${activeDetailRows.length} kayıt)`}
                    aria-label="Oturum detayını Excel olarak indir"
                    className={`h-8 w-8 rounded-full border ${lightBg} ${text} ${borderLight} hover:opacity-90 flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    <Download size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailRun(null)}
                    title="Kapat"
                    aria-label="Kapat"
                    className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {/* DTMF Breakdown for this Session */}
                {(detailRun.dtmf_breakdown || []).length > 0 && (
                  <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Hash size={14} className={text} /> Oturum Tuşlama (DTMF) Dağılımı
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {detailRun.dtmf_breakdown.map((d) => {
                        const pct = detailRun.total_targets > 0 ? Math.round((d.count / detailRun.total_targets) * 100) : 0;
                        return (
                          <div key={d.digit} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                <span className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] text-white ${bg}`}>{d.digit}</span>
                                <span className="truncate">{d.label}</span>
                              </span>
                              <span className={`font-mono text-xs font-black shrink-0 ${text}`}>{d.count} kişi ({pct}%)</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div className={`h-full rounded-full ${bg}`} style={{ width: `${Math.min(100, pct)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* View Mode Switch: Recipient Outcome Summary vs All Attempt Logs */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setDetailTab("summary")}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        detailTab === "summary" ? `${bg} text-white shadow-sm` : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Alıcı Sonuçları ({summaryRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab("attempts")}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        detailTab === "attempts" ? `${bg} text-white shadow-sm` : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Tüm Arama Denemeleri ({allAttempts.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-mono font-bold">
                    <span className="text-emerald-600 dark:text-emerald-400">{detailRun.answered_count} açtı</span>
                    <span className="text-rose-600 dark:text-rose-400">{detailRun.missed_count} açmadı</span>
                    <span className={text}>{detailRun.dtmf_count} tuşlama</span>
                  </div>
                </div>

                {/* Detail Table */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                        <tr>
                          <th className="px-4 py-2.5">Alıcı</th>
                          <th className="px-4 py-2.5">Numara</th>
                          <th className="px-4 py-2.5">Tür</th>
                          <th className="px-4 py-2.5">Arama / Tekrar</th>
                          <th className="px-4 py-2.5">Durum</th>
                          <th className="px-4 py-2.5">Tuşlama (DTMF)</th>
                          <th className="px-4 py-2.5">Süre</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(detailTab === "summary" ? summaryRows : allAttempts).map((t, idx) => {
                          const m = STATUS_META[t.status] || STATUS_META.queued;
                          const isAnswered = t.status === "answered" || t.status === "dtmf_received";
                          const attNo = Number(t.attempt_no || 1);
                          return (
                            <tr key={`${t.id || idx}-${detailTab}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-white">{t.target_name}</td>
                              <td className="px-4 py-2.5 font-mono font-bold text-slate-700 dark:text-slate-200">{t.target_number}</td>
                              <td className="px-4 py-2.5">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                  t.target_type === "internal"
                                    ? `${lightBg} ${text} ${borderLight}`
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                }`}>
                                  {t.target_type === "internal" ? <PhoneIncoming size={10} /> : <Smartphone size={10} />}
                                  {t.target_type === "internal" ? "Dahili" : "GSM"}
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                {detailTab === "summary" ? (
                                  isAnswered ? (
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                      attNo > 1
                                        ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                                        : "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/20"
                                    }`}>
                                      <Clock size={10} /> {attNo}. aramada açtı
                                    </span>
                                  ) : (
                                    <span className="font-mono text-[11px] font-bold text-slate-500">
                                      {attNo} deneme
                                    </span>
                                  )
                                ) : (
                                  <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                    #{attNo} ({t.started_at ? t.started_at.slice(11) : "-"})
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${m.cls}`}>
                                  {m.label}
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                {t.dtmf_digit ? (
                                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight}`}>
                                    <span className={`px-1.5 rounded font-mono text-white ${bg}`}>{t.dtmf_digit}</span>
                                    <span>{t.dtmf_label}</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-400 text-[11px]">—</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                                {t.talk_duration_sec > 0 ? `${t.talk_duration_sec} sn` : (t.ring_duration_sec > 0 ? `${t.ring_duration_sec} sn çaldı` : "—")}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailRun(null)}
                  className={`px-5 py-2 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} shadow-sm cursor-pointer`}
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
