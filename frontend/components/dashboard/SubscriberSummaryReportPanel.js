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
  Filter,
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
import { formatLocalYmd, getLocalRelativeYmd, getLocalMonthStartYmd } from "../../utils/dateUtils";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";
import {
  ReportChartToggleButton,
  ReportChartGrid,
  DonutChartCard,
  HorizontalRankCard,
  ChartEmptyState,
} from "../reports/ReportChartsKit";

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

export default function SubscriberSummaryReportPanel() {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl();
  const panelRef = useRef(null);

  const toIso = (d) => formatLocalYmd(d);
  const defaultEnd = useMemo(() => formatLocalYmd(), []);
  const defaultStart = useMemo(() => getLocalRelativeYmd(30), []);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [department, setDepartment] = useState("");
  const [subscriberGroup, setSubscriberGroup] = useState("");
  const [direction, setDirection] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedExtensions, setSelectedExtensions] = useState([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Draft filter states inside modal
  const [draftStart, setDraftStart] = useState(defaultStart);
  const [draftEnd, setDraftEnd] = useState(defaultEnd);
  const [draftDept, setDraftDept] = useState("");
  const [draftSubGroup, setDraftSubGroup] = useState("");
  const [draftDir, setDraftDir] = useState("all");
  const [draftSearch, setDraftSearch] = useState("");
  const [draftExtensions, setDraftExtensions] = useState([]);
  const [usersCatalog, setUsersCatalog] = useState([]);

  const [activeSubTab, setActiveSubTab] = useState("summary"); // "summary" | "passive"
  const [showCharts, setShowCharts] = useState(false);
  const [sortBy, setSortBy] = useState("total_calls");
  const [sortDir, setSortDir] = useState("desc");
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(25);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  // Centered detail popup modal state
  const [selectedSub, setSelectedSub] = useState(null);
  const [detailDirFilter, setDetailDirFilter] = useState("all"); // all | inbound | outbound | internal
  const [detailStatusFilter, setDetailStatusFilter] = useState("all"); // all | answered | missed
  const [detailSearch, setDetailSearch] = useState("");
  const [detailPage, setDetailPage] = useState(1);

  const openFilterModal = () => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setDraftDept(department);
    setDraftSubGroup(subscriberGroup);
    setDraftDir(direction);
    setDraftSearch(searchQuery);
    setDraftExtensions(selectedExtensions);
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
    if (preset === "90d") return { start: getLocalRelativeYmd(90, now), end };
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
    setDepartment(draftDept);
    setSubscriberGroup(draftSubGroup);
    setDirection(draftDir);
    setSearchQuery(draftSearch);
    setSelectedExtensions(draftExtensions);
    setTablePage(1);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    setDraftStart(defaultStart);
    setDraftEnd(defaultEnd);
    setDraftDept("");
    setDraftSubGroup("");
    setDraftDir("all");
    setDraftSearch("");
    setDraftExtensions([]);
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setDepartment("");
    setSubscriberGroup("");
    setDirection("all");
    setSearchQuery("");
    setSelectedExtensions([]);
    setTablePage(1);
    setIsFilterOpen(false);
  };

  const hasActiveFilter = Boolean(
    startDate !== defaultStart ||
      endDate !== defaultEnd ||
      department ||
      subscriberGroup ||
      direction !== "all" ||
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

  const subscriberFilterItems = useMemo(() => {
    const stripTrailingExt = (rawName, ext) => {
      const cleaned = String(rawName || "").trim();
      if (!cleaned || !ext) return cleaned;
      const escaped = ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return cleaned.replace(new RegExp(`\\s*\\(\\s*${escaped}\\s*\\)\\s*$`), "").trim();
    };
    const map = new Map();
    (report?.all_subscribers || report?.subscribers || []).forEach((s) => {
      const ext = String(s.extension || "").trim();
      if (!ext) return;
      map.set(ext, {
        id: ext,
        extension: ext,
        name: stripTrailingExt(s.name, ext) || `Dahili ${ext}`,
      });
    });
    (usersCatalog || []).forEach((u) => {
      const ext = String(u.extension || "").trim();
      if (!ext || !/\d/.test(ext) || map.has(ext)) return;
      map.set(ext, {
        id: ext,
        extension: ext,
        name: stripTrailingExt(u.full_name || u.name, ext) || `Dahili ${ext}`,
      });
    });
    return Array.from(map.values()).sort((a, b) =>
      String(a.extension).localeCompare(String(b.extension), "tr", { numeric: true })
    );
  }, [report?.all_subscribers, report?.subscribers, usersCatalog]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        direction,
        ...(department ? { department } : {}),
        ...(subscriberGroup ? { subscriber_group: subscriberGroup } : {}),
        ...(selectedExtensions.length > 0 ? { extensions: selectedExtensions.join(",") } : {}),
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
  }, [API_BASE, startDate, endDate, department, subscriberGroup, direction, selectedExtensions, searchQuery]);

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
      "Abone Grupları": Array.isArray(r.subscriber_groups) && r.subscriber_groups.length ? r.subscriber_groups.join(", ") : "-",
      "Durum": r.is_online ? "Çevrimiçi" : "Çevrimdışı",
      "Gelen Toplam": r.inbound_total,
      "Gelen Cevaplanan": r.inbound_answered,
      "Gelen Cevapsız": r.inbound_missed,
      "Giden Toplam": r.outbound_total,
      "Giden Cevaplanan": r.outbound_answered,
      "Giden Cevapsız": r.outbound_missed,
      "Dahili İçi Toplam": r.internal_total,
      "Dahili İçi Cevaplanan": r.internal_answered || 0,
      "Dahili İçi Cevapsız": r.internal_missed || 0,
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

  const openSubscriberDetail = (row, initialDir = "all", initialStatus = "all") => {
    setSelectedSub(row);
    setDetailDirFilter(initialDir);
    setDetailStatusFilter(initialStatus);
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
      if (detailStatusFilter === "answered" && !c.answered) return false;
      if (detailStatusFilter === "missed" && c.answered) return false;
      if (
        sq &&
        !String(c.peer_number || "").toLowerCase().includes(sq) &&
        !String(c.peer_name || "").toLowerCase().includes(sq)
      ) {
        return false;
      }
      return true;
    });
  }, [selectedSub, detailDirFilter, detailStatusFilter, detailSearch]);

  const handleExportDetailExcel = () => {
    if (!selectedSub || filteredDetailCalls.length === 0) return;
    const dirLabelMap = {
      inbound: "Gelen",
      outbound: "Giden",
      internal_in: "Dahili Gelen",
      internal_out: "Dahili Giden",
    };
    const rows = filteredDetailCalls.map((c) => ({
      "Dahili": selectedSub.extension,
      "Abone Adı": selectedSub.name || "-",
      "Tarih / Saat": c.start_time || "-",
      "Yön": dirLabelMap[c.direction] || c.direction || "-",
      "Numara": c.peer_number || "-",
      "Kişi / Karşı Taraf": c.peer_name || "-",
      "Durum": c.answered ? "Cevaplandı" : "Cevapsız",
      "Konuşma Süresi (sn)": c.answered ? Number(c.talk_duration || 0) : 0,
      "Konuşma Süresi": c.answered ? fmtDur(c.talk_duration) : "-",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, `Dahili_${selectedSub.extension}`.slice(0, 31));
    const dirSlugMap = { all: "Tumu", inbound: "Gelen", outbound: "Giden", internal: "Dahili" };
    const stSlugMap = { all: "", answered: "_Cevaplanan", missed: "_Cevapsiz" };
    const filterSlug = `${dirSlugMap[detailDirFilter] || "Tumu"}${stSlugMap[detailStatusFilter] || ""}`;
    XLSX.writeFile(wb, `Abone_${selectedSub.extension}_${filterSlug}_${startDate}_${endDate}.xlsx`);
  };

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
    internal_answered: 0,
    internal_missed: 0,
    total_talk_sec: 0,
    avg_talk_sec: 0,
    overall_answer_rate_pct: 0
  };

  const departments = report?.departments || [];
  const subscriberGroups = report?.subscriber_groups || [];

  useStageRevealObserver(panelRef, `subscriber-summary-${showCharts ? "charts" : "table"}-${loading ? "loading" : "ready"}`);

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
            <ReportChartToggleButton
              showCharts={showCharts}
              onToggle={() => setShowCharts((prev) => !prev)}
              titleOff="Abone Özeti Grafik Görünümü"
            />
            {!showCharts && (
              <TableColumnGearButton
                containerRef={panelRef}
                storageKey={`subscriber_summary_${activeSubTab}`}
                refreshKey={`${activeSubTab}_${Boolean(report)}_${loading}`}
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
            {subscriberGroup && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                Abone Grubu: {subscriberGroups.find((g) => String(g.id) === String(subscriberGroup) || g.name === subscriberGroup)?.name || subscriberGroup}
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
            Cevap: <strong className="text-indigo-600 dark:text-indigo-400"><AnimatedMetricText value={summary.internal_answered || 0} /></strong> • Cevapsız: <strong className="text-rose-500"><AnimatedMetricText value={summary.internal_missed || 0} /></strong>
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

      {/* Sub-Tabs & Table OR Chart View */}
      {showCharts ? (
        loading ? (
          <div className={`p-12 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} text-center text-sm text-slate-400`}>
            Rapor hesaplanıyor...
          </div>
        ) : sortedSubscribers.length === 0 && passiveList.length === 0 ? (
          <ChartEmptyState />
        ) : (
          <ReportChartGrid embedded>
            <DonutChartCard
              title="Çağrı Yönü Dağılımı"
              subtitle="Abonelerin toplam gelen, giden ve dahili çağrı payları"
              badge={`${summary.total_calls || 0} Çağrı`}
              centerValue={summary.total_calls || 0}
              centerLabel="Toplam"
              segments={[
                { label: "Gelen Çağrılar", value: summary.inbound_total || 0, color: "#10b981", dot: "bg-emerald-500" },
                { label: "Giden Çağrılar", value: summary.outbound_total || 0, color: "#0ea5e9", dot: "bg-sky-500" },
                { label: "Dahili İçi", value: summary.internal_total || 0, color: "#8b5cf6", dot: "bg-violet-500" },
              ]}
            />
            <DonutChartCard
              title="Aktif vs. Pasif Abone Dağılımı"
              subtitle="Seçili aralıkta çağrı trafiği olan ve hiç olmayan dahililer"
              badge={`Cevaplama: %${summary.overall_answer_rate_pct || 0}`}
              badgeTone="emerald"
              centerValue={summary.total_subscribers || 0}
              centerLabel="Abone"
              segments={[
                { label: "Aktif Aboneler", value: summary.active_subscribers || 0, color: "#10b981", dot: "bg-emerald-500" },
                { label: "Pasif (Çağrısız) Dahililer", value: summary.passive_subscribers || 0, color: "#f59e0b", dot: "bg-amber-500" },
              ]}
            />
            <HorizontalRankCard
              title="En Yoğun Aboneler (Çağrı Hacmi)"
              subtitle="İlk 8 abone — cevaplanan / cevapsız kırılımı"
              badge={`İlk ${Math.min(8, sortedSubscribers.length)} Abone`}
              items={[...sortedSubscribers]
                .sort((a, b) => (Number(b.total_calls) || 0) - (Number(a.total_calls) || 0))
                .slice(0, 8)
                .map((r) => {
                  const ans = (Number(r.inbound_answered) || 0) + (Number(r.outbound_answered) || 0) + (Number(r.internal_answered) || 0);
                  return {
                    key: r.extension,
                    label: `${r.extension} • ${r.name || "Abone"}`,
                    value: Number(r.total_calls) || 0,
                    primaryValue: ans,
                    valueText: `${r.total_calls || 0}`,
                    subText: `(%${r.answer_rate_pct || 0} cevap)`,
                  };
                })}
            />
            <HorizontalRankCard
              title="En Uzun Konuşma Süresi (İlk 8)"
              subtitle="Toplam konuşma süresi ve çağrı başı ortalama"
              badge={fmtShortClock(summary.total_talk_sec)}
              items={[...sortedSubscribers]
                .sort((a, b) => (Number(b.total_talk_sec) || 0) - (Number(a.total_talk_sec) || 0))
                .slice(0, 8)
                .map((r) => ({
                  key: r.extension,
                  label: `${r.extension} • ${r.name || "Abone"}`,
                  value: Number(r.total_talk_sec) || 0,
                  valueText: fmtShortClock(r.total_talk_sec),
                  subText: `(Ort. ${fmtDur(r.avg_talk_sec)})`,
                  subTextClass: "text-slate-400",
                }))}
            />
          </ReportChartGrid>
        )
      ) : (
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
                      { key: "internal_total", label: "Dahili İçi (Cvp/Cvpsız)" },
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
                        <td
                          className="px-4 py-3 whitespace-nowrap"
                          onClick={(e) => {
                            e.stopPropagation();
                            openSubscriberDetail(row, "inbound", "all");
                          }}
                          title="Gelen çağrıları görüntüle"
                        >
                          <span className="font-bold text-slate-800 dark:text-white hover:underline">{row.inbound_total}</span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            (
                            <span
                              className="text-emerald-600 dark:text-emerald-400 hover:underline px-0.5"
                              title="Cevaplanan gelen çağrılar"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSubscriberDetail(row, "inbound", "answered");
                              }}
                            >
                              {row.inbound_answered}
                            </span>{" "}
                            /{" "}
                            <span
                              className="text-rose-500 hover:underline px-0.5"
                              title="Cevapsız gelen çağrılar"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSubscriberDetail(row, "inbound", "missed");
                              }}
                            >
                              {row.inbound_missed}
                            </span>
                            )
                          </span>
                        </td>
                        <td
                          className="px-4 py-3 whitespace-nowrap"
                          onClick={(e) => {
                            e.stopPropagation();
                            openSubscriberDetail(row, "outbound", "all");
                          }}
                          title="Giden çağrıları görüntüle"
                        >
                          <span className="font-bold text-slate-800 dark:text-white hover:underline">{row.outbound_total}</span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            (
                            <span
                              className="text-sky-600 dark:text-sky-400 hover:underline px-0.5"
                              title="Cevaplanan giden çağrılar"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSubscriberDetail(row, "outbound", "answered");
                              }}
                            >
                              {row.outbound_answered}
                            </span>{" "}
                            /{" "}
                            <span
                              className="text-rose-500 hover:underline px-0.5"
                              title="Cevapsız giden çağrılar"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSubscriberDetail(row, "outbound", "missed");
                              }}
                            >
                              {row.outbound_missed}
                            </span>
                            )
                          </span>
                        </td>
                        <td
                          className="px-4 py-3 whitespace-nowrap"
                          onClick={(e) => {
                            e.stopPropagation();
                            openSubscriberDetail(row, "internal", "all");
                          }}
                          title="Dahili çağrıları görüntüle"
                        >
                          <span className="font-bold text-slate-800 dark:text-white hover:underline">{row.internal_total}</span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            (
                            <span
                              className="text-indigo-600 dark:text-indigo-400 hover:underline px-0.5"
                              title="Cevaplanan dahili çağrılar"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSubscriberDetail(row, "internal", "answered");
                              }}
                            >
                              {row.internal_answered || 0}
                            </span>{" "}
                            /{" "}
                            <span
                              className="text-rose-500 hover:underline px-0.5"
                              title="Cevapsız dahili çağrılar"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSubscriberDetail(row, "internal", "missed");
                              }}
                            >
                              {row.internal_missed || 0}
                            </span>
                            )
                          </span>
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
      )}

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
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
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

              {/* Date Range */}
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

              {/* Direction, Department & Subscriber Group */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Abone Grubu
                  </label>
                  <select
                    value={draftSubGroup}
                    onChange={(e) => setDraftSubGroup(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="">Tüm Abone Grupları</option>
                    {subscriberGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.member_count || 0})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Users / Extensions Multi-Select DualListBox */}
              <DualListBox
                title="Kullanıcılar / Dahililer"
                availableItems={subscriberFilterItems}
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
                    {startDate} — {endDate} •{" "}
                    {detailDirFilter !== "all" || detailStatusFilter !== "all" || detailSearch.trim()
                      ? `Filtreli: ${filteredDetailCalls.length} / Toplam ${selectedSub.total_calls} çağrı`
                      : `Toplam ${selectedSub.total_calls} çağrı`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportDetailExcel}
                  disabled={filteredDetailCalls.length === 0}
                  title={`Filtrelenmiş Listeyi Excel Olarak İndir (${filteredDetailCalls.length} çağrı)`}
                  aria-label="Filtrelenmiş çağrı listesini indir"
                  className={`h-8 w-8 rounded-full border ${lightBg} ${text} ${borderLight} hover:opacity-90 flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
                >
                  <Download size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSub(null)}
                  title="Kapat"
                  aria-label="Kapat"
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Mini KPI Cards inside Popup */}
            <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div
                onClick={() => {
                  setDetailDirFilter("inbound");
                  setDetailStatusFilter("all");
                  setDetailPage(1);
                }}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="text-[10px] font-bold uppercase text-slate-400">Gelen</div>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedSub.inbound_total}
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5">
                    ({selectedSub.inbound_answered} cvp / {selectedSub.inbound_missed} cvpsız)
                  </span>
                </div>
              </div>
              <div
                onClick={() => {
                  setDetailDirFilter("outbound");
                  setDetailStatusFilter("all");
                  setDetailPage(1);
                }}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="text-[10px] font-bold uppercase text-slate-400">Giden</div>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedSub.outbound_total}
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5">
                    ({selectedSub.outbound_answered} cvp / {selectedSub.outbound_missed} cvpsız)
                  </span>
                </div>
              </div>
              <div
                onClick={() => {
                  setDetailDirFilter("internal");
                  setDetailStatusFilter("all");
                  setDetailPage(1);
                }}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="text-[10px] font-bold uppercase text-slate-400">Dahili İçi</div>
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {selectedSub.internal_total}
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5">
                    ({selectedSub.internal_answered || 0} cvp / {selectedSub.internal_missed || 0} cvpsız)
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] font-bold uppercase text-slate-400">Toplam Süre</div>
                <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-0.5">
                  {fmtShortClock(selectedSub.total_talk_sec)}
                </div>
              </div>
            </div>

            {/* Detail Toolbar: Quick Direction Filter + Status Filter + Search */}
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "Tümü" },
                  { id: "inbound", label: "Gelen" },
                  { id: "outbound", label: "Giden" },
                  { id: "internal", label: "Dahili" }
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
                <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                {[
                  { id: "all", label: "Tüm Durumlar" },
                  { id: "answered", label: "Cevaplandı" },
                  { id: "missed", label: "Cevapsız" }
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setDetailStatusFilter(st.id);
                      setDetailPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      detailStatusFilter === st.id
                        ? `${bg} text-white shadow-sm`
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {st.label}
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
