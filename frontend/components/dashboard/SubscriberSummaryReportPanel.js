import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Users,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneCall,
  Clock,
  Download,
  RefreshCw,
  Search,
  UserX,
  Wifi,
  WifiOff,
  ArrowUpDown,
  X,
  CheckCircle,
  PhoneMissed,
  Filter
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import TablePagination from "../ui/TablePagination";
import TableColumnGearButton from "../common/TableColumnGearButton";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} sa ${m} dk ${r} sn`;
  if (m > 0) return `${m} dk ${r} sn`;
  return `${r} sn`;
}

function fmtShortClock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

export default function SubscriberSummaryReportPanel() {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl();
  const panelRef = useRef(null);

  const toIso = (d) => d.toISOString().slice(0, 10);
  const defaultEnd = useMemo(() => toIso(new Date()), []);
  const defaultStart = useMemo(() => toIso(new Date(Date.now() - 30 * 86400000)), []);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [department, setDepartment] = useState("");
  const [direction, setDirection] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Draft filter states inside modal
  const [draftStart, setDraftStart] = useState(defaultStart);
  const [draftEnd, setDraftEnd] = useState(defaultEnd);
  const [draftDept, setDraftDept] = useState("");
  const [draftDir, setDraftDir] = useState("all");
  const [draftSearch, setDraftSearch] = useState("");

  const [activeSubTab, setActiveSubTab] = useState("summary"); // "summary" | "passive"
  const [sortBy, setSortBy] = useState("total_calls");
  const [sortDir, setSortDir] = useState("desc");
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(25);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  // Centered detail popup modal state
  const [selectedSub, setSelectedSub] = useState(null);
  const [detailDirFilter, setDetailDirFilter] = useState("all"); // all | inbound | outbound | internal | missed
  const [detailSearch, setDetailSearch] = useState("");
  const [detailPage, setDetailPage] = useState(1);

  const openFilterModal = () => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setDraftDept(department);
    setDraftDir(direction);
    setDraftSearch(searchQuery);
    setIsFilterOpen(true);
  };

  const applyDraftPreset = (preset) => {
    const now = new Date();
    const end = toIso(now);
    if (preset === "today") {
      setDraftStart(end);
      setDraftEnd(end);
    } else if (preset === "yesterday") {
      const y = new Date(now.getTime() - 86400000);
      setDraftStart(toIso(y));
      setDraftEnd(toIso(y));
    } else if (preset === "7d") {
      setDraftStart(toIso(new Date(now.getTime() - 7 * 86400000)));
      setDraftEnd(end);
    } else if (preset === "30d") {
      setDraftStart(toIso(new Date(now.getTime() - 30 * 86400000)));
      setDraftEnd(end);
    } else if (preset === "90d") {
      setDraftStart(toIso(new Date(now.getTime() - 90 * 86400000)));
      setDraftEnd(end);
    } else if (preset === "month") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setDraftStart(toIso(first));
      setDraftEnd(end);
    }
  };

  const applyFilters = () => {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    setDepartment(draftDept);
    setDirection(draftDir);
    setSearchQuery(draftSearch);
    setTablePage(1);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    setDraftStart(defaultStart);
    setDraftEnd(defaultEnd);
    setDraftDept("");
    setDraftDir("all");
    setDraftSearch("");
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setDepartment("");
    setDirection("all");
    setSearchQuery("");
    setTablePage(1);
    setIsFilterOpen(false);
  };

  const hasActiveFilter = Boolean(
    startDate !== defaultStart ||
      endDate !== defaultEnd ||
      department ||
      direction !== "all" ||
      searchQuery.trim()
  );

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        direction,
        ...(department ? { department } : {}),
        ...(searchQuery.trim() ? { search: searchQuery.trim() } : {})
      });
      const res = await tenantFetch(`${API_BASE}/api/reports/subscriber-summary?${qs.toString()}`);
      if (res.ok) {
        setReport(await res.json());
      }
    } catch (e) {
      console.error("Subscriber summary report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, department, direction, searchQuery]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const sortedSubscribers = useMemo(() => {
    const list = [...(report?.subscribers || [])];
    list.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (typeof av === "string" || typeof bv === "string") {
        const cmp = String(av || "").localeCompare(String(bv || ""), "tr", { numeric: true });
        return sortDir === "asc" ? cmp : -cmp;
      }
      const diff = (Number(av) || 0) - (Number(bv) || 0);
      return sortDir === "asc" ? diff : -diff;
    });
    return list;
  }, [report, sortBy, sortDir]);

  const passiveList = report?.passive_subscribers || [];

  const activeRows = activeSubTab === "summary" ? sortedSubscribers : passiveList;
  const totalPages = Math.max(1, Math.ceil(activeRows.length / tablePageSize));
  const safePage = Math.min(tablePage, totalPages);
  const pagedRows = activeRows.slice((safePage - 1) * tablePageSize, safePage * tablePageSize);

  const handleExportExcel = () => {
    if (!report) return;
    const wb = XLSX.utils.book_new();
    const summaryRows = sortedSubscribers.map((r) => ({
      "Dahili": r.extension,
      "Abone Adı": r.name,
      "Departman": r.department || "-",
      "Durum": r.is_online ? "Çevrimiçi" : "Çevrimdışı",
      "Gelen Toplam": r.inbound_total,
      "Gelen Cevaplanan": r.inbound_answered,
      "Gelen Cevapsız": r.inbound_missed,
      "Giden Toplam": r.outbound_total,
      "Giden Cevaplanan": r.outbound_answered,
      "Giden Cevapsız": r.outbound_missed,
      "Dahili İçi": r.internal_total,
      "Toplam Çağrı": r.total_calls,
      "Cevaplama Oranı (%)": r.answer_rate_pct,
      "Toplam Konuşma (sn)": r.total_talk_sec,
      "Toplam Konuşma": fmtShortClock(r.total_talk_sec),
      "Ort. Konuşma (sn)": r.avg_talk_sec,
      "Son Çağrı": r.last_call_at || "Hiç Çağrı Yok"
    }));
    const ws1 = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, ws1, "Abone_Cagri_Ozeti");

    const passiveRows = passiveList.map((r) => ({
      "Dahili": r.extension,
      "Abone Adı": r.name,
      "Departman": r.department || "-",
      "Kayıt Durumu": r.is_online ? "Çevrimiçi" : "Çevrimdışı",
      "IP Adresi": r.ip_address || "-",
      "Cihaz / Model": r.device_info || "-",
      "Seçili Aralıkta Çağrı": 0,
      "Son Çağrı": r.last_call_at || "Hiç Çağrı Yok"
    }));
    const ws2 = XLSX.utils.json_to_sheet(passiveRows);
    XLSX.utils.book_append_sheet(wb, ws2, "Pasif_Dahililer");

    XLSX.writeFile(wb, `Abone_Cagri_Ozeti_${startDate}_${endDate}.xlsx`);
  };

  const openSubscriberDetail = (row) => {
    setSelectedSub(row);
    setDetailDirFilter("all");
    setDetailSearch("");
    setDetailPage(1);
  };

  const filteredDetailCalls = useMemo(() => {
    if (!selectedSub) return [];
    const list = selectedSub.recent_calls || [];
    const sq = detailSearch.trim().toLowerCase();
    return list.filter((c) => {
      if (detailDirFilter === "inbound" && c.direction !== "inbound") return false;
      if (detailDirFilter === "outbound" && c.direction !== "outbound") return false;
      if (detailDirFilter === "internal" && c.direction !== "internal_in" && c.direction !== "internal_out") return false;
      if (detailDirFilter === "missed" && c.answered) return false;
      if (
        sq &&
        !String(c.peer_number || "").toLowerCase().includes(sq) &&
        !String(c.peer_name || "").toLowerCase().includes(sq)
      ) {
        return false;
      }
      return true;
    });
  }, [selectedSub, detailDirFilter, detailSearch]);

  const detailPageSize = 10;
  const detailSafePage = Math.min(detailPage, Math.max(1, Math.ceil(filteredDetailCalls.length / detailPageSize)));
  const pagedDetailCalls = filteredDetailCalls.slice(
    (detailSafePage - 1) * detailPageSize,
    detailSafePage * detailPageSize
  );

  const summary = report?.summary || {
    total_subscribers: 0,
    active_subscribers: 0,
    passive_subscribers: 0,
    online_subscribers: 0,
    offline_subscribers: 0,
    total_calls: 0,
    inbound_total: 0,
    inbound_answered: 0,
    inbound_missed: 0,
    outbound_total: 0,
    outbound_answered: 0,
    outbound_missed: 0,
    internal_total: 0,
    total_talk_sec: 0,
    avg_talk_sec: 0,
    overall_answer_rate_pct: 0
  };

  const departments = report?.departments || [];

  useStageRevealObserver(panelRef, `subscriber-summary-${loading ? "loading" : "ready"}`);

  return (
    <div ref={panelRef} className="w-full space-y-5 aida-panel-enter">
      {/* Header Bar — Matching Standard Reports Top-Right Filter Pattern */}
      <div className={`p-5 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
              <Users size={19} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Abone Çağrı Özeti &amp; Pasif Dahililer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dahili bazlı gelen, giden ve dahili çağrı adetleri, konuşma süreleri ile pasif dahili envanteri.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TableColumnGearButton
              containerRef={panelRef}
              storageKey={`subscriber_summary_${activeSubTab}`}
              refreshKey={`${activeSubTab}_${Boolean(report)}_${loading}`}
            />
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

        {/* Active Filter Chips */}
        {hasActiveFilter && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
            <span className={`uppercase tracking-wider text-[10px] font-extrabold mr-1 ${text}`}>
              Aktif Filtreler:
            </span>
            {direction !== "all" && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Yön: {direction === "external" ? "Sadece Dış Hat" : "Sadece Dahili"}
              </span>
            )}
            {department && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Departman: {department}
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
            <span>Abone Durumu</span>
            <Users size={15} className={text} />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.total_subscribers || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">Aktif: <AnimatedMetricText value={summary.active_subscribers || 0} /></span>
            <span>•</span>
            <span className="text-amber-600 dark:text-amber-400 font-bold">Pasif: <AnimatedMetricText value={summary.passive_subscribers || 0} /></span>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Gelen Çağrı</span>
            <PhoneIncoming size={15} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.inbound_total || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-emerald-600 dark:text-emerald-400"><AnimatedMetricText value={summary.inbound_answered || 0} /></strong> • Cevapsız: <strong className="text-rose-500"><AnimatedMetricText value={summary.inbound_missed || 0} /></strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Giden Çağrı</span>
            <PhoneOutgoing size={15} className="text-sky-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.outbound_total || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-sky-600 dark:text-sky-400"><AnimatedMetricText value={summary.outbound_answered || 0} /></strong> • Cevapsız: <strong><AnimatedMetricText value={summary.outbound_missed || 0} /></strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Dahili Görüşme</span>
            <PhoneCall size={15} className="text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.internal_total || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevaplama Oranı: <strong className={text}><AnimatedMetricText value={`%${summary.overall_answer_rate_pct || 0}`} /></strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Toplam Konuşma</span>
            <Clock size={15} className={text} />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5 font-mono">
            <AnimatedMetricText value={fmtShortClock(summary.total_talk_sec)} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Ort. Süre: <strong><AnimatedMetricText value={fmtDur(summary.avg_talk_sec)} /></strong>
          </div>
        </div>
      </div>

      {/* Sub-Tabs & Table */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveSubTab("summary");
                setTablePage(1);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
                activeSubTab === "summary"
                  ? `${bg} text-white shadow-sm`
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Users size={14} />
              <span>Abone Çağrı Adetleri ({sortedSubscribers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSubTab("passive");
                setTablePage(1);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
                activeSubTab === "passive"
                  ? `${bg} text-white shadow-sm`
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <UserX size={14} />
              <span>Pasif Dahililer &amp; Cihaz Durumu ({passiveList.length})</span>
            </button>
          </div>
          <div className="text-[11px] text-slate-400">
            {activeSubTab === "summary"
              ? "Detaylı çağrı listesini açmak için bir abone satırına tıklayın."
              : "Seçili tarih aralığında hiç çağrı yapmamış / almamış dahililer listelenir."}
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Rapor hesaplanıyor...</div>
        ) : activeSubTab === "summary" ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    {[
                      { key: "extension", label: "Dahili" },
                      { key: "name", label: "Abone Adı" },
                      { key: "department", label: "Departman" },
                      { key: "inbound_total", label: "Gelen (Cvp/Cvpsız)" },
                      { key: "outbound_total", label: "Giden (Cvp/Cvpsız)" },
                      { key: "internal_total", label: "Dahili İçi" },
                      { key: "total_calls", label: "Toplam Adet" },
                      { key: "answer_rate_pct", label: "Cevaplama %" },
                      { key: "total_talk_sec", label: "Toplam Süre" },
                      { key: "last_call_at", label: "Son Çağrı" }
                    ].map((col) => (
                      <th
                        key={col.key}
                        onClick={() => handleSort(col.key)}
                        className="px-4 py-3 cursor-pointer hover:text-slate-800 dark:hover:text-white select-none whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1">
                          {col.label}
                          <ArrowUpDown size={11} className={sortBy === col.key ? text : "opacity-40"} />
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                        Seçili filtreye uygun abone kaydı bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((row) => (
                      <tr
                        key={row.extension}
                        onClick={() => openSubscriberDetail(row)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 font-mono font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${row.is_online ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"}`}
                              title={row.is_online ? `Çevrimiçi (${row.ip_address || "Aktif"})` : "Çevrimdışı"}
                            />
                            {row.extension}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {row.name}
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {row.department || "-"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-bold text-slate-800 dark:text-white">{row.inbound_total}</span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            (<span className="text-emerald-600 dark:text-emerald-400">{row.inbound_answered}</span> /{" "}
                            <span className="text-rose-500">{row.inbound_missed}</span>)
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-bold text-slate-800 dark:text-white">{row.outbound_total}</span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            (<span className="text-sky-600 dark:text-sky-400">{row.outbound_answered}</span> /{" "}
                            <span>{row.outbound_missed}</span>)
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          {row.internal_total}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-lg font-extrabold ${row.total_calls > 0 ? `${lightBg} ${text}` : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}>
                            {row.total_calls}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-bold">
                          {row.total_calls > 0 ? (
                            <span className={row.answer_rate_pct >= 80 ? "text-emerald-600 dark:text-emerald-400" : row.answer_rate_pct >= 50 ? "text-amber-600 dark:text-amber-400" : "text-rose-500"}>
                              %{row.answer_rate_pct}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {fmtShortClock(row.total_talk_sec)}
                          {row.avg_talk_sec > 0 && (
                            <span className="block text-[10px] text-slate-400">Ort: {fmtDur(row.avg_talk_sec)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {row.last_call_at || <span className="text-amber-500 font-sans font-bold">Hiç Çağrı Yok</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={safePage}
              totalItems={sortedSubscribers.length}
              pageSize={tablePageSize}
              onPageChange={(p) => setTablePage(p)}
              onPageSizeChange={(sz) => {
                setTablePageSize(sz);
                setTablePage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="abone"
            />
          </>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Dahili</th>
                    <th className="px-4 py-3">Abone Adı</th>
                    <th className="px-4 py-3">Departman</th>
                    <th className="px-4 py-3">Kayıt Durumu (SIP / Web)</th>
                    <th className="px-4 py-3">IP Adresi</th>
                    <th className="px-4 py-3">Cihaz / Model</th>
                    <th className="px-4 py-3">Aralıkta Çağrı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-emerald-600 dark:text-emerald-400 font-bold">
                        Harika! Seçili tarih aralığında tüm dahililer en az 1 çağrıda aktif olmuş.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((row) => (
                      <tr key={row.extension} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-extrabold text-slate-900 dark:text-white">{row.extension}</td>
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">{row.name}</td>
                        <td className="px-4 py-3 text-slate-500">{row.department || "-"}</td>
                        <td className="px-4 py-3">
                          {row.is_online ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <Wifi size={12} /> Çevrimiçi (Boşta)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                              <WifiOff size={12} /> Çevrimdışı
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{row.ip_address || "-"}</td>
                        <td className="px-4 py-3 text-[11px] text-slate-500">{row.device_info || "-"}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            0 Çağrı
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={safePage}
              totalItems={passiveList.length}
              pageSize={tablePageSize}
              onPageChange={(p) => setTablePage(p)}
              onPageSizeChange={(sz) => {
                setTablePageSize(sz);
                setTablePage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="pasif dahili"
            />
          </>
        )}
      </div>

      {/* Detaylı Filtreleme Popup Modal (Standard Reports Style) */}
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
                className="p-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-xl transition cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-4">
              {/* Quick Date Presets */}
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
                    { id: "90d", label: "Son 90 Gün" },
                    { id: "month", label: "Bu Ay" }
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyDraftPreset(p.id)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Başlangıç Tarihi
                  </label>
                  <input
                    type="date"
                    value={draftStart}
                    onChange={(e) => setDraftStart(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Bitiş Tarihi
                  </label>
                  <input
                    type="date"
                    value={draftEnd}
                    onChange={(e) => setDraftEnd(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
              </div>

              {/* Direction & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Çağrı Yönü
                  </label>
                  <select
                    value={draftDir}
                    onChange={(e) => setDraftDir(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="all">Tüm Yönler (Gelen + Giden + Dahili)</option>
                    <option value="external">Sadece Dış Hat (Gelen + Giden)</option>
                    <option value="internal">Sadece Dahili İçi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Departman / Lokasyon
                  </label>
                  <select
                    value={draftDept}
                    onChange={(e) => setDraftDept(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="">Tüm Departmanlar</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Search */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Dahili veya Abone Adı Ara
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Örn: 1999 veya Anıl Acar..."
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

      {/* Premium Centered Subscriber Call Details Popup Modal */}
      {selectedSub && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedSub(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Popup Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`w-11 h-11 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center font-mono font-black text-sm shrink-0`}>
                  {selectedSub.extension}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {selectedSub.name}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        selectedSub.is_online
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${selectedSub.is_online ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {selectedSub.is_online ? "Çevrimiçi" : "Çevrimdışı"}
                    </span>
                    {selectedSub.department && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {selectedSub.department}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                    {startDate} — {endDate} • Toplam {selectedSub.total_calls} çağrı
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Mini KPI Cards inside Popup */}
            <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] font-bold uppercase text-slate-400">Gelen</div>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedSub.inbound_total}
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5">
                    ({selectedSub.inbound_answered} cvp / {selectedSub.inbound_missed} cvpsız)
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] font-bold uppercase text-slate-400">Giden</div>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedSub.outbound_total}
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5">
                    ({selectedSub.outbound_answered} cvp / {selectedSub.outbound_missed} cvpsız)
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] font-bold uppercase text-slate-400">Dahili İçi</div>
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {selectedSub.internal_total}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] font-bold uppercase text-slate-400">Toplam Süre</div>
                <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-0.5">
                  {fmtShortClock(selectedSub.total_talk_sec)}
                </div>
              </div>
            </div>

            {/* Detail Toolbar: Quick Direction Filter + Search */}
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "Tümü" },
                  { id: "inbound", label: "Gelen" },
                  { id: "outbound", label: "Giden" },
                  { id: "internal", label: "Dahili" },
                  { id: "missed", label: "Cevapsız" }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setDetailDirFilter(f.id);
                      setDetailPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      detailDirFilter === f.id
                        ? `${bg} text-white shadow-sm`
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Numara veya kişi ara..."
                  value={detailSearch}
                  onChange={(e) => {
                    setDetailSearch(e.target.value);
                    setDetailPage(1);
                  }}
                  className={`pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring} w-52`}
                />
              </div>
            </div>

            {/* Clean Striped Table inside Modal */}
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5">Tarih / Saat</th>
                    <th className="px-5 py-2.5">Yön</th>
                    <th className="px-5 py-2.5">Numara / Kişi</th>
                    <th className="px-5 py-2.5">Durum</th>
                    <th className="px-5 py-2.5 text-right">Konuşma Süresi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                  {pagedDetailCalls.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                        Seçili filtreye uygun çağrı kaydı bulunmuyor.
                      </td>
                    </tr>
                  ) : (
                    pagedDetailCalls.map((c, idx) => (
                      <tr key={c.id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {c.start_time}
                        </td>
                        <td className="px-5 py-2.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              c.direction === "inbound"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : c.direction === "outbound"
                                  ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                                  : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                            }`}
                          >
                            {c.direction === "inbound"
                              ? "Gelen"
                              : c.direction === "outbound"
                                ? "Giden"
                                : c.direction === "internal_in"
                                  ? "Dahili Gelen"
                                  : "Dahili Giden"}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                          {c.peer_name ? (
                            <span>
                              {c.peer_name}{" "}
                              <span className="font-mono text-[11px] text-slate-400">({c.peer_number})</span>
                            </span>
                          ) : (
                            <span className="font-mono">{c.peer_number || "-"}</span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 whitespace-nowrap">
                          {c.answered ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle size={11} /> Cevaplandı
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                              <PhoneMissed size={11} /> Cevapsız
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {c.answered ? fmtDur(c.talk_duration) : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Popup Footer Pagination */}
            <TablePagination
              currentPage={detailSafePage}
              totalItems={filteredDetailCalls.length}
              pageSize={detailPageSize}
              onPageChange={(p) => setDetailPage(p)}
              pageSizeOptions={[10]}
              itemLabel="çağrı"
              className="px-6"
            />
          </div>
        </div>
      )}
    </div>
  );
}
