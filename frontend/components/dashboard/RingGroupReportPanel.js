import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  PhoneCall,
  CheckCircle,
  PhoneMissed,
  Clock,
  Users,
  Download,
  RefreshCw,
  Play,
  Filter,
  X,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowDown,
  ArrowUp
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import TablePagination from "../ui/TablePagination";
import TableColumnGearButton from "../common/TableColumnGearButton";
import DateTimePickerInput from "../common/DateTimePickerInput";
import { formatLocalYmd, getLocalRelativeYmd, getLocalMonthStartYmd } from "../../utils/dateUtils";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";
import {
  ReportChartToggleButton,
  ReportChartGrid,
  DonutChartCard,
  VerticalBarTrendCard,
  HorizontalRankCard,
  ChartEmptyState,
} from "../reports/ReportChartsKit";

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m} dk ${r} sn` : `${r} sn`;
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

export default function RingGroupReportPanel() {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl();
  const panelRef = useRef(null);

  const toIso = (d) => formatLocalYmd(d);
  const defaultEnd = useMemo(() => formatLocalYmd(), []);
  const defaultStart = useMemo(() => getLocalRelativeYmd(7), []);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [draftStart, setDraftStart] = useState(defaultStart);
  const [draftEnd, setDraftEnd] = useState(defaultEnd);
  const [draftGroups, setDraftGroups] = useState([]);

  const [ringGroups, setRingGroups] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [callsPage, setCallsPage] = useState(1);
  const [callsPageSize, setCallsPageSize] = useState(25);
  const [activeSubTab, setActiveSubTab] = useState("groups"); // 'groups' | 'members' | 'calls'
  const [showCharts, setShowCharts] = useState(false);

  const ringGroupFilterItems = useMemo(() => {
    const map = new Map();
    (ringGroups || []).forEach((rg) => {
      const ext = String(rg?.extension || "").trim();
      if (!ext) return;
      const rawName = String(rg?.name || `Çalma Grubu ${ext}`).trim();
      const escapedExt = ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const cleanName = rawName.replace(new RegExp(`\\s*\\(${escapedExt}\\)\\s*$`), "").trim() || rawName;
      map.set(ext, {
        id: ext,
        extension: ext,
        name: cleanName,
      });
    });
    return Array.from(map.values()).sort((a, b) =>
      String(a.extension).localeCompare(String(b.extension), "tr", { numeric: true })
    );
  }, [ringGroups]);

  const openFilterModal = () => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setDraftGroups(selectedGroups);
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
    if (preset === "month") return { start: getLocalMonthStartYmd(now), end };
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
    setSelectedGroups(draftGroups);
    setCallsPage(1);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    setDraftStart(defaultStart);
    setDraftEnd(defaultEnd);
    setDraftGroups([]);
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setSelectedGroups([]);
    setCallsPage(1);
    setIsFilterOpen(false);
  };

  const hasActiveFilter = Boolean(startDate !== defaultStart || endDate !== defaultEnd || selectedGroups.length > 0);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        ...(selectedGroups.length > 0 ? { ring_group: selectedGroups.join(",") } : {}),
      });
      const [repRes, rgRes] = await Promise.all([
        tenantFetch(`${API_BASE}/api/reports/ring-groups?${qs.toString()}`),
        tenantFetch(`${API_BASE}/api/settings/ring-groups`),
      ]);
      if (repRes.ok) {
        setReport(await repRes.json());
      }
      if (rgRes.ok) {
        const d = await rgRes.json();
        setRingGroups(Array.isArray(d) ? d : []);
      }
    } catch (e) {
      console.error("Ring group report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, selectedGroups]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = () => {
    if (!report) return;
    const rows = (report.groups || []).map((g) => ({
      "Grup Numarası": g.extension,
      "Çalma Grubu Adı": g.name,
      "Strateji": g.strategy_label,
      "Üye Sayısı": g.member_count,
      "Toplam Çağrı": g.total_calls,
      "Cevaplanan": g.answered_calls,
      "Cevapsız / Kaçan": g.missed_calls,
      "Cevaplama Oranı (%)": g.answer_rate_pct,
      "Ort. Bekleme (sn)": g.avg_wait_sec,
      "Ort. Konuşma (sn)": g.avg_talk_sec,
      "Toplam Konuşma (sn)": g.total_talk_sec,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Calma_Grubu_Raporu");
    XLSX.writeFile(wb, `Calma_Grubu_Raporu_${startDate}_${endDate}.xlsx`);
  };

  const summary = report?.summary || {
    total_calls: 0,
    answered_calls: 0,
    missed_calls: 0,
    answer_rate_pct: 0,
    avg_wait_sec: 0,
    avg_talk_sec: 0,
    total_talk_sec: 0,
  };
  const hourly = report?.hourly || [];
  const maxHourVal = Math.max(1, ...hourly.map((h) => h.total || 0));

  useStageRevealObserver(panelRef, `ring-group-${showCharts ? "charts" : "table"}-${loading ? "loading" : "ready"}`);

  return (
    <div ref={panelRef} className="w-full space-y-5 aida-panel-enter">
      {/* Header & Top-Right Filter Button */}
      <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} flex items-center justify-center border ${borderLight}`}>
              <PhoneCall size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Çalma Grubu Raporu</h2>
              <p className="text-xs text-slate-500">
                Çalma grupları bazında gelen, cevaplanan, kaçan çağrı ve üye dağılım analitiği.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportChartToggleButton
              showCharts={showCharts}
              onToggle={() => setShowCharts((prev) => !prev)}
              titleOff="Çalma Grubu Grafik Görünümü"
            />
            {!showCharts && (
              <TableColumnGearButton
                containerRef={panelRef}
                storageKey="ring_group_report"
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
            {selectedGroups.length > 0 && (
              <span
                title={selectedGroups
                  .map((ext) => {
                    const match = ringGroupFilterItems.find((g) => g.id === ext);
                    return match ? `${match.extension} - ${match.name}` : ext;
                  })
                  .join(", ")}
                className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold"
              >
                {selectedGroups.length === 1
                  ? `Çalma Grubu: ${ringGroupFilterItems.find((g) => g.id === selectedGroups[0])?.name || selectedGroups[0]}`
                  : `Çalma Grupları: ${selectedGroups.length} seçili`}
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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <PhoneCall size={13} className={text} /> Toplam Çağrı
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5"><AnimatedMetricText value={summary.total_calls || 0} /></div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <CheckCircle size={13} className="text-emerald-500" /> Cevaplanan
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5">
            <AnimatedMetricText value={summary.answered_calls || 0} />
            <span className="text-xs font-bold ml-1.5 text-slate-400"><AnimatedMetricText value={`(%${summary.answer_rate_pct || 0})`} /></span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <PhoneMissed size={13} className="text-rose-500" /> Cevapsız / Kaçan
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5"><AnimatedMetricText value={summary.missed_calls || 0} /></div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Clock size={13} className={text} /> Ort. Çalma / Bekleme
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5"><AnimatedMetricText value={`${summary.avg_wait_sec || 0} sn`} /></div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Users size={13} className={text} /> Ort. Görüşme
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5"><AnimatedMetricText value={fmtDur(summary.avg_talk_sec)} /></div>
        </div>
      </div>

      {showCharts ? (
        loading ? (
          <div className="p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center text-sm text-slate-400">
            Veriler yükleniyor...
          </div>
        ) : (summary.total_calls || 0) === 0 && (report?.groups || []).length === 0 ? (
          <ChartEmptyState />
        ) : (() => {
          const hourlyItems = (hourly || []).map((h, idx) => ({
            key: h.hour || String(idx),
            label: h.hour || `${String(idx).padStart(2, "0")}:00`,
            shortLabel: idx % 3 === 0 ? String(h.hour || idx).slice(0, 2) : "",
            total: Number(h.total) || 0,
            primary: Number(h.answered) || 0,
            secondary: Number(h.missed) || 0,
          }));
          const peakHour = hourlyItems.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyItems[0] || { total: 0 });
          const groupsSorted = [...(report?.groups || [])].sort((a, b) => (Number(b.total_calls) || 0) - (Number(a.total_calls) || 0));
          const membersSorted = [...(report?.members || [])].sort((a, b) => (Number(b.answered_calls) || 0) - (Number(a.answered_calls) || 0));
          return (
            <ReportChartGrid embedded>
              <DonutChartCard
                title="Çalma Grubu Cevaplama Oranı"
                subtitle="Tüm çalma gruplarına gelen çağrıların sonuç dağılımı"
                badge={`%${summary.answer_rate_pct || 0} Cevaplama`}
                badgeTone="emerald"
                centerValue={`%${summary.answer_rate_pct || 0}`}
                centerLabel="Cevaplanan"
                centerColorClass="text-emerald-600 dark:text-emerald-400"
                segments={[
                  { label: "Cevaplanan Çağrılar", value: summary.answered_calls || 0, color: "#10b981", dot: "bg-emerald-500" },
                  { label: "Cevapsız / Kaçan", value: summary.missed_calls || 0, color: "#f43f5e", dot: "bg-rose-500" },
                ]}
              />
              <VerticalBarTrendCard
                title="Saatlik Çağrı Yoğunluğu (00:00 – 23:00)"
                subtitle="Saat bazlı cevaplanan ve kaçan çağrı dağılımı"
                compact
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-500/85"
                badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
                legend={[
                  { label: "Cevaplanan", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
                  { label: "Kaçan", dotClass: "bg-rose-500", textClass: "text-rose-500" },
                ]}
                items={hourlyItems}
                formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Cevaplanan: ${h.primary}, Kaçan: ${h.secondary})`}
              />
              <HorizontalRankCard
                title="Grup Bazlı Çağrı Performansı"
                subtitle="Her çalma grubunun toplam, cevaplanan ve kaçan hacmi"
                badge={`${groupsSorted.length} Grup`}
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-400/85"
                items={groupsSorted.slice(0, 8).map((g) => ({
                  key: g.extension,
                  label: `[${g.extension}] ${g.name}`,
                  value: Number(g.total_calls) || 0,
                  primaryValue: Number(g.answered_calls) || 0,
                  valueText: `${g.total_calls || 0} çağrı`,
                  subText: `(%${g.answer_rate_pct || 0} • ${g.avg_wait_sec || 0} sn)`,
                }))}
              />
              <HorizontalRankCard
                title="En Çok Çağrı Karşılayan Üyeler"
                subtitle="İlk 8 dahili üye — cevapladığı çağrı adedi ve toplam görüşme"
                badge={`${membersSorted.length} Üye`}
                items={membersSorted.slice(0, 8).map((m) => ({
                  key: m.extension,
                  label: `${m.extension} • ${m.full_name || "Üye"}`,
                  value: Number(m.answered_calls) || 0,
                  valueText: `${m.answered_calls || 0} çağrı`,
                  subText: `(${fmtDur(m.total_talk_sec)})`,
                  subTextClass: "text-slate-400",
                }))}
              />
            </ReportChartGrid>
          );
        })()
      ) : (
      <>
      {/* Hourly Distribution */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
        <div className="text-xs font-extrabold text-slate-800 dark:text-white mb-4">Saatlik Çağrı Yoğunluğu (00:00 – 23:00)</div>
        <div className="grid grid-cols-12 md:grid-cols-24 gap-1.5 items-end h-28">
          {hourly.map((h) => {
            const pct = Math.round(((h.total || 0) / maxHourVal) * 100);
            return (
              <div key={h.hour} className="flex flex-col items-center gap-1 h-full justify-end" title={`${h.hour} — Toplam: ${h.total}, Cevaplanan: ${h.answered}, Kaçan: ${h.missed}`}>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-md ${bg} opacity-80 transition-all`}
                    style={{ height: `${Math.max(h.total > 0 ? 10 : 2, pct)}%` }}
                  />
                </div>
                <span className="text-[9px] font-mono text-slate-400">{h.hour.slice(0, 2)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: "groups", label: `Grup Performansı (${(report?.groups || []).length})` },
          { id: "members", label: `Üye Cevaplama Dağılımı (${(report?.members || []).length})` },
          { id: "calls", label: `Çağrı Detayları (${(report?.calls || []).length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === t.id
                ? `${bg} text-white shadow-sm`
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Data Tables */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          {activeSubTab === "groups" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-3 px-4">Numara</th>
                  <th className="py-3 px-4">Çalma Grubu</th>
                  <th className="py-3 px-4">Strateji</th>
                  <th className="py-3 px-4 text-right">Toplam</th>
                  <th className="py-3 px-4 text-right">Cevaplanan</th>
                  <th className="py-3 px-4 text-right">Cevapsız</th>
                  <th className="py-3 px-4 text-right">Cevaplama %</th>
                  <th className="py-3 px-4 text-right">Ort. Bekleme</th>
                  <th className="py-3 px-4 text-right">Ort. Görüşme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(report?.groups || []).map((g) => (
                  <tr key={g.extension} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono font-bold">{g.extension}</td>
                    <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{g.name}</td>
                    <td className="py-3 px-4 text-slate-500">{g.strategy_label}</td>
                    <td className="py-3 px-4 text-right font-bold">{g.total_calls}</td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600">{g.answered_calls}</td>
                    <td className="py-3 px-4 text-right font-bold text-rose-600">{g.missed_calls}</td>
                    <td className="py-3 px-4 text-right font-extrabold">%{g.answer_rate_pct}</td>
                    <td className="py-3 px-4 text-right">{g.avg_wait_sec} sn</td>
                    <td className="py-3 px-4 text-right">{fmtDur(g.avg_talk_sec)}</td>
                  </tr>
                ))}
                {(report?.groups || []).length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Seçilen tarih aralığında çalma grubu verisi bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeSubTab === "members" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-3 px-4">Dahili</th>
                  <th className="py-3 px-4">Abone Adı</th>
                  <th className="py-3 px-4">Gruplar</th>
                  <th className="py-3 px-4 text-right">Cevapladığı Çağrı</th>
                  <th className="py-3 px-4 text-right">Ort. Görüşme</th>
                  <th className="py-3 px-4 text-right">Toplam Görüşme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(report?.members || []).map((m) => (
                  <tr key={m.extension} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono font-bold">{m.extension}</td>
                    <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{m.full_name}</td>
                    <td className="py-3 px-4 text-slate-500">{(m.groups || []).join(", ")}</td>
                    <td className="py-3 px-4 text-right font-extrabold text-emerald-600">{m.answered_calls}</td>
                    <td className="py-3 px-4 text-right">{fmtDur(m.avg_talk_sec)}</td>
                    <td className="py-3 px-4 text-right">{fmtDur(m.total_talk_sec)}</td>
                  </tr>
                ))}
                {(report?.members || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Henüz üye cevaplama verisi bulunmuyor.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeSubTab === "calls" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-3 px-4">Tarih / Saat</th>
                  <th className="py-3 px-4">Arayan</th>
                  <th className="py-3 px-4">Çalma Grubu</th>
                  <th className="py-3 px-4">Yanıtlayan</th>
                  <th className="py-3 px-4 text-right">Bekleme</th>
                  <th className="py-3 px-4 text-right">Görüşme</th>
                  <th className="py-3 px-4">Durum</th>
                  <th className="py-3 px-4 text-right">Kayıt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(() => {
                  const allRgCalls = report?.calls || [];
                  const safeRgPage = Math.min(callsPage, Math.max(1, Math.ceil(allRgCalls.length / callsPageSize)));
                  const pagedRgCalls = allRgCalls.slice((safeRgPage - 1) * callsPageSize, safeRgPage * callsPageSize);
                  return pagedRgCalls.map((c) => (
                  <tr key={c.call_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono text-[11px]">{c.start_time}</td>
                    <td className="py-3 px-4 font-semibold">{c.caller_name || c.caller_number}</td>
                    <td className="py-3 px-4 font-bold">{c.ring_group_name} ({c.ring_group_extension})</td>
                    <td className="py-3 px-4">{c.answered_name}</td>
                    <td className="py-3 px-4 text-right">{c.wait_seconds} sn</td>
                    <td className="py-3 px-4 text-right">{fmtDur(c.talk_seconds)}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.status === "answered" ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300" : "bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"}`}>
                        {c.status === "answered" ? "Cevaplandı" : "Cevapsız"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {c.recording_path ? (
                        <a
                          href={`${API_BASE}/api/recordings/${encodeURIComponent(c.call_id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg ${lightBg} ${text} text-[10px] font-bold`}
                        >
                          <Play size={11} /> Dinle
                        </a>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ));
                })()}
                {(report?.calls || []).length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      Seçilen tarih aralığında çağrı kaydı bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {activeSubTab === "calls" && (report?.calls || []).length > 0 && (
          <TablePagination
            currentPage={Math.min(callsPage, Math.max(1, Math.ceil((report?.calls || []).length / callsPageSize)))}
            totalItems={(report?.calls || []).length}
            pageSize={callsPageSize}
            onPageChange={setCallsPage}
            onPageSizeChange={(sz) => {
              setCallsPageSize(sz);
              setCallsPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="çağrı"
          />
        )}
      </div>
      </>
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
                    { id: "30d", label: "Son 30 Gün" },
                    { id: "month", label: "Bu Ay" }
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

              <DualListBox
                title="Çalma Grupları"
                availableItems={ringGroupFilterItems}
                selectedIds={draftGroups}
                onChangeSelectedIds={setDraftGroups}
                columns={["Dahili", "Çalma Grubu"]}
                renderRow={(item) => (
                  <>
                    <td className="p-1.5 font-mono text-slate-600 dark:text-slate-400">{item.extension}</td>
                    <td className="p-1.5 font-medium text-slate-800 dark:text-slate-200">{item.name}</td>
                  </>
                )}
                lightBg={lightBg}
                ring={ring}
                borderLight={borderLight}
              />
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
