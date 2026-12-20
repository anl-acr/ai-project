import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  PhoneMissed,
  PhoneForwarded,
  CheckCircle,
  AlertTriangle,
  Clock,
  Download,
  RefreshCw,
  Search,
  Filter,
  X,
  ChevronRight,
  ChevronLeft,
  ArrowDown,
  ArrowUp
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import TablePagination from "../ui/TablePagination";
import TableColumnGearButton from "../common/TableColumnGearButton";
import DateTimePickerInput from "../common/DateTimePickerInput";
import { formatLocalYmd, getLocalRelativeYmd } from "../../utils/dateUtils";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";
import {
  ReportChartToggleButton,
  ReportChartGrid,
  DonutChartCard,
  VerticalBarTrendCard,
  HorizontalRankCard,
  BucketDistributionCard,
  ChartEmptyState,
  buildHourlySeries,
} from "../reports/ReportChartsKit";

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} sa ${m} dk`;
  if (m > 0) return `${m} dk ${r} sn`;
  return `${r} sn`;
}

const DualListBox = ({
  title,
  availableItems,
  selectedIds,
  onChangeSelectedIds,
  columns,
  renderRow,
  lightBg,
  ring,
  borderLight,
}) => {
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [checkedAvailable, setCheckedAvailable] = useState([]);
  const [checkedSelected, setCheckedSelected] = useState([]);

  const unselectedItems = availableItems.filter((i) => !selectedIds.includes(i.id));
  const selectedItems = selectedIds.map((id) => availableItems.find((i) => i.id === id)).filter(Boolean);

  const filteredAvailable = unselectedItems.filter((i) =>
    Object.values(i).some((v) => String(v || "").toLowerCase().includes(availableSearch.toLowerCase()))
  );
  const filteredSelected = selectedItems.filter((i) =>
    Object.values(i).some((v) => String(v || "").toLowerCase().includes(selectedSearch.toLowerCase()))
  );

  const toggleAvailable = (id) => {
    setCheckedAvailable((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelected = (id) => {
    setCheckedSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveRight = (e) => {
    e.preventDefault();
    if (checkedAvailable.length === 0) return;
    onChangeSelectedIds([...selectedIds, ...checkedAvailable]);
    setCheckedAvailable([]);
  };

  const moveLeft = (e) => {
    e.preventDefault();
    if (checkedSelected.length === 0) return;
    onChangeSelectedIds(selectedIds.filter((id) => !checkedSelected.includes(id)));
    setCheckedSelected([]);
  };

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-3 w-full">
        {/* Available List */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[200px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={checkedAvailable.length === filteredAvailable.length && filteredAvailable.length > 0}
                onChange={(e) => setCheckedAvailable(e.target.checked ? filteredAvailable.map((i) => i.id) : [])}
                className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
              />
              {filteredAvailable.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Müsait</span>
          </div>
          <div className={"p-2 border-b " + borderLight}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Arama..."
                value={availableSearch}
                onChange={(e) => setAvailableSearch(e.target.value)}
                className={"w-full pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 " + borderLight}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1">
            <table className="w-full text-left text-xs border-collapse">
              {columns && columns.length > 1 && (
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <tr>
                    <th className="p-1.5 w-7 bg-slate-50 dark:bg-slate-900"></th>
                    {columns.map((col, idx) => (
                      <th key={idx} className="p-1.5 font-semibold text-slate-500 bg-slate-50 dark:bg-slate-900">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60">
                {filteredAvailable.map((item) => (
                  <tr
                    key={item.id}
                    className={`cursor-pointer transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${checkedAvailable.includes(item.id) ? lightBg : ""}`}
                    onClick={() => toggleAvailable(item.id)}
                  >
                    <td className="p-1.5 w-7">
                      <input
                        type="checkbox"
                        checked={checkedAvailable.includes(item.id)}
                        onChange={() => toggleAvailable(item.id)}
                        onClick={(e) => e.stopPropagation()}
                        className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
                      />
                    </td>
                    {renderRow(item)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Transfer Buttons */}
        <div className="flex flex-row md:flex-col items-center justify-center gap-2 px-1">
          <button
            type="button"
            onClick={moveRight}
            disabled={checkedAvailable.length === 0}
            className={`p-2 rounded-lg border ${checkedAvailable.length > 0 ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors bg-slate-50 dark:bg-slate-800 ` + borderLight}
          >
            <ChevronRight size={16} className="hidden md:block" />
            <ArrowDown size={16} className="block md:hidden" />
          </button>
          <button
            type="button"
            onClick={moveLeft}
            disabled={checkedSelected.length === 0}
            className={`p-2 rounded-lg border ${checkedSelected.length > 0 ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors bg-slate-50 dark:bg-slate-800 ` + borderLight}
          >
            <ChevronLeft size={16} className="hidden md:block" />
            <ArrowUp size={16} className="block md:hidden" />
          </button>
        </div>

        {/* Selected List */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[200px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={checkedSelected.length === filteredSelected.length && filteredSelected.length > 0}
                onChange={(e) => setCheckedSelected(e.target.checked ? filteredSelected.map((i) => i.id) : [])}
                className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
              />
              {filteredSelected.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seçili</span>
          </div>
          <div className={"p-2 border-b " + borderLight}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Arama..."
                value={selectedSearch}
                onChange={(e) => setSelectedSearch(e.target.value)}
                className={"w-full pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 " + borderLight}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1">
            <table className="w-full text-left text-xs border-collapse">
              {columns && columns.length > 1 && (
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <tr>
                    <th className="p-1.5 w-7 bg-slate-50 dark:bg-slate-900"></th>
                    {columns.map((col, idx) => (
                      <th key={idx} className="p-1.5 font-semibold text-slate-500 bg-slate-50 dark:bg-slate-900">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60">
                {filteredSelected.map((item) => (
                  <tr
                    key={item.id}
                    className={`cursor-pointer transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${checkedSelected.includes(item.id) ? lightBg : ""}`}
                    onClick={() => toggleSelected(item.id)}
                  >
                    <td className="p-1.5 w-7">
                      <input
                        type="checkbox"
                        checked={checkedSelected.includes(item.id)}
                        onChange={() => toggleSelected(item.id)}
                        onClick={(e) => e.stopPropagation()}
                        className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
                      />
                    </td>
                    {renderRow(item)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function DirectMissedReportPanel() {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl();
  const panelRef = useRef(null);

  const toIso = (d) => formatLocalYmd(d);
  const defaultEnd = useMemo(() => formatLocalYmd(), []);
  const defaultStart = useMemo(() => getLocalRelativeYmd(7), []);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "pending" | "returned"
  const [showCharts, setShowCharts] = useState(false);
  const [targetExt, setTargetExt] = useState("");
  const [selectedExtensions, setSelectedExtensions] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [draftStart, setDraftStart] = useState(defaultStart);
  const [draftEnd, setDraftEnd] = useState(defaultEnd);
  const [draftStatus, setDraftStatus] = useState("all");
  const [draftTarget, setDraftTarget] = useState("");
  const [draftExtensions, setDraftExtensions] = useState([]);
  const [draftSearch, setDraftSearch] = useState("");
  const [usersCatalog, setUsersCatalog] = useState([]);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const openFilterModal = () => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setDraftStatus(statusFilter);
    setDraftTarget(targetExt);
    setDraftExtensions(selectedExtensions);
    setDraftSearch(searchQuery);
    setIsFilterOpen(true);
  };

  const getPresetRange = (preset) => {
    const now = new Date();
    const end = formatLocalYmd(now);
    if (preset === "today") return { start: end, end };
    if (preset === "yesterday") {
      const y = getLocalRelativeYmd(1, now);
      return { start: y, end: y };
    }
    if (preset === "7d") return { start: getLocalRelativeYmd(7, now), end };
    if (preset === "30d") return { start: getLocalRelativeYmd(30, now), end };
    return { start: end, end };
  };

  const applyDraftPreset = (preset) => {
    const range = getPresetRange(preset);
    setDraftStart(range.start);
    setDraftEnd(range.end);
  };

  const applyFilters = () => {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    setStatusFilter(draftStatus);
    setTargetExt(draftTarget);
    setSelectedExtensions(draftExtensions);
    setSearchQuery(draftSearch);
    setPage(1);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    setDraftStart(defaultStart);
    setDraftEnd(defaultEnd);
    setDraftStatus("all");
    setDraftTarget("");
    setDraftExtensions([]);
    setDraftSearch("");
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setStatusFilter("all");
    setTargetExt("");
    setSelectedExtensions([]);
    setSearchQuery("");
    setPage(1);
    setIsFilterOpen(false);
  };

  const hasActiveFilter = Boolean(
    startDate !== defaultStart ||
      endDate !== defaultEnd ||
      statusFilter !== "all" ||
      targetExt ||
      selectedExtensions.length > 0 ||
      searchQuery.trim()
  );

  useEffect(() => {
    let mounted = true;
    tenantFetch(`${API_BASE}/api/settings/users`)
      .then((res) => (res.ok ? res.json() : []))
      .then((uData) => {
        if (!mounted) return;
        const arr = Array.isArray(uData) ? uData : uData?.users || [];
        setUsersCatalog(arr);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [API_BASE]);

  const userFilterItems = useMemo(() => {
    const stripTrailingExt = (rawName, ext) => {
      const cleaned = String(rawName || "").trim();
      if (!cleaned || !ext) return cleaned;
      const escaped = ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return cleaned.replace(new RegExp(`\\s*\\(\\s*${escaped}\\s*\\)\\s*$`), "").trim();
    };
    const map = new Map();
    (usersCatalog || []).forEach((u) => {
      const ext = String(u.extension || "").trim();
      if (!ext || !/\d/.test(ext)) return;
      map.set(ext, {
        id: ext,
        extension: ext,
        name: stripTrailingExt(u.full_name || u.name, ext) || `Dahili ${ext}`,
      });
    });
    return Array.from(map.values()).sort((a, b) =>
      String(a.extension).localeCompare(String(b.extension), "tr", { numeric: true })
    );
  }, [usersCatalog]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        status_filter: statusFilter,
        ...(targetExt ? { target_ext: targetExt } : {}),
        ...(selectedExtensions.length > 0 ? { extensions: selectedExtensions.join(",") } : {}),
        ...(searchQuery.trim() ? { search: searchQuery.trim() } : {})
      });
      const res = await tenantFetch(`${API_BASE}/api/reports/direct-missed?${qs.toString()}`);
      if (res.ok) {
        setReport(await res.json());
      }
    } catch (e) {
      console.error("Direct missed report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, statusFilter, targetExt, selectedExtensions, searchQuery]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = () => {
    if (!report) return;
    const rows = (report.items || []).map((item) => ({
      "Tarih / Saat": item.start_time,
      "Arayan Numara": item.caller_number,
      "Rehber Adı": item.contact_name || "-",
      "Hedef (Dahili / Grup)": item.target_label,
      "Çalma Süresi (sn)": item.ring_duration_sec,
      "Geri Dönüş Durumu":
        item.callback_type === "outbound_callback"
          ? "Biz Geri Aradık"
          : item.callback_type === "inbound_reconnected"
            ? "Arayan Tekrar Ulaştı"
            : "Geri Dönülmedi (Bekliyor)",
      "Geri Dönüş Zamanı": item.callback_at || "-",
      "Geri Dönen Dahili": item.callback_by_name ? `${item.callback_by_name} (${item.callback_by_ext})` : "-",
      "Geri Dönüş Gecikmesi": item.callback_delay_sec != null ? fmtDur(item.callback_delay_sec) : "-"
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Dogrudan_Cevapsizlar");
    XLSX.writeFile(wb, `Dogrudan_Cevapsiz_Geri_Donus_${startDate}_${endDate}.xlsx`);
  };

  const summary = report?.summary || {
    total_missed: 0,
    returned_count: 0,
    pending_count: 0,
    outbound_callback_count: 0,
    inbound_reconnected_count: 0,
    return_rate_pct: 0,
    avg_callback_delay_sec: 0
  };
  const byTarget = report?.by_target || [];
  const items = report?.items || [];
  const safePage = Math.min(page, Math.max(1, Math.ceil(items.length / pageSize)));
  const pagedItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  useStageRevealObserver(panelRef, `direct-missed-${loading ? "loading" : "ready"}`);

  return (
    <div ref={panelRef} className="w-full space-y-5 aida-panel-enter">
      {/* Header Bar with Standard Top-Right Filter Button */}
      <div className={`p-5 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
              <PhoneMissed size={19} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Doğrudan Cevapsız Çağrı &amp; Geri Dönüş Takibi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dahililere veya çalma gruplarına dış hattan gelip cevaplanamayan çağrılar ve 48 saat içindeki otomatik geri dönüş durumu.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ReportChartToggleButton
              showCharts={showCharts}
              onToggle={() => setShowCharts((prev) => !prev)}
              titleOff="Doğrudan Cevapsız Grafik Görünümü"
            />
            {!showCharts && (
              <TableColumnGearButton
                containerRef={panelRef}
                storageKey="direct_missed_report"
                refreshKey={`${Boolean(report)}_${loading}`}
              />
            )}
            <button
              type="button"
              onClick={fetchReport}
              title="Raporu Yenile"
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!report}
              title="Excel'e Dışa Aktar"
              className="h-8 w-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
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
            {statusFilter !== "all" && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Durum: {statusFilter === "pending" ? "Geri Dönülmemişler" : "Geri Dönülenler"}
              </span>
            )}
            {targetExt && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Hedef: {targetExt}
              </span>
            )}
            {selectedExtensions.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Kullanıcılar: {selectedExtensions.length} seçili
              </span>
            )}
            {searchQuery.trim() && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Arama: &ldquo;{searchQuery.trim()}&rdquo;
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Toplam Cevapsız</span>
            <PhoneMissed size={15} className="text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.total_missed || 0} />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Kuyruk dışı doğrudan çağrılar</div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Geri Dönülmemiş</span>
            <AlertTriangle size={15} className="text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1.5">
            <AnimatedMetricText value={summary.pending_count || 0} />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Takip / arama bekliyor</div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Geri Dönülen</span>
            <CheckCircle size={15} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            <AnimatedMetricText value={summary.returned_count || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Biz Aradık: <strong><AnimatedMetricText value={summary.outbound_callback_count || 0} /></strong> • Tekrar Ulaştı: <strong><AnimatedMetricText value={summary.inbound_reconnected_count || 0} /></strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Geri Dönüş Oranı</span>
            <PhoneForwarded size={15} className={text} />
          </div>
          <div className={`text-2xl font-extrabold mt-1.5 ${text}`}>
            <AnimatedMetricText value={`%${summary.return_rate_pct || 0}`} />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">48 saat penceresi</div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Ort. Dönüş Süresi</span>
            <Clock size={15} className="text-indigo-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.avg_callback_delay_sec > 0 ? fmtDur(summary.avg_callback_delay_sec) : "-"} />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Cevapsızdan geri aramaya</div>
        </div>
      </div>

      {/* Target Breakdown Quick Chips */}
      {byTarget.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTargetExt("");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              !targetExt
                ? `${lightBg} ${text} ${border}`
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Tümü
          </button>
          {byTarget.slice(0, 12).map((t) => (
            <button
              key={t.target}
              type="button"
              onClick={() => {
                setTargetExt(targetExt === t.target ? "" : t.target);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                targetExt === t.target
                  ? `${lightBg} ${text} ${border}`
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300"
              }`}
            >
              <span>{t.label}</span>
              {t.pending > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white">
                  {t.pending}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Detailed Missed Calls Table OR Chart View */}
      {showCharts ? (
        loading ? (
          <div className={`p-12 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} text-center text-sm text-slate-400`}>
            Veriler yükleniyor...
          </div>
        ) : items.length === 0 ? (
          <ChartEmptyState />
        ) : (() => {
          const hourlyMissed = buildHourlySeries(items, (it) => it.start_time, (it) => it.callback_status === "returned");
          const peakHour = hourlyMissed.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyMissed[0]);
          const delayBuckets = [
            { label: "0 – 5 dk (Hızlı Dönüş)", count: 0, color: "bg-emerald-500" },
            { label: "5 – 15 dk", count: 0, color: "bg-sky-500" },
            { label: "15 – 60 dk", count: 0, color: "bg-indigo-500" },
            { label: "1 – 4 saat", count: 0, color: "bg-amber-500" },
            { label: "4+ saat", count: 0, color: "bg-orange-500" },
            { label: "Henüz Dönülmedi", count: 0, color: "bg-rose-500" },
          ];
          items.forEach((it) => {
            if (it.callback_status !== "returned") {
              delayBuckets[5].count += 1;
            } else {
              const sec = Number(it.callback_delay_sec) || 0;
              if (sec <= 300) delayBuckets[0].count += 1;
              else if (sec <= 900) delayBuckets[1].count += 1;
              else if (sec <= 3600) delayBuckets[2].count += 1;
              else if (sec <= 14400) delayBuckets[3].count += 1;
              else delayBuckets[4].count += 1;
            }
          });
          return (
            <ReportChartGrid embedded>
              <DonutChartCard
                title="Geri Dönüş Durumu Dağılımı"
                subtitle="48 saat içinde geri aranan, tekrar ulaşan ve bekleyen çağrılar"
                badge={`Dönüş: %${summary.return_rate_pct || 0}`}
                badgeTone="emerald"
                centerValue={`%${summary.return_rate_pct || 0}`}
                centerLabel="Geri Dönüş"
                centerColorClass="text-emerald-600 dark:text-emerald-400"
                segments={[
                  { label: "Biz Geri Aradık", value: summary.outbound_callback_count || 0, color: "#10b981", dot: "bg-emerald-500" },
                  { label: "Müşteri Tekrar Ulaştı", value: summary.inbound_reconnected_count || 0, color: "#0ea5e9", dot: "bg-sky-500" },
                  { label: "Geri Dönülmedi (Bekleyen)", value: summary.pending_count || 0, color: "#f43f5e", dot: "bg-rose-500" },
                ]}
              />
              <VerticalBarTrendCard
                title="Saatlik Cevapsız Yoğunluğu (00:00 – 23:00)"
                subtitle="Saat bazlı geri dönülen ve bekleyen cevapsız çağrılar"
                compact
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-500/85"
                badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
                legend={[
                  { label: "Geri Dönülen", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
                  { label: "Bekleyen", dotClass: "bg-rose-500", textClass: "text-rose-500" },
                ]}
                items={hourlyMissed}
                formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Dönülen: ${h.primary}, Bekleyen: ${h.secondary})`}
              />
              <HorizontalRankCard
                title="En Çok Cevapsız Alan Hedefler"
                subtitle="Dahili / çalma grubu bazlı cevapsız ve bekleyen adetleri"
                badge={`${byTarget.length} Hedef`}
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-500/85"
                items={[...byTarget]
                  .sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0))
                  .slice(0, 8)
                  .map((t) => {
                    const tot = Number(t.total) || 0;
                    const pend = Number(t.pending) || 0;
                    const ret = Math.max(0, tot - pend);
                    return {
                      key: t.target,
                      label: t.label || t.target,
                      value: tot,
                      primaryValue: ret,
                      valueText: `${tot} cevapsız`,
                      subText: pend > 0 ? `(${pend} bekliyor)` : "(Tümü dönüldü)",
                      subTextClass: pend > 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400",
                    };
                  })}
              />
              <BucketDistributionCard
                title="Geri Dönüş Hızı Dilimleri"
                subtitle="Cevapsız çağrıdan geri aramaya kadar geçen süre dağılımı"
                badge={summary.avg_callback_delay_sec > 0 ? `Ort: ${fmtDur(summary.avg_callback_delay_sec)}` : undefined}
                buckets={delayBuckets}
                totalOverride={items.length}
              />
            </ReportChartGrid>
          );
        })()
      ) : (
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Veriler yükleniyor...</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Tarih / Saat</th>
                    <th className="px-4 py-3">Arayan</th>
                    <th className="px-4 py-3">Hedef (Dahili / Grup)</th>
                    <th className="px-4 py-3">Çalma Süresi</th>
                    <th className="px-4 py-3">Geri Dönüş Durumu</th>
                    <th className="px-4 py-3">Geri Dönüş Detayı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {pagedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                        Seçili kriterlere uygun doğrudan cevapsız çağrı bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    pagedItems.map((item, idx) => (
                      <tr key={item.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {item.start_time}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono font-extrabold text-slate-900 dark:text-white">
                            {item.caller_number}
                          </div>
                          {item.contact_name && (
                            <div className="text-[11px] text-slate-500 font-semibold">{item.contact_name}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {item.target_label}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                          {fmtDur(item.ring_duration_sec)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {item.callback_type === "outbound_callback" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <CheckCircle size={12} /> Biz Geri Aradık
                            </span>
                          ) : item.callback_type === "inbound_reconnected" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                              <CheckCircle size={12} /> Tekrar Ulaştı
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                              <AlertTriangle size={12} /> Geri Dönülmedi
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {item.callback_status === "returned" ? (
                            <div>
                              <div className="font-bold">
                                {item.callback_by_name} ({item.callback_by_ext})
                              </div>
                              <div className="text-slate-400 font-mono">
                                {item.callback_at} • +{fmtDur(item.callback_delay_sec)} sonra
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={safePage}
              totalItems={items.length}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
              onPageSizeChange={(sz) => {
                setPageSize(sz);
                setPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="cevapsız çağrı"
            />
          </>
        )}
      </div>
      )}

      {/* Detaylı Filtreleme Popup Modal */}
      {isFilterOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setIsFilterOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-5 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Filter size={16} className={text} />
                <span>Detaylı Filtreleme</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                  Hızlı Tarih Aralığı
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "today", label: "Bugün" },
                    { id: "yesterday", label: "Dün" },
                    { id: "7d", label: "Son 7 Gün" },
                    { id: "30d", label: "Son 30 Gün" }
                  ].map((p) => {
                    const pr = getPresetRange(p.id);
                    const isActive = draftStart === pr.start && draftEnd === pr.end;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyDraftPreset(p.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          isActive
                            ? `${bg} text-white shadow-sm`
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <DateTimePickerInput
                  label="Başlangıç Tarihi"
                  dateValue={draftStart}
                  timeValue="00:00"
                  defaultTime="00:00"
                  onDateChange={(newDate) => {
                    setDraftStart(newDate);
                    if (draftEnd && newDate > draftEnd) setDraftEnd(newDate);
                  }}
                  onTimeChange={() => {}}
                  placeholder="Başlangıç"
                  allowClear={false}
                />
                <DateTimePickerInput
                  label="Bitiş Tarihi"
                  dateValue={draftEnd}
                  timeValue="23:59"
                  defaultTime="23:59"
                  onDateChange={(newDate) => {
                    setDraftEnd(newDate);
                    if (draftStart && newDate < draftStart) setDraftStart(newDate);
                  }}
                  onTimeChange={() => {}}
                  placeholder="Bitiş"
                  allowClear={false}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Geri Dönüş Durumu
                  </label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="all">Tüm Cevapsızlar</option>
                    <option value="pending">Sadece Geri Dönülmemişler</option>
                    <option value="returned">Sadece Geri Dönülenler</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Hedef Dahili / Çalma Grubu
                  </label>
                  <select
                    value={draftTarget}
                    onChange={(e) => setDraftTarget(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="">Tüm Hedefler</option>
                    {byTarget.map((t) => (
                      <option key={t.target} value={t.target}>
                        {t.label} ({t.pending} bekleyen)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <DualListBox
                title="Kullanıcılar / Dahililer"
                availableItems={userFilterItems}
                selectedIds={draftExtensions}
                onChangeSelectedIds={setDraftExtensions}
                columns={["Dahili", "Kullanıcı / Abone"]}
                lightBg={lightBg}
                ring={ring}
                borderLight={borderLight}
                renderRow={(item) => (
                  <>
                    <td className="p-1.5 text-slate-600 dark:text-slate-400 font-mono text-xs">{item.extension}</td>
                    <td className="p-1.5 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                  </>
                )}
              />

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Numara veya Kişi Ara
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Telefon numarası veya rehber adı..."
                    value={draftSearch}
                    onChange={(e) => setDraftSearch(e.target.value)}
                    className={`w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Filtreleri Temizle
              </button>
              <button
                type="button"
                onClick={applyFilters}
                className={`px-5 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold shadow-sm cursor-pointer`}
              >
                Filtreleri Uygula
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
