import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Building2,
  Users,
  MapPin,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneCall,
  PhoneForwarded,
  Clock,
  Download,
  RefreshCw,
  Search,
  Filter,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  ChevronLeft,
  X,
  CheckCircle2,
  PhoneMissed,
  Wifi,
  WifiOff,
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import TablePagination from "../ui/TablePagination";
import TableColumnGearButton from "../common/TableColumnGearButton";
import DateTimePickerInput from "../common/DateTimePickerInput";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";
import {
  ReportChartToggleButton,
  ReportChartGrid,
  DonutChartCard,
  HorizontalRankCard,
  ChartEmptyState,
} from "./ReportChartsKit";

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

function defaultRange() {
  const now = new Date();
  const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const toYmd = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { start: toYmd(past), end: toYmd(now) };
}

const DualListBox = ({
  title,
  availableItems,
  selectedIds,
  onChangeSelectedIds,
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
    String(i.name || "").toLowerCase().includes(availableSearch.toLowerCase())
  );
  const filteredSelected = selectedItems.filter((i) =>
    String(i.name || "").toLowerCase().includes(selectedSearch.toLowerCase())
  );

  const toggleAvailable = (id) =>
    setCheckedAvailable((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelected = (id) =>
    setCheckedSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const moveRight = (e) => {
    e.preventDefault();
    if (!checkedAvailable.length) return;
    onChangeSelectedIds([...selectedIds, ...checkedAvailable]);
    setCheckedAvailable([]);
  };
  const moveLeft = (e) => {
    e.preventDefault();
    if (!checkedSelected.length) return;
    onChangeSelectedIds(selectedIds.filter((id) => !checkedSelected.includes(id)));
    setCheckedSelected([]);
  };

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-3 w-full">
        <div className={`flex-1 rounded-xl flex flex-col overflow-hidden h-[190px] border ${borderLight} ${lightBg}`}>
          <div className={`flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 ${borderLight}`}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={checkedAvailable.length === filteredAvailable.length && filteredAvailable.length > 0}
                onChange={(e) => setCheckedAvailable(e.target.checked ? filteredAvailable.map((i) => i.id) : [])}
                className={`w-4 h-4 rounded border-slate-300 focus:${ring}`}
              />
              {filteredAvailable.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Müsait</span>
          </div>
          <div className={`p-2 border-b ${borderLight}`}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Arama..."
                value={availableSearch}
                onChange={(e) => setAvailableSearch(e.target.value)}
                className={`w-full pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 ${borderLight}`}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1 space-y-0.5">
            {filteredAvailable.map((item) => (
              <div
                key={item.id}
                onClick={() => toggleAvailable(item.id)}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${
                  checkedAvailable.includes(item.id) ? lightBg : ""
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checkedAvailable.includes(item.id)}
                    onChange={() => toggleAvailable(item.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-3.5 h-3.5 rounded border-slate-300"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-2">{item.member_count || 0} üye</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-row md:flex-col items-center justify-center gap-2 px-1">
          <button
            type="button"
            onClick={moveRight}
            disabled={!checkedAvailable.length}
            className={`p-2 rounded-lg border bg-slate-50 dark:bg-slate-800 ${borderLight} ${
              checkedAvailable.length
                ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700"
                : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
            }`}
            title="Seçiliye Ekle"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={moveLeft}
            disabled={!checkedSelected.length}
            className={`p-2 rounded-lg border bg-slate-50 dark:bg-slate-800 ${borderLight} ${
              checkedSelected.length
                ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700"
                : "text-slate-300 dark:text-slate-600 cursor-not-allowed"
            }`}
            title="Seçiliden Çıkar"
          >
            <ChevronLeft size={16} />
          </button>
        </div>

        <div className={`flex-1 rounded-xl flex flex-col overflow-hidden h-[190px] border ${borderLight} ${lightBg}`}>
          <div className={`flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 ${borderLight}`}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={checkedSelected.length === filteredSelected.length && filteredSelected.length > 0}
                onChange={(e) => setCheckedSelected(e.target.checked ? filteredSelected.map((i) => i.id) : [])}
                className={`w-4 h-4 rounded border-slate-300 focus:${ring}`}
              />
              {filteredSelected.length} Seçili
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Filtrelenen</span>
          </div>
          <div className={`p-2 border-b ${borderLight}`}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Arama..."
                value={selectedSearch}
                onChange={(e) => setSelectedSearch(e.target.value)}
                className={`w-full pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 ${borderLight}`}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1 space-y-0.5">
            {filteredSelected.map((item) => (
              <div
                key={item.id}
                onClick={() => toggleSelected(item.id)}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${
                  checkedSelected.includes(item.id) ? lightBg : ""
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checkedSelected.includes(item.id)}
                    onChange={() => toggleSelected(item.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-3.5 h-3.5 rounded border-slate-300"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-2">{item.member_count || 0} üye</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const TAB_ITEMS = [
  { id: "departments", label: "Departmanlar", icon: Building2 },
  { id: "subscriber_groups", label: "Abone Grupları", icon: Users },
  { id: "locations", label: "Lokasyonlar", icon: MapPin },
  { id: "pickup", label: "Çağrı Toplama (*8)", icon: PhoneForwarded },
];

const GROUP_COLUMNS = [
  { id: "name", label: "Birim / Grup", defaultVisible: true },
  { id: "members", label: "Üye Durumu", defaultVisible: true },
  { id: "inbound", label: "Gelen", defaultVisible: true },
  { id: "outbound", label: "Giden", defaultVisible: true },
  { id: "internal", label: "Dahili", defaultVisible: true },
  { id: "total_calls", label: "Toplam", defaultVisible: true },
  { id: "answer_rate_pct", label: "Cevaplama %", defaultVisible: true },
  { id: "total_talk_sec", label: "Konuşma Süresi", defaultVisible: true },
  { id: "avg_ring_sec", label: "Ort. Çalma", defaultVisible: true },
];

export default function DepartmentGroupReportPanel({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);
  const panelRef = useRef(null);

  const initDates = useMemo(() => defaultRange(), []);
  const [startDate, setStartDate] = useState(initDates.start);
  const [endDate, setEndDate] = useState(initDates.end);
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("23:59");
  const [direction, setDirection] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);

  const [draftStartDate, setDraftStartDate] = useState(initDates.start);
  const [draftEndDate, setDraftEndDate] = useState(initDates.end);
  const [draftStartTime, setDraftStartTime] = useState("00:00");
  const [draftEndTime, setDraftEndTime] = useState("23:59");
  const [draftDirection, setDraftDirection] = useState("all");
  const [draftSearchQuery, setDraftSearchQuery] = useState("");
  const [draftSelectedGroupIds, setDraftSelectedGroupIds] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState("departments");
  const [showCharts, setShowCharts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);

  const [sortBy, setSortBy] = useState("total_calls");
  const [sortDir, setSortDir] = useState("desc");
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(25);
  const [detailGroupModal, setDetailGroupModal] = useState(null);
  const [detailGroupTab, setDetailGroupTab] = useState("members");
  const [drilldownModal, setDrilldownModal] = useState(null);

  const [visibleCols, setVisibleCols] = useState(() => {
    const obj = {};
    GROUP_COLUMNS.forEach((c) => {
      obj[c.id] = c.defaultVisible;
    });
    return obj;
  });

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        start_time: startTime,
        end_time: endTime,
        direction,
        ...(searchQuery.trim() ? { search: searchQuery.trim() } : {}),
        ...(selectedGroupIds.length > 0 ? { group_ids: selectedGroupIds.join(",") } : {}),
      });
      const res = await tenantFetch(`${API_BASE}/api/reports/group-summary?${qs.toString()}`);
      if (res.ok) {
        setReport(await res.json());
      }
    } catch (e) {
      console.error("Group summary report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, startTime, endTime, direction, searchQuery, selectedGroupIds]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  useEffect(() => {
    setTablePage(1);
  }, [activeTab, sortBy, sortDir, searchQuery, selectedGroupIds]);

  useStageRevealObserver(panelRef, `group-report-${activeTab}-${showCharts ? "charts" : "table"}-${loading ? "loading" : "ready"}`);

  const openFilterModal = () => {
    setDraftStartDate(startDate);
    setDraftEndDate(endDate);
    setDraftStartTime(startTime);
    setDraftEndTime(endTime);
    setDraftDirection(direction);
    setDraftSearchQuery(searchQuery);
    setDraftSelectedGroupIds(selectedGroupIds);
    setIsFilterModalOpen(true);
  };

  const applyFilterModal = () => {
    setStartDate(draftStartDate);
    setEndDate(draftEndDate);
    setStartTime(draftStartTime);
    setEndTime(draftEndTime);
    setDirection(draftDirection);
    setSearchQuery(draftSearchQuery);
    setSelectedGroupIds(draftSelectedGroupIds);
    setIsFilterModalOpen(false);
  };

  const resetFilters = () => {
    const d = defaultRange();
    setStartDate(d.start);
    setEndDate(d.end);
    setStartTime("00:00");
    setEndTime("23:59");
    setDirection("all");
    setSearchQuery("");
    setSelectedGroupIds([]);
  };

  const activeFilterCount =
    (direction !== "all" ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0) +
    (selectedGroupIds.length > 0 ? 1 : 0) +
    (startTime !== "00:00" || endTime !== "23:59" ? 1 : 0);

  const summary = report?.summary || {};
  const activeRawList = useMemo(() => {
    if (activeTab === "departments") return report?.departments || [];
    if (activeTab === "subscriber_groups") return report?.subscriber_groups || [];
    if (activeTab === "locations") return report?.locations || [];
    return report?.pickup_items || [];
  }, [report, activeTab]);

  const activeCatalog = useMemo(() => {
    if (activeTab === "subscriber_groups") return report?.catalogs?.subscriber_groups || [];
    if (activeTab === "locations") return report?.catalogs?.locations || [];
    return report?.catalogs?.departments || [];
  }, [report, activeTab]);

  const sortedRows = useMemo(() => {
    if (activeTab === "pickup") return activeRawList;
    const list = [...activeRawList];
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
  }, [activeRawList, activeTab, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / tablePageSize));
  const safePage = Math.min(tablePage, totalPages);
  const pagedRows = sortedRows.slice((safePage - 1) * tablePageSize, safePage * tablePageSize);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((p) => (p === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const renderSortIcon = (col) => {
    if (sortBy !== col) return <ArrowUpDown size={11} className="inline ml-1 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp size={11} className={`inline ml-1 ${text}`} />
    ) : (
      <ArrowDown size={11} className={`inline ml-1 ${text}`} />
    );
  };

  const openDrilldown = (row, metricKey, titleLabel) => {
    const allCalls = Array.isArray(row?.recent_calls) ? row.recent_calls : [];
    const filtered = allCalls.filter((c) => {
      const d = String(c.direction || "");
      const ans = Boolean(c.answered);
      if (metricKey === "inbound_total") return d === "inbound";
      if (metricKey === "inbound_answered") return d === "inbound" && ans;
      if (metricKey === "inbound_missed") return d === "inbound" && !ans;
      if (metricKey === "outbound_total") return d === "outbound";
      if (metricKey === "outbound_answered") return d === "outbound" && ans;
      if (metricKey === "outbound_missed") return d === "outbound" && !ans;
      if (metricKey === "internal_total") return d === "internal" || d === "internal_in" || d === "internal_out";
      if (metricKey === "internal_answered") return (d === "internal" || d === "internal_in" || d === "internal_out") && ans;
      if (metricKey === "internal_missed") return (d === "internal" || d === "internal_in" || d === "internal_out") && !ans;
      if (metricKey === "pickup") return Boolean(c.is_pickup);
      return true;
    });
    setDrilldownModal({
      groupName: row.name,
      metricLabel: titleLabel,
      calls: filtered,
    });
  };

  const handleExportGroupDetailExcel = () => {
    if (!detailGroupModal) return;
    const wb = XLSX.utils.book_new();
    const memberRows = (detailGroupModal.members || []).map((m) => ({
      "Dahili": m.extension,
      "Abone Adı": m.name,
      "Durum": m.is_online ? "Çevrimiçi" : "Çevrimdışı",
      "Gelen Toplam": m.inbound_total,
      "Gelen Cevaplanan": m.inbound_answered,
      "Gelen Cevapsız": m.inbound_missed,
      "Giden Toplam": m.outbound_total,
      "Giden Cevaplanan": m.outbound_answered,
      "Giden Cevapsız": m.outbound_missed,
      "Dahili Toplam": m.internal_total,
      "Dahili Cevaplanan": m.internal_answered,
      "Dahili Cevapsız": m.internal_missed,
      "Pickup (*8)": m.pickup_count || 0,
      "Toplam Çağrı": m.total_calls,
      "Cevaplama (%)": m.answer_rate_pct,
      "Konuşma": fmtDur(m.total_talk_sec),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(memberRows.length ? memberRows : [{ Bilgi: "Üye yok" }]), "Üye Kırılımı");
    const dirLabel = (d) =>
      d === "inbound" ? "Gelen" : d === "outbound" ? "Giden" : d === "internal_in" ? "Dahili (Gelen)" : d === "internal_out" ? "Dahili (Giden)" : "Dahili (Grup İçi)";
    const callRows = (detailGroupModal.recent_calls || []).map((c) => ({
      "Tarih / Saat": c.start_time || "-",
      "Yön": dirLabel(c.direction),
      "Grup Üyesi": c.member_name ? `${c.member_name} (${c.member_ext})` : c.member_ext || "-",
      "Karşı Taraf": c.peer_name ? `${c.peer_name} (${c.peer_number})` : c.peer_number || "-",
      "Durum": c.answered ? (c.is_pickup ? "Cevaplandı (Pickup *8)" : "Cevaplandı") : "Cevapsız",
      "Çalma (sn)": c.ring_duration || 0,
      "Konuşma": fmtDur(c.talk_duration),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(callRows.length ? callRows : [{ Bilgi: "Çağrı yok" }]), "Çağrı Detayları");
    const safeName = String(detailGroupModal.name || "grup").replace(/[^\w\u00C0-\u024F-]+/g, "_");
    XLSX.writeFile(wb, `detay_${safeName}_${startDate}_${endDate}.xlsx`);
  };

  const handleExportDrilldownExcel = () => {
    if (!drilldownModal) return;
    const wb = XLSX.utils.book_new();
    const dirLabel = (d) =>
      d === "inbound"
        ? "Gelen"
        : d === "outbound"
        ? "Giden"
        : d === "internal_in"
        ? "Dahili (Gelen)"
        : d === "internal_out"
        ? "Dahili (Giden)"
        : "Dahili (Grup İçi)";
    const rows = (drilldownModal.calls || []).map((c) => ({
      "Tarih / Saat": c.start_time || "-",
      "Yön": dirLabel(c.direction),
      "Grup Üyesi": c.member_name ? `${c.member_name} (${c.member_ext})` : c.member_ext || "-",
      "Karşı Taraf": c.peer_name ? `${c.peer_name} (${c.peer_number})` : c.peer_number || "-",
      "Durum": c.answered ? (c.is_pickup ? "Cevaplandı (Pickup *8)" : "Cevaplandı") : "Cevapsız",
      "Orijinal Hedef (Pickup)": c.is_pickup && c.original_callee ? c.original_callee : "-",
      "Çalma Süresi (sn)": c.ring_duration || 0,
      "Konuşma Süresi": fmtDur(c.talk_duration),
    }));
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Bilgi: "Kayıt bulunamadı" }]);
    XLSX.utils.book_append_sheet(wb, ws, "Detay Çağrılar");
    const safeName = String(drilldownModal.groupName || "grup").replace(/[^\w\u00C0-\u024F-]+/g, "_");
    XLSX.writeFile(wb, `detay_${safeName}_${startDate}_${endDate}.xlsx`);
  };

  const handleExportMainExcel = () => {
    if (!report) return;
    const wb = XLSX.utils.book_new();
    const mapGroupRows = (arr, colName) =>
      (arr || []).map((r) => ({
        [colName]: r.name,
        "Toplam Üye": r.member_count,
        "Aktif Üye": r.active_member_count,
        "Pasif Üye": r.passive_member_count,
        "Gelen Toplam": r.inbound_total,
        "Gelen Cevaplanan": r.inbound_answered,
        "Gelen Cevapsız": r.inbound_missed,
        "Giden Toplam": r.outbound_total,
        "Giden Cevaplanan": r.outbound_answered,
        "Giden Cevapsız": r.outbound_missed,
        "Dahili Toplam": r.internal_total,
        "Dahili Cevaplanan": r.internal_answered,
        "Dahili Cevapsız": r.internal_missed,
        "Çekilen (Pickup *8)": r.pickup_count || 0,
        "Toplam Çağrı": r.total_calls,
        "Cevaplama Oranı (%)": r.answer_rate_pct,
        "Toplam Konuşma": fmtDur(r.total_talk_sec),
        "Ort. Konuşma": fmtDur(r.avg_talk_sec),
        "Ort. Çalma (sn)": r.avg_ring_sec || 0,
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapGroupRows(report.departments, "Departman")), "Departmanlar");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapGroupRows(report.subscriber_groups, "Abone Grubu")), "Abone Grupları");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapGroupRows(report.locations, "Lokasyon")), "Lokasyonlar");
    const pkRows = (report.pickup_items || []).map((p) => ({
      "Tarih / Saat": p.start_time || "-",
      "Arayan": p.caller_name ? `${p.caller_name} (${p.caller_number})` : p.caller_number,
      "Orijinal Hedef": `${p.original_callee_name} (${p.original_callee})`,
      "Orijinal Departman": p.original_department || "-",
      "Çağrıyı Çeken": `${p.picker_name} (${p.picker_extension})`,
      "Çeken Departman": p.picker_department || "-",
      "Toplama Grubu": p.pickup_group || "-",
      "Konuşma Süresi": fmtDur(p.talk_seconds),
    }));
    if (pkRows.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pkRows), "Çağrı Toplama");
    }
    XLSX.writeFile(wb, `departman_abone_grubu_raporu_${startDate}_${endDate}.xlsx`);
  };

  const tabMeta =
    activeTab === "subscriber_groups"
      ? { total: summary.subscriber_groups_total || 0, active: summary.subscriber_groups_active || 0, label: "Abone Grubu" }
      : activeTab === "locations"
      ? { total: summary.locations_total || 0, active: summary.locations_active || 0, label: "Lokasyon" }
      : activeTab === "pickup"
      ? { total: summary.total_picked_calls || 0, active: summary.active_pickers_count || 0, label: "Çekilen Çağrı" }
      : { total: summary.departments_total || 0, active: summary.departments_active || 0, label: "Departman" };

  return (
    <div ref={panelRef} className="w-full min-w-0 space-y-5 aida-panel-enter">
      {/* Header Card */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-xl ${lightBg} ${lightText} flex items-center justify-center shrink-0`}>
              <Building2 size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                Departman &amp; Abone Grubu Raporu
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Departman, abone grubu, lokasyon ve çağrı toplama (*8) bazlı gelen, giden ve dahili trafik özeti
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportChartToggleButton active={showCharts} onToggle={() => setShowCharts((v) => !v)} />

            <button
              type="button"
              onClick={openFilterModal}
              className={`relative h-9 px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                activeFilterCount > 0
                  ? `${lightBg} ${lightText} ${border}`
                  : `bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 ${borderLight} hover:bg-slate-50 dark:hover:bg-slate-800`
              }`}
              title="Tarih, Yön ve Birim Filtreleri"
            >
              <Filter size={14} />
              <span>Filtrele</span>
              {activeFilterCount > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold text-white ${bg}`}>
                  {activeFilterCount}
                </span>
              )}
            </button>

            {activeTab !== "pickup" && (
              <TableColumnGearButton
                storageKey={`group_summary_cols_${activeTab}`}
                columns={GROUP_COLUMNS}
                visibleCols={visibleCols}
                onChangeVisibleCols={setVisibleCols}
              />
            )}

            <button
              type="button"
              onClick={handleExportMainExcel}
              disabled={loading || !report}
              className={`h-9 px-3 rounded-xl text-xs font-bold border ${borderLight} bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40`}
              title="Tüm Sekmeleri Excel Olarak İndir"
            >
              <Download size={14} />
              <span className="hidden sm:inline">Excel</span>
            </button>

            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className={`h-9 w-9 rounded-xl ${bg} ${hover} text-white flex items-center justify-center shadow-sm transition-all cursor-pointer disabled:opacity-50`}
              title="Raporu Yenile"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Active Filter Summary Strip */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
            Tarih: {startDate} {startTime} — {endDate} {endTime}
          </span>
          {direction !== "all" && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
              Yön: {direction === "external" ? "Sadece Dış Hat" : "Sadece Dahili"}
            </span>
          )}
          {selectedGroupIds.length > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
              Seçili Birim/Grup: {selectedGroupIds.length}
            </span>
          )}
          {searchQuery.trim() && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
              Arama: &ldquo;{searchQuery.trim()}&rdquo;
            </span>
          )}
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Filtreleri Temizle
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>{tabMeta.label}</span>
            <Building2 size={15} className={text} />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={tabMeta.total} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {activeTab === "pickup" ? (
              <span>
                Toplayan Personel: <strong className={text}>{tabMeta.active}</strong>
              </span>
            ) : (
              <span>
                Aktif: <strong className="text-emerald-600 dark:text-emerald-400">{tabMeta.active}</strong> • Pasif:{" "}
                <strong className="text-amber-600 dark:text-amber-400">{Math.max(0, tabMeta.total - tabMeta.active)}</strong>
              </span>
            )}
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Gelen Çağrı</span>
            <PhoneIncoming size={15} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.unique_inbound_total || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-emerald-600 dark:text-emerald-400">{summary.unique_inbound_answered || 0}</strong> • Cevapsız:{" "}
            <strong className="text-rose-500">{summary.unique_inbound_missed || 0}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Giden Çağrı</span>
            <PhoneOutgoing size={15} className="text-sky-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.unique_outbound_total || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-sky-600 dark:text-sky-400">{summary.unique_outbound_answered || 0}</strong> • Cevapsız:{" "}
            <strong>{summary.unique_outbound_missed || 0}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Dahili Görüşme</span>
            <PhoneCall size={15} className="text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            <AnimatedMetricText value={summary.unique_internal_total || 0} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-indigo-600 dark:text-indigo-400">{summary.unique_internal_answered || 0}</strong> • Cevapsız:{" "}
            <strong className="text-rose-500">{summary.unique_internal_missed || 0}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Konuşma &amp; Cevap %</span>
            <Clock size={15} className={text} />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5 font-mono">
            <AnimatedMetricText value={fmtShortClock(summary.unique_talk_sec || 0)} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
            <span>Ort: <strong>{fmtDur(summary.avg_talk_sec || 0)}</strong></span>
            <span>•</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">%{summary.overall_answer_rate_pct || 0}</span>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={`inline-flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          {TAB_ITEMS.map((t) => {
            const Icon = t.icon;
            const isAct = activeTab === t.id;
            const badgeCnt =
              t.id === "departments"
                ? (report?.departments || []).length
                : t.id === "subscriber_groups"
                ? (report?.subscriber_groups || []).length
                : t.id === "locations"
                ? (report?.locations || []).length
                : (report?.pickup_items || []).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  isAct
                    ? `${bg} text-white shadow-sm`
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isAct ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {badgeCnt}
                </span>
              </button>
            );
          })}
        </div>

        {(summary.total_picked_calls || 0) > 0 && activeTab !== "pickup" && (
          <button
            type="button"
            onClick={() => setActiveTab("pickup")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${borderLight} ${lightBg} ${lightText} flex items-center gap-1.5 cursor-pointer hover:opacity-90`}
          >
            <CheckCircle2 size={14} />
            <span>{summary.total_picked_calls} çağrı Pickup (*8) ile kurtarıldı</span>
          </button>
        )}
      </div>

      {/* Charts View OR Table View */}
      {showCharts ? (
        loading ? (
          <div className={`p-12 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} text-center text-sm text-slate-400`}>
            Rapor hesaplanıyor...
          </div>
        ) : activeTab !== "pickup" && sortedRows.length === 0 ? (
          <ChartEmptyState />
        ) : (
          <ReportChartGrid embedded>
            <DonutChartCard
              title="Çağrı Yönü Dağılımı (Tekil)"
              subtitle="Seçili dönemdeki gelen, giden ve dahili çağrı dağılımı"
              badge={`${summary.unique_total_calls || 0} Çağrı`}
              centerValue={summary.unique_total_calls || 0}
              centerLabel="Toplam"
              segments={[
                { label: "Gelen Çağrılar", value: summary.unique_inbound_total || 0, color: "#10b981", dot: "bg-emerald-500" },
                { label: "Giden Çağrılar", value: summary.unique_outbound_total || 0, color: "#0ea5e9", dot: "bg-sky-500" },
                { label: "Dahili Görüşmeler", value: summary.unique_internal_total || 0, color: "#8b5cf6", dot: "bg-violet-500" },
              ]}
            />
            <HorizontalRankCard
              title={`En Yoğun ${tabMeta.label} Sıralaması`}
              subtitle="Toplam çağrı hacmine göre ilk 8 birim"
              items={(activeTab === "pickup" ? report?.departments || [] : sortedRows).slice(0, 8).map((r) => ({
                label: r.name,
                value: r.total_calls,
                meta: `${r.answered_calls} cevap / ${r.missed_calls} cevapsız`,
              }))}
              unit="çağrı"
            />
            <HorizontalRankCard
              title="Cevaplama Oranı Karşılaştırması (%)"
              subtitle="Birim/grup bazlı başarı yüzdesi"
              items={(activeTab === "pickup" ? report?.departments || [] : sortedRows)
                .filter((r) => r.total_calls > 0)
                .slice(0, 8)
                .map((r) => ({
                  label: r.name,
                  value: r.answer_rate_pct,
                  meta: `${r.inbound_answered}/${r.inbound_total || r.total_calls}`,
                }))}
              unit="%"
            />
            <HorizontalRankCard
              title="Konuşma Süresi Sıralaması (dk)"
              subtitle="Toplam görüşme süresi en yüksek birimler"
              items={(activeTab === "pickup" ? report?.departments || [] : sortedRows)
                .slice()
                .sort((a, b) => (b.total_talk_sec || 0) - (a.total_talk_sec || 0))
                .slice(0, 8)
                .map((r) => ({
                  label: r.name,
                  value: Math.round((r.total_talk_sec || 0) / 60),
                  meta: fmtDur(r.total_talk_sec),
                }))}
              unit="dk"
            />
          </ReportChartGrid>
        )
      ) : activeTab === "pickup" ? (
        /* 4th Tab: Call Pickup (*8) Leaderboard + Detailed Log */
        <div className="w-full space-y-4">
          <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Çağrı Toplama (*8 / **Dahili) Liderlik Tablosu
              </h3>
              <span className="text-[11px] text-slate-400">{(report?.by_picker || []).length} personel</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Çağrıyı Çeken Personel</th>
                    <th className="px-4 py-3">Departman</th>
                    <th className="px-4 py-3">Toplama Grubu</th>
                    <th className="px-4 py-3 text-center">Çekilen Çağrı Adedi</th>
                    <th className="px-4 py-3 text-right">Toplam Konuşma</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(report?.by_picker || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        Seçili dönemde çağrı toplama (*8) kaydı bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    (report?.by_picker || []).map((p) => (
                      <tr key={p.picker_extension} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">
                          {p.picker_name} <span className="text-slate-400 font-mono">({p.picker_extension})</span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.department}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.pickup_group}</td>
                        <td className={`px-4 py-3 text-center font-extrabold ${text}`}>{p.picked_count} Çağrı</td>
                        <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmtDur(p.talk_seconds)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Çekilen Çağrı Detayları
              </h3>
              <span className="text-[11px] text-slate-400">{(report?.pickup_items || []).length} kayıt</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Tarih / Saat</th>
                    <th className="px-4 py-3">Arayan</th>
                    <th className="px-4 py-3">Orijinal Hedef</th>
                    <th className="px-4 py-3">Çağrıyı Çeken</th>
                    <th className="px-4 py-3">Toplama Grubu</th>
                    <th className="px-4 py-3 text-right">Konuşma</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Kayıt bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{it.start_time}</td>
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                          {it.caller_name ? `${it.caller_name} (${it.caller_number})` : it.caller_number}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {it.original_callee_name} <span className="text-[11px] text-slate-400">({it.original_callee})</span>
                          {it.original_department && it.original_department !== "-" && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">{it.original_department}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700 dark:text-emerald-400">
                          {it.picker_name} <span className="text-[11px] opacity-75">({it.picker_extension})</span>
                          {it.picker_department && it.picker_department !== "-" && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[10px]">{it.picker_department}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{it.pickup_group}</td>
                        <td className="px-4 py-3 text-right font-mono">{fmtDur(it.talk_seconds)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {sortedRows.length > tablePageSize && (
              <div className="p-3 border-t border-slate-100 dark:border-slate-800">
                <TablePagination
                  currentPage={safePage}
                  totalPages={totalPages}
                  pageSize={tablePageSize}
                  totalItems={sortedRows.length}
                  onPageChange={setTablePage}
                  onPageSizeChange={(sz) => {
                    setTablePageSize(sz);
                    setTablePage(1);
                  }}
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Departments / Subscriber Groups / Locations Main Summary Table */
        <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-400">Rapor yükleniyor...</div>
          ) : pagedRows.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Building2 size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                {activeTab === "subscriber_groups"
                  ? "Tanımlı abone grubu veya seçili kriterlere uygun kayıt bulunamadı."
                  : "Seçili kriterlere uygun kayıt bulunamadı."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {visibleCols.name && (
                      <th className="px-4 py-3 cursor-pointer select-none" onClick={() => handleSort("name")}>
                        {tabMeta.label} {renderSortIcon("name")}
                      </th>
                    )}
                    {visibleCols.members && (
                      <th className="px-3 py-3 text-center cursor-pointer select-none" onClick={() => handleSort("member_count")}>
                        Üye (Aktif/Top.) {renderSortIcon("member_count")}
                      </th>
                    )}
                    {visibleCols.inbound && (
                      <th className="px-3 py-3 text-center cursor-pointer select-none" onClick={() => handleSort("inbound_total")}>
                        Gelen (Cevap / Cevapsız) {renderSortIcon("inbound_total")}
                      </th>
                    )}
                    {visibleCols.outbound && (
                      <th className="px-3 py-3 text-center cursor-pointer select-none" onClick={() => handleSort("outbound_total")}>
                        Giden (Cevap / Cevapsız) {renderSortIcon("outbound_total")}
                      </th>
                    )}
                    {visibleCols.internal && (
                      <th className="px-3 py-3 text-center cursor-pointer select-none" onClick={() => handleSort("internal_total")}>
                        Dahili (Cevap / Cevapsız) {renderSortIcon("internal_total")}
                      </th>
                    )}
                    {visibleCols.total_calls && (
                      <th className="px-3 py-3 text-center cursor-pointer select-none" onClick={() => handleSort("total_calls")}>
                        Toplam {renderSortIcon("total_calls")}
                      </th>
                    )}
                    {visibleCols.answer_rate_pct && (
                      <th className="px-3 py-3 text-center cursor-pointer select-none" onClick={() => handleSort("answer_rate_pct")}>
                        Cevaplama % {renderSortIcon("answer_rate_pct")}
                      </th>
                    )}
                    {visibleCols.total_talk_sec && (
                      <th className="px-3 py-3 text-right cursor-pointer select-none" onClick={() => handleSort("total_talk_sec")}>
                        Konuşma {renderSortIcon("total_talk_sec")}
                      </th>
                    )}
                    {visibleCols.avg_ring_sec && (
                      <th className="px-3 py-3 text-right cursor-pointer select-none" onClick={() => handleSort("avg_ring_sec")}>
                        Ort. Çalma {renderSortIcon("avg_ring_sec")}
                      </th>
                    )}
                    <th className="px-3 py-3 text-center w-16">Detay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {pagedRows.map((row) => {
                    const rate = Number(row.answer_rate_pct || 0);
                    const rateBadgeCls =
                      row.total_calls === 0
                        ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                        : rate >= 80
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400"
                        : rate >= 50
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400"
                        : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400";

                    return (
                      <tr key={row.id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        {visibleCols.name && (
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-800 dark:text-white flex items-center gap-2 flex-wrap">
                              <span>{row.name}</span>
                              {row.is_passive && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                                  Pasif (0)
                                </span>
                              )}
                              {(row.pickup_count || 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "pickup", "Pickup (*8) İle Kurtarılan Çağrılar")}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${lightBg} ${lightText} hover:underline cursor-pointer`}
                                  title="Bu birimde *8 / **dahili ile çekilerek cevaplanan çağrıları gör"
                                >
                                  Pickup: {row.pickup_count}
                                </button>
                              )}
                            </div>
                          </td>
                        )}

                          {visibleCols.members && (
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span className="font-bold text-slate-800 dark:text-white">{row.active_member_count}</span>
                              <span className="text-slate-400"> / {row.member_count}</span>
                              {row.online_member_count > 0 && (
                                <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold" title="Çevrimiçi abone">
                                  <Wifi size={10} /> {row.online_member_count}
                                </span>
                              )}
                            </td>
                          )}

                          {visibleCols.inbound && (
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openDrilldown(row, "inbound_total", "Gelen Çağrılar (Tümü)")}
                                disabled={!row.inbound_total}
                                className="font-extrabold text-slate-800 dark:text-white hover:underline cursor-pointer disabled:cursor-default disabled:no-underline"
                              >
                                {row.inbound_total}
                              </button>
                              <div className="text-[10px] mt-0.5 flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "inbound_answered", "Gelen — Cevaplanan")}
                                  disabled={!row.inbound_answered}
                                  className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:no-underline"
                                >
                                  ✓ {row.inbound_answered}
                                </button>
                                <span className="text-slate-300">/</span>
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "inbound_missed", "Gelen — Cevapsız")}
                                  disabled={!row.inbound_missed}
                                  className="text-rose-500 font-bold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:no-underline"
                                >
                                  ✕ {row.inbound_missed}
                                </button>
                              </div>
                            </td>
                          )}

                          {visibleCols.outbound && (
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openDrilldown(row, "outbound_total", "Giden Çağrılar (Tümü)")}
                                disabled={!row.outbound_total}
                                className="font-extrabold text-slate-800 dark:text-white hover:underline cursor-pointer disabled:cursor-default disabled:no-underline"
                              >
                                {row.outbound_total}
                              </button>
                              <div className="text-[10px] mt-0.5 flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "outbound_answered", "Giden — Cevaplanan")}
                                  disabled={!row.outbound_answered}
                                  className="text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:no-underline"
                                >
                                  ✓ {row.outbound_answered}
                                </button>
                                <span className="text-slate-300">/</span>
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "outbound_missed", "Giden — Cevapsız")}
                                  disabled={!row.outbound_missed}
                                  className="text-slate-500 dark:text-slate-400 font-bold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:no-underline"
                                >
                                  ✕ {row.outbound_missed}
                                </button>
                              </div>
                            </td>
                          )}

                          {visibleCols.internal && (
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openDrilldown(row, "internal_total", "Dahili Görüşmeler (Tümü)")}
                                disabled={!row.internal_total}
                                className="font-extrabold text-slate-800 dark:text-white hover:underline cursor-pointer disabled:cursor-default disabled:no-underline"
                              >
                                {row.internal_total}
                              </button>
                              <div className="text-[10px] mt-0.5 flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "internal_answered", "Dahili — Cevaplanan")}
                                  disabled={!row.internal_answered}
                                  className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:no-underline"
                                >
                                  ✓ {row.internal_answered}
                                </button>
                                <span className="text-slate-300">/</span>
                                <button
                                  type="button"
                                  onClick={() => openDrilldown(row, "internal_missed", "Dahili — Cevapsız")}
                                  disabled={!row.internal_missed}
                                  className="text-rose-500 font-bold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:no-underline"
                                >
                                  ✕ {row.internal_missed}
                                </button>
                              </div>
                            </td>
                          )}

                          {visibleCols.total_calls && (
                            <td className="px-3 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => openDrilldown(row, "all", "Tüm Çağrılar")}
                                disabled={!row.total_calls}
                                className={`px-2.5 py-1 rounded-lg font-extrabold ${lightBg} ${lightText} hover:opacity-85 cursor-pointer disabled:opacity-40 disabled:cursor-default`}
                              >
                                {row.total_calls}
                              </button>
                            </td>
                          )}

                          {visibleCols.answer_rate_pct && (
                            <td className="px-3 py-3 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${rateBadgeCls}`}>
                                %{row.answer_rate_pct}
                              </span>
                            </td>
                          )}

                          {visibleCols.total_talk_sec && (
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="font-mono font-bold text-slate-800 dark:text-white">{fmtShortClock(row.total_talk_sec)}</div>
                              <div className="text-[10px] text-slate-400">Ort: {fmtDur(row.avg_talk_sec)}</div>
                            </td>
                          )}

                          {visibleCols.avg_ring_sec && (
                            <td className="px-3 py-3 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {row.avg_ring_sec || 0} sn
                            </td>
                          )}

                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailGroupModal(row);
                                setDetailGroupTab("members");
                              }}
                              title="Üye Kırılımı ve Çağrı Detayını Görüntüle"
                              className={`inline-flex items-center justify-center h-7 w-7 rounded-lg border transition cursor-pointer ${borderLight} ${lightBg} ${text} ${hover} hover:text-white`}
                            >
                              <Search size={13} />
                            </button>
                          </td>
                        </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {sortedRows.length > tablePageSize && (
            <div className="p-3 border-t border-slate-100 dark:border-slate-800">
              <TablePagination
                currentPage={safePage}
                totalPages={totalPages}
                pageSize={tablePageSize}
                totalItems={sortedRows.length}
                onPageChange={setTablePage}
                onPageSizeChange={(sz) => {
                  setTablePageSize(sz);
                  setTablePage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Filter Modal */}
      {isFilterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className={`w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-2xl overflow-hidden`}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter size={16} className={text} />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Rapor Filtreleri</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateTimePickerInput
                  label="Başlangıç Tarihi & Saati"
                  dateValue={draftStartDate}
                  timeValue={draftStartTime}
                  onDateChange={setDraftStartDate}
                  onTimeChange={setDraftStartTime}
                />
                <DateTimePickerInput
                  label="Bitiş Tarihi & Saati"
                  dateValue={draftEndDate}
                  timeValue={draftEndTime}
                  onDateChange={setDraftEndDate}
                  onTimeChange={setDraftEndTime}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1.5">Çağrı Yönü</label>
                  <select
                    value={draftDirection}
                    onChange={(e) => setDraftDirection(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${borderLight} bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="all">Tümü (Dış Hat + Dahili)</option>
                    <option value="external">Sadece Dış Hat (Gelen / Giden)</option>
                    <option value="internal">Sadece Dahili Görüşmeler</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1.5">Birim / Abone Arama</label>
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={draftSearchQuery}
                      onChange={(e) => setDraftSearchQuery(e.target.value)}
                      placeholder="Birim adı, dahili veya abone..."
                      className={`w-full pl-9 pr-3 py-2 rounded-xl border ${borderLight} bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                    />
                  </div>
                </div>
              </div>

              {activeTab !== "pickup" && activeCatalog.length > 0 && (
                <DualListBox
                  title={`${tabMeta.label} Seçimi (Boş bırakılırsa tümü gelir)`}
                  availableItems={activeCatalog}
                  selectedIds={draftSelectedGroupIds}
                  onChangeSelectedIds={setDraftSelectedGroupIds}
                  lightBg={lightBg}
                  ring={ring}
                  borderLight={borderLight}
                />
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
              <button
                type="button"
                onClick={() => {
                  const d = defaultRange();
                  setDraftStartDate(d.start);
                  setDraftEndDate(d.end);
                  setDraftStartTime("00:00");
                  setDraftEndTime("23:59");
                  setDraftDirection("all");
                  setDraftSearchQuery("");
                  setDraftSelectedGroupIds([]);
                }}
                className="text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Sıfırla
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={applyFilterModal}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white ${bg} ${hover} shadow-sm cursor-pointer`}
                >
                  Filtreyi Uygula
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Magnifying Glass Detail Popup Modal (Üye Kırılımı & Çağrı Detayı) */}
      {detailGroupModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setDetailGroupModal(null)}
        >
          <div
            className={`w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-2xl overflow-hidden flex flex-col max-h-[88vh]`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {detailGroupModal.name}
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${lightText}`}>
                    {detailGroupModal.active_member_count}/{detailGroupModal.member_count} Aktif Üye
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                    Cevaplama: %{detailGroupModal.answer_rate_pct}
                  </span>
                  {(detailGroupModal.pickup_count || 0) > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${lightText}`}>
                      Pickup (*8): {detailGroupModal.pickup_count}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Toplam <strong>{detailGroupModal.total_calls}</strong> çağrı • Konuşma:{" "}
                  <strong>{fmtDur(detailGroupModal.total_talk_sec)}</strong> ({startDate} — {endDate})
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportGroupDetailExcel}
                  title="Üye Kırılımı ve Çağrıları Excel Olarak İndir"
                  className={`h-8 w-8 rounded-xl border ${borderLight} ${lightBg} ${lightText} flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer`}
                >
                  <Download size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setDetailGroupModal(null)}
                  title="Kapat"
                  className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Popup Inner Tabs */}
            <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-slate-900">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/70">
                <button
                  type="button"
                  onClick={() => setDetailGroupTab("members")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    detailGroupTab === "members"
                      ? `${bg} text-white shadow-sm`
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Üye Kırılımı ({(detailGroupModal.members || []).length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailGroupTab("calls")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    detailGroupTab === "calls"
                      ? `${bg} text-white shadow-sm`
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Çağrı Listesi ({(detailGroupModal.recent_calls || []).length})
                </button>
              </div>
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                Pickup (*8) ile çekilen çağrılar cevaplayan üyeye yazılır
              </span>
            </div>

            <div className="flex-1 overflow-auto">
              {detailGroupTab === "members" ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 text-[10px] font-extrabold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Abone / Dahili</th>
                      <th className="px-3 py-2.5 text-center">Gelen (Cevap/Cevapsız)</th>
                      <th className="px-3 py-2.5 text-center">Giden (Cevap/Cevapsız)</th>
                      <th className="px-3 py-2.5 text-center">Dahili (Cevap/Cevapsız)</th>
                      <th className="px-3 py-2.5 text-center">Pickup (*8)</th>
                      <th className="px-3 py-2.5 text-center">Toplam</th>
                      <th className="px-3 py-2.5 text-center">Cevap %</th>
                      <th className="px-4 py-2.5 text-right">Konuşma</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {(detailGroupModal.members || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                          Bu birimde tanımlı abone yok.
                        </td>
                      </tr>
                    ) : (
                      detailGroupModal.members.map((m) => (
                        <tr key={m.extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white flex items-center gap-2">
                            {m.is_online ? (
                              <Wifi size={12} className="text-emerald-500 shrink-0" />
                            ) : (
                              <WifiOff size={12} className="text-slate-300 dark:text-slate-600 shrink-0" />
                            )}
                            <span>{m.name}</span>
                            <span className="text-slate-400 font-mono text-[11px]">({m.extension})</span>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <span className="font-bold">{m.inbound_total}</span>{" "}
                            <span className="text-[11px] text-emerald-600 font-semibold">({m.inbound_answered}</span>/
                            <span className="text-[11px] text-rose-500 font-semibold">{m.inbound_missed})</span>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <span className="font-bold">{m.outbound_total}</span>{" "}
                            <span className="text-[11px] text-sky-600 font-semibold">({m.outbound_answered}</span>/
                            <span className="text-[11px] text-slate-400 font-semibold">{m.outbound_missed})</span>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <span className="font-bold">{m.internal_total}</span>{" "}
                            <span className="text-[11px] text-indigo-600 font-semibold">({m.internal_answered}</span>/
                            <span className="text-[11px] text-rose-500 font-semibold">{m.internal_missed})</span>
                          </td>
                          <td className="px-3 py-3 text-center font-bold">
                            {m.pickup_count > 0 ? <span className={text}>{m.pickup_count}</span> : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="px-3 py-3 text-center font-extrabold text-slate-800 dark:text-white">{m.total_calls}</td>
                          <td className="px-3 py-3 text-center font-bold text-emerald-600 dark:text-emerald-400">%{m.answer_rate_pct}</td>
                          <td className="px-4 py-3 text-right font-mono font-semibold">{fmtDur(m.total_talk_sec)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 text-[10px] font-extrabold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Tarih / Saat</th>
                      <th className="px-3 py-2.5">Yön</th>
                      <th className="px-3 py-2.5">Grup Üyesi</th>
                      <th className="px-3 py-2.5">Karşı Taraf</th>
                      <th className="px-3 py-2.5">Durum</th>
                      <th className="px-3 py-2.5 text-right">Çalma</th>
                      <th className="px-4 py-2.5 text-right">Konuşma</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {(detailGroupModal.recent_calls || []).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                          Bu birim için çağrı kaydı bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      detailGroupModal.recent_calls.map((c, idx) => (
                        <tr key={`${c.id}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{c.start_time || "-"}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {c.direction === "inbound" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">Gelen</span>
                            ) : c.direction === "outbound" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-400">Giden</span>
                            ) : c.direction === "internal_in" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400">Dahili (Gelen)</span>
                            ) : c.direction === "internal_out" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-400">Dahili (Giden)</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400">Grup İçi</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-white">
                            {c.member_name || c.member_ext}
                            {c.member_ext && !String(c.member_name || "").includes(c.member_ext) && (
                              <span className="text-[10px] text-slate-400 font-mono ml-1">({c.member_ext})</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                            {c.peer_name ? `${c.peer_name} (${c.peer_number})` : c.peer_number || "-"}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {c.answered ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <CheckCircle2 size={10} />
                                {c.is_pickup
                                  ? `Cevaplandı (Pickup${c.original_callee ? `: ${c.original_callee}` : ""})`
                                  : "Cevaplandı"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400">
                                <PhoneMissed size={10} />
                                Cevapsız
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-500">{c.ring_duration || 0} sn</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-800 dark:text-white">
                            {fmtDur(c.talk_duration)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clickable Number Drilldown Modal + Filtered Excel Download */}
      {drilldownModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className={`w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-2xl overflow-hidden flex flex-col max-h-[85vh]`}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {drilldownModal.groupName} — {drilldownModal.metricLabel}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Toplam <strong>{(drilldownModal.calls || []).length}</strong> çağrı kaydı ({startDate} — {endDate})
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportDrilldownExcel}
                  disabled={!(drilldownModal.calls || []).length}
                  title="Bu Filtrelenmiş Listeyi Excel Olarak İndir"
                  className={`h-8 w-8 rounded-xl border ${borderLight} ${lightBg} ${lightText} flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-40`}
                >
                  <Download size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setDrilldownModal(null)}
                  title="Kapat"
                  className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 text-[10px] font-extrabold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Tarih / Saat</th>
                    <th className="px-3 py-2.5">Yön</th>
                    <th className="px-3 py-2.5">Grup Üyesi</th>
                    <th className="px-3 py-2.5">Karşı Taraf</th>
                    <th className="px-3 py-2.5">Durum</th>
                    <th className="px-3 py-2.5 text-right">Çalma</th>
                    <th className="px-4 py-2.5 text-right">Konuşma</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(drilldownModal.calls || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        Bu filtrede çağrı kaydı bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    drilldownModal.calls.map((c, idx) => (
                      <tr key={`${c.id}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{c.start_time || "-"}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {c.direction === "inbound" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">Gelen</span>
                          ) : c.direction === "outbound" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-400">Giden</span>
                          ) : c.direction === "internal_in" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400">Dahili (Gelen)</span>
                          ) : c.direction === "internal_out" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-400">Dahili (Giden)</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400">Grup İçi</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-white">
                          {c.member_name || c.member_ext}
                          {c.member_ext && !String(c.member_name || "").includes(c.member_ext) && (
                            <span className="text-[10px] text-slate-400 font-mono ml-1">({c.member_ext})</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                          {c.peer_name ? `${c.peer_name} (${c.peer_number})` : c.peer_number || "-"}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {c.answered ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                              <CheckCircle2 size={10} />
                              {c.is_pickup
                                ? `Cevaplandı (Pickup${c.original_callee ? `: ${c.original_callee}` : ""})`
                                : "Cevaplandı"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400">
                              <PhoneMissed size={10} />
                              Cevapsız
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-500">{c.ring_duration || 0} sn</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-800 dark:text-white">
                          {fmtDur(c.talk_duration)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
