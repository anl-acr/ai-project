import React, { useState, useEffect } from "react";
import { 
  Phone, 
  Clock, 
  MessageSquare, 
  Play, 
  Search, 
  Bot, 
  User, 
  ShieldAlert, 
  Calendar as CalendarIcon,
  ChevronRight,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Award,
  Filter,
  RefreshCw,
  X,
  Download,
  Settings,
  FileText,
  Clipboard,
  Crown,
  Users,
  Volume2,
  TrendingUp,
  PhoneOff,
  PhoneMissed,
  Activity,
  BarChart2,
  Server,
  Cpu,
  GitMerge,
  UserX,
  PhoneForwarded,
  PauseCircle,
  GitCompare,
  Target,
  AlertTriangle,
  Frown,
  Flame,
  ShieldCheck,
  ListChecks,
  MicOff,
  MessageSquareDashed,
  VolumeX,
  Briefcase,
  PieChart,
  Plus,
  Trash2,
  Edit2,
  Save,
  Sparkles,
  Tag,
  Check,
  Hash,
  Table as TableIcon
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import DateTimePickerInput from "../common/DateTimePickerInput";
import WaveformAudioPlayer from "../common/WaveformAudioPlayer";
import TablePagination from "../ui/TablePagination";
import LiveCallFlowCanvas from "./LiveCallFlowCanvas";
import {
  AnimatedNumber,
  AnimatedMetricText,
  PanelShimmerSkeleton,
  useStageRevealObserver
} from "../../utils/uiMotion";

const DualListBox = ({ 
  title, 
  availableItems, 
  selectedIds, 
  onChangeSelectedIds, 
  columns, 
  renderRow,
  bg, hover, text, border, lightBg, ring, borderLight
}) => {
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [checkedAvailable, setCheckedAvailable] = useState([]);
  const [checkedSelected, setCheckedSelected] = useState([]);

  const unselectedItems = availableItems.filter(i => !selectedIds.includes(i.id));
  const selectedItems = selectedIds.map(id => availableItems.find(i => i.id === id)).filter(Boolean);

  const filteredAvailable = unselectedItems.filter(i => 
    Object.values(i).some(v => String(v).toLowerCase().includes(availableSearch.toLowerCase()))
  );
  const filteredSelected = selectedItems.filter(i => 
    Object.values(i).some(v => String(v).toLowerCase().includes(selectedSearch.toLowerCase()))
  );

  const toggleAvailable = (id) => {
    setCheckedAvailable(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  
  const toggleSelected = (id) => {
    setCheckedSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const moveRight = (e) => {
    e.preventDefault();
    onChangeSelectedIds([...selectedIds, ...checkedAvailable]);
    setCheckedAvailable([]);
  };

  const moveLeft = (e) => {
    e.preventDefault();
    onChangeSelectedIds(selectedIds.filter(id => !checkedSelected.includes(id)));
    setCheckedSelected([]);
  };

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-sm font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-4 w-full">
        {/* Available List */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[250px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-3 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              <input 
                type="checkbox" 
                checked={checkedAvailable.length === filteredAvailable.length && filteredAvailable.length > 0}
                onChange={(e) => setCheckedAvailable(e.target.checked ? filteredAvailable.map(i => i.id) : [])}
                className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
              />
              {filteredAvailable.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Müsait</span>
          </div>
          <div className={"p-2 border-b " + borderLight}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Arama..."
                value={availableSearch}
                onChange={(e) => setAvailableSearch(e.target.value)}
                className={"w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 " + borderLight}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1">
            <table className="w-full text-left text-xs border-collapse">
              {columns && columns.length > 1 && (
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <tr>
                    <th className="p-2 w-8 bg-slate-50 dark:bg-slate-900"></th>
                    {columns.map((col, idx) => (
                      <th key={idx} className="p-2 font-semibold text-slate-500 bg-slate-50 dark:bg-slate-900">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60">
                {filteredAvailable.map(item => (
                  <tr 
                    key={item.id} 
                    className={`cursor-pointer transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${checkedAvailable.includes(item.id) ? lightBg : ''}`}
                    onClick={() => toggleAvailable(item.id)}
                  >
                    <td className="p-2 w-8">
                      <input 
                        type="checkbox" 
                        checked={checkedAvailable.includes(item.id)} 
                        onChange={() => toggleAvailable(item.id)} 
                        onClick={e => e.stopPropagation()}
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
        <div className="flex flex-row md:flex-col items-center justify-center gap-2 px-2">
          <button onClick={moveRight} disabled={checkedAvailable.length === 0} className={`p-2 rounded-lg border ${checkedAvailable.length > 0 ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors bg-slate-50 dark:bg-slate-800 ` + borderLight}>
            <ChevronRight size={18} className="hidden md:block" />
            <ArrowDown size={18} className="block md:hidden" />
          </button>
          <button onClick={moveLeft} disabled={checkedSelected.length === 0} className={`p-2 rounded-lg border ${checkedSelected.length > 0 ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors bg-slate-50 dark:bg-slate-800 ` + borderLight}>
            <ChevronLeft size={18} className="hidden md:block" />
            <ArrowUp size={18} className="block md:hidden" />
          </button>
        </div>

        {/* Selected List */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[250px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-3 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              <input 
                type="checkbox" 
                checked={checkedSelected.length === filteredSelected.length && filteredSelected.length > 0}
                onChange={(e) => setCheckedSelected(e.target.checked ? filteredSelected.map(i => i.id) : [])}
                className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
              />
              {filteredSelected.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seçili</span>
          </div>
          <div className={"p-2 border-b " + borderLight}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Arama..."
                value={selectedSearch}
                onChange={(e) => setSelectedSearch(e.target.value)}
                className={"w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 " + borderLight}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1">
            <table className="w-full text-left text-xs border-collapse">
              {columns && columns.length > 1 && (
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <tr>
                    <th className="p-2 w-8 bg-slate-50 dark:bg-slate-900"></th>
                    {columns.map((col, idx) => (
                      <th key={idx} className="p-2 font-semibold text-slate-500 bg-slate-50 dark:bg-slate-900">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60">
                {filteredSelected.map(item => (
                  <tr 
                    key={item.id} 
                    className={`cursor-pointer transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${checkedSelected.includes(item.id) ? lightBg : ''}`}
                    onClick={() => toggleSelected(item.id)}
                  >
                    <td className="p-2 w-8">
                      <input 
                        type="checkbox" 
                        checked={checkedSelected.includes(item.id)} 
                        onChange={() => toggleSelected(item.id)} 
                        onClick={e => e.stopPropagation()}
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

export default function ReportsPanel({ backendHost = "localhost:8000", viewMode = "cdr" }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const reportsStageRef = React.useRef(null);
  const getTodayDateString = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const getNinetyDaysAgoString = () => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const [calls, setCalls] = useState([]);
  const [users, setUsers] = useState([]);
  const [aiAgents, setAiAgents] = useState([]);
  const [trunks, setTrunks] = useState([]);
  const [trunkStatuses, setTrunkStatuses] = useState({});
  const [queues, setQueues] = useState([]);
  const [inboundRules, setInboundRules] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [selectedTrunkChartDate, setSelectedTrunkChartDate] = useState("ALL");
  const [selectedCall, setSelectedCall] = useState(null);
  const [transcripts, setTranscripts] = useState([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isColumnSelectOpen, setIsColumnSelectOpen] = useState(false);
  const [filterStartDate, setFilterStartDate] = useState(() => {
    const today = getTodayDateString();
    if (typeof window !== "undefined") {
      const savedStart = localStorage.getItem("reports_filter_start_date");
      const savedEnd = localStorage.getItem("reports_filter_end_date");
      if (savedStart && savedEnd && savedEnd >= today) return savedStart;
    }
    return today;
  });
  const [filterEndDate, setFilterEndDate] = useState(() => {
    const today = getTodayDateString();
    if (typeof window !== "undefined") {
      const savedEnd = localStorage.getItem("reports_filter_end_date");
      if (savedEnd && savedEnd >= today) return savedEnd;
    }
    return today;
  });
  const [filterStartTime, setFilterStartTime] = useState(() => {
    const today = getTodayDateString();
    if (typeof window !== "undefined") {
      const savedEnd = localStorage.getItem("reports_filter_end_date");
      const savedStartT = localStorage.getItem("reports_filter_start_time");
      if (savedEnd && savedEnd >= today && savedStartT) return savedStartT;
    }
    return "00:00";
  });
  const [filterEndTime, setFilterEndTime] = useState(() => {
    const today = getTodayDateString();
    if (typeof window !== "undefined") {
      const savedEnd = localStorage.getItem("reports_filter_end_date");
      const savedEndT = localStorage.getItem("reports_filter_end_time");
      if (savedEnd && savedEnd >= today && savedEndT) return savedEndT;
    }
    return "23:59";
  });
  const hasCustomTimeFilter = filterStartTime !== "00:00" || filterEndTime !== "23:59";
  const reportDatePresets = React.useMemo(() => {
    const fmtYmd = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const fmtHm = (d) =>
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const todayStr = getTodayDateString();
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yestStr = fmtYmd(yest);
    const sevenAgo = new Date();
    sevenAgo.setDate(sevenAgo.getDate() - 6);
    const sevenAgoStr = fmtYmd(sevenAgo);
    const now = new Date();
    const firstOfMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

    return [
      {
        label: "Son 1 Saat",
        isActive: false,
        onSelect: () => {
          const endD = new Date();
          const startD = new Date(endD.getTime() - 60 * 60 * 1000);
          setFilterStartDate(fmtYmd(startD));
          setFilterStartTime(fmtHm(startD));
          setFilterEndDate(fmtYmd(endD));
          setFilterEndTime(fmtHm(endD));
        },
      },
      {
        label: "Bugün",
        isActive:
          filterStartDate === todayStr &&
          filterEndDate === todayStr &&
          filterStartTime === "00:00" &&
          filterEndTime === "23:59",
        onSelect: () => {
          setFilterStartDate(todayStr);
          setFilterStartTime("00:00");
          setFilterEndDate(todayStr);
          setFilterEndTime("23:59");
        },
      },
      {
        label: "Mesai (09:00-18:00)",
        isActive: filterStartTime === "09:00" && filterEndTime === "18:00",
        onSelect: () => {
          setFilterStartTime("09:00");
          setFilterEndTime("18:00");
        },
      },
      {
        label: "Dün",
        isActive:
          filterStartDate === yestStr &&
          filterEndDate === yestStr &&
          filterStartTime === "00:00" &&
          filterEndTime === "23:59",
        onSelect: () => {
          setFilterStartDate(yestStr);
          setFilterStartTime("00:00");
          setFilterEndDate(yestStr);
          setFilterEndTime("23:59");
        },
      },
      {
        label: "Son 7 Gün",
        isActive:
          filterStartDate === sevenAgoStr &&
          filterEndDate === todayStr &&
          filterStartTime === "00:00" &&
          filterEndTime === "23:59",
        onSelect: () => {
          setFilterStartDate(sevenAgoStr);
          setFilterStartTime("00:00");
          setFilterEndDate(todayStr);
          setFilterEndTime("23:59");
        },
      },
      {
        label: "Bu Ay",
        isActive:
          filterStartDate === firstOfMonthStr &&
          filterEndDate === todayStr &&
          filterStartTime === "00:00" &&
          filterEndTime === "23:59",
        onSelect: () => {
          setFilterStartDate(firstOfMonthStr);
          setFilterStartTime("00:00");
          setFilterEndDate(todayStr);
          setFilterEndTime("23:59");
        },
      },
    ];
  }, [filterStartDate, filterEndDate, filterStartTime, filterEndTime]);
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterDirection, setFilterDirection] = useState("All");
  const [filterConversant, setFilterConversant] = useState("All");
  const [filterCallerNumber, setFilterCallerNumber] = useState("");
  const [filterCallId, setFilterCallId] = useState("");
  const filterQueuesAvailable = React.useMemo(() => {
    const items = [];
    (queues || []).forEach((q) => {
      if (q.name || q.extension) {
        items.push({
          id: `queue-${q.extension || q.id || q.name}`,
          extension: String(q.extension || q.id || "2000"),
          name: q.name || `Kuyruk ${q.extension}`,
          type: "Dahili Kuyruk"
        });
      }
    });
    if (items.length === 0) {
      return [
        { id: "queue-2000", extension: "2000", name: "Satış Kuyruğu", type: "Dahili Kuyruk" },
        { id: "queue-2001", extension: "2001", name: "Destek Kuyruğu", type: "Dahili Kuyruk" }
      ];
    }
    return items;
  }, [queues]);
  const [filterQueuesSelected, setFilterQueuesSelected] = useState([]);
  const [filterQueueSlaSeconds, setFilterQueueSlaSeconds] = useState(20); // Default SL20 (range: SL 5 - SL 600)
  const [agentKpiMetrics, setAgentKpiMetrics] = useState({ by_extension: {}, by_name: {} });
  const [filterAgentsSelected, setFilterAgentsSelected] = useState([]);
  const [filterSentimentsSelected, setFilterSentimentsSelected] = useState([]);
  const [filterSentimentReportSelected, setFilterSentimentReportSelected] = useState([]);
  const [filterShoutOnly, setFilterShoutOnly] = useState(false);
  const [filterWordcloudKeyword, setFilterWordcloudKeyword] = useState("");
  const [filterFcrStatusesSelected, setFilterFcrStatusesSelected] = useState([]);
  const [filterFcrSentimentsSelected, setFilterFcrSentimentsSelected] = useState([]);
  const [filterMissedQueuesSelected, setFilterMissedQueuesSelected] = useState([]);
  const [filterMissedCallbackSelected, setFilterMissedCallbackSelected] = useState([]);
  const [filterTrunksSelected, setFilterTrunksSelected] = useState([]);
  const [qaSaveError, setQaSaveError] = useState("");
  const [notesSaveError, setNotesSaveError] = useState("");

  const trunkFilterItems = React.useMemo(() => {
    const map = new Map();
    (Array.isArray(trunks) ? trunks : []).forEach((t, idx) => {
      const rawName = String(t.trunk_name || `SIP Trunk ${idx + 1}`).trim();
      const did = String(t.did_number || t.username || "").trim();
      const key = String(t.id ?? rawName);
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          trunkId: t.id,
          rawName,
          did,
          name: did && did !== rawName ? `${rawName} (${did})` : rawName,
        });
      }
    });
    return Array.from(map.values());
  }, [trunks]);

  const [filterIvrWorkflowsSelected, setFilterIvrWorkflowsSelected] = useState([]);
  const [filterIvrMenusSelected, setFilterIvrMenusSelected] = useState([]);
  const [filterIvrDigitsSelected, setFilterIvrDigitsSelected] = useState([]);
  const [filterIvrCaller, setFilterIvrCaller] = useState("");
  const [filterFrictionSentimentsSelected, setFilterFrictionSentimentsSelected] = useState([]);
  const [filterFrictionDriversSelected, setFilterFrictionDriversSelected] = useState([]);
  const [filterComplianceLevelsSelected, setFilterComplianceLevelsSelected] = useState([]);
  const [filterSilenceIssuesSelected, setFilterSilenceIssuesSelected] = useState([]);
  const [filterSilenceMinPct, setFilterSilenceMinPct] = useState("");
  const [filterSilenceMinInterrupts, setFilterSilenceMinInterrupts] = useState("");
  const [outboundRules, setOutboundRules] = useState([]);
  const [trunkPackageUsage, setTrunkPackageUsage] = useState(null);

  // DID Raporu Filter & Sort States
  const [filterDidNumbersSelected, setFilterDidNumbersSelected] = useState([]);
  const [filterDidTrafficStatus, setFilterDidTrafficStatus] = useState("all");
  const [filterDidMinInbound, setFilterDidMinInbound] = useState("");
  const [filterDidMaxInbound, setFilterDidMaxInbound] = useState("");
  const [filterDidMinOutbound, setFilterDidMinOutbound] = useState("");
  const [filterDidMaxOutbound, setFilterDidMaxOutbound] = useState("");
  const [filterDidMinInDur, setFilterDidMinInDur] = useState("");
  const [filterDidMaxInDur, setFilterDidMaxInDur] = useState("");
  const [filterDidMinOutDur, setFilterDidMinOutDur] = useState("");
  const [filterDidMaxOutDur, setFilterDidMaxOutDur] = useState("");
  const [didSortConfig, setDidSortConfig] = useState({ key: "inboundCount", dir: "desc" });

  // Operatör Dakika & Paket Raporu Filter & Sort States
  const [filterTrunkPackageStatus, setFilterTrunkPackageStatus] = useState("all");
  const [trunkMinutesSortConfig, setTrunkMinutesSortConfig] = useState({ key: "periodOutboundBilledSec", dir: "desc" });

  // Hatalı & Eşleşmeyen Çağrı Raporu Filter & Sort States
  const [filterInvalidUsersSelected, setFilterInvalidUsersSelected] = useState([]);
  const [filterInvalidCategory, setFilterInvalidCategory] = useState("all");
  const [filterInvalidDirection, setFilterInvalidDirection] = useState("all");
  const [filterInvalidSearch, setFilterInvalidSearch] = useState("");
  const [invalidCallsSortConfig, setInvalidCallsSortConfig] = useState({ key: "startTime", dir: "desc" });

  // Unified Report Table Pagination State
  const [reportPage, setReportPage] = useState(1);
  const [reportPageSize, setReportPageSize] = useState(25);

  useEffect(() => {
    setReportPage(1);
  }, [
    viewMode,
    filterStartDate,
    filterEndDate,
    filterStartTime,
    filterEndTime,
    filterStatus,
    filterDirection,
    filterConversant,
    filterCallerNumber,
    filterCallId,
    filterDidTrafficStatus,
    filterInvalidUsersSelected,
    filterInvalidCategory,
    filterInvalidDirection,
    filterInvalidSearch,
    filterTrunkPackageStatus,
    filterWordcloudKeyword,
  ]);

  const paginateRows = (rows) => {
    const arr = Array.isArray(rows) ? rows : [];
    const totalPages = Math.max(1, Math.ceil(arr.length / reportPageSize));
    const safePage = Math.min(Math.max(1, reportPage), totalPages);
    const startIdx = (safePage - 1) * reportPageSize;
    return {
      paged: arr.slice(startIdx, startIdx + reportPageSize),
      totalItems: arr.length,
      safePage,
    };
  };

  const renderPaginationBar = (totalItems, itemLabel = "kayıt") => {
    const totalPages = Math.max(1, Math.ceil((totalItems || 0) / reportPageSize));
    const safePage = Math.min(Math.max(1, reportPage), totalPages);
    return (
      <TablePagination
        currentPage={safePage}
        totalItems={totalItems || 0}
        pageSize={reportPageSize}
        onPageChange={setReportPage}
        onPageSizeChange={setReportPageSize}
        pageSizeOptions={[10, 25, 50, 100]}
        itemLabel={itemLabel}
      />
    );
  };

  // Aggregate & deduplicate ALL defined DID numbers across Trunks, Inbound Rules, Call Flows, Outbound Rules, and Users
  const definedDidInventory = React.useMemo(() => {
    const map = new Map();
    const parseValidDid = (rawVal) => {
      const s = String(rawVal || "").trim();
      if (!s) return null;
      // Ignore dialplan wildcards / alphabetic SIP usernames
      if (/[a-zA-Z*_\[\].?]/.test(s)) return null;
      const digits = s.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) return null;
      const key = digits.length >= 10 ? digits.slice(-10) : digits;
      let display = s;
      if (/^90\d{10}$/.test(digits)) {
        display = `+90 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`;
      } else if (/^0\d{10}$/.test(digits)) {
        display = `0${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`;
      } else if (/^\d{10}$/.test(digits)) {
        display = `0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
      }
      return { key, digits, display };
    };

    const upsertDid = (rawVal, sourceBadge, trunkName = "") => {
      const parsed = parseValidDid(rawVal);
      if (!parsed) return;
      if (!map.has(parsed.key)) {
        map.set(parsed.key, {
          id: parsed.key,
          key: parsed.key,
          digits: parsed.digits,
          displayNumber: parsed.display,
          rawNumber: String(rawVal || "").trim(),
          trunkNames: trunkName ? [trunkName] : [],
          sources: sourceBadge ? [sourceBadge] : [],
        });
      } else {
        const entry = map.get(parsed.key);
        if (trunkName && !entry.trunkNames.includes(trunkName)) {
          entry.trunkNames.push(trunkName);
        }
        if (sourceBadge && !entry.sources.includes(sourceBadge)) {
          entry.sources.push(sourceBadge);
        }
      }
    };

    (Array.isArray(trunks) ? trunks : []).forEach((t, idx) => {
      const tName = String(t.trunk_name || `SIP Trunk ${idx + 1}`).trim();
      if (t.did_number) upsertDid(t.did_number, `Trunk: ${tName}`, tName);
      if (t.username) upsertDid(t.username, `Trunk: ${tName}`, tName);
    });

    (Array.isArray(inboundRules) ? inboundRules : []).forEach((r) => {
      const rLabel = r.name || r.description ? `Gelen Kural (${r.name || r.description})` : "Gelen Kural";
      const rDid = r.did_number || r.did || "";
      if (rDid) upsertDid(rDid, rLabel);
      if (Array.isArray(r.did_patterns)) {
        r.did_patterns.forEach((p) => {
          if (p) upsertDid(p, rLabel);
        });
      }
    });

    (Array.isArray(outboundRules) ? outboundRules : []).forEach((r) => {
      const cid = r.caller_id || r.did_number || "";
      if (cid) upsertDid(cid, r.name ? `Giden Kural (${r.name})` : "Giden Kural");
    });

    (Array.isArray(users) ? users : []).forEach((u) => {
      const uCid = u.outbound_caller_id || u.did_number || "";
      if (uCid) upsertDid(uCid, `Abone CID (${u.full_name || u.name || u.extension || ""})`);
    });

    return Array.from(map.values());
  }, [trunks, inboundRules, workflows, outboundRules, users]);

  const didFilterItems = React.useMemo(() => {
    return definedDidInventory.map((d) => ({
      id: d.key,
      didNumber: d.displayNumber,
      source: d.trunkNames.length > 0 ? d.trunkNames.join(", ") : d.sources.join(", "),
      name: d.trunkNames.length > 0 ? `${d.displayNumber} (${d.trunkNames.join(", ")})` : d.displayNumber,
    }));
  }, [definedDidInventory]);

  const ivrWorkflowFilterItems = React.useMemo(() => {
    const map = new Map();
    (Array.isArray(workflows) ? workflows : []).forEach((wf, idx) => {
      const rawName = String(wf.name || `Arama Akışı ${idx + 1}`).trim();
      const ext = String(wf.extension || "").trim();
      const key = String(wf.id ?? rawName);
      const menuCount = Array.isArray(wf.nodes)
        ? wf.nodes.filter((n) => String(n.type || "").toLowerCase() === "menu").length
        : 0;
      if (!map.has(key)) {
        const suffixParts = [];
        if (ext && ext !== rawName) suffixParts.push(ext);
        suffixParts.push(`${menuCount} Menü`);
        map.set(key, {
          id: key,
          workflowId: wf.id,
          rawName,
          extension: ext,
          menuCount,
          name: `${rawName} (${suffixParts.join(" • ")})`,
        });
      }
    });
    return Array.from(map.values());
  }, [workflows]);

  const ivrMenuFilterItems = React.useMemo(() => {
    const items = [];
    const seen = new Set();
    (Array.isArray(workflows) ? workflows : []).forEach((wf, idx) => {
      const wfName = String(wf.name || `Arama Akışı ${idx + 1}`).trim();
      const wfKey = String(wf.id ?? wfName).trim();
      if (filterIvrWorkflowsSelected.length > 0 && !filterIvrWorkflowsSelected.includes(wfKey)) {
        return;
      }
      const menuNodes = Array.isArray(wf.nodes)
        ? wf.nodes.filter((n) => String(n.type || "").toLowerCase() === "menu")
        : [];
      menuNodes.forEach((mNode, mIdx) => {
        const mId = String(mNode.id || `menu-${mIdx + 1}`);
        const compositeId = `${wfKey}::${mId}`;
        if (!seen.has(compositeId)) {
          seen.add(compositeId);
          const mTitle = String(mNode.title || `Menü ${mIdx + 1}`).trim();
          items.push({
            id: compositeId,
            workflowKey: wfKey,
            workflowName: wfName,
            menuId: mId,
            menuTitle: mTitle,
            name: `${wfName} › ${mTitle}`,
          });
        }
      });
    });
    return items;
  }, [workflows, filterIvrWorkflowsSelected]);

  const IVR_DIGIT_FILTER_OPTIONS = [
    { id: "1", label: "Tuş [1]" },
    { id: "2", label: "Tuş [2]" },
    { id: "3", label: "Tuş [3]" },
    { id: "4", label: "Tuş [4]" },
    { id: "5", label: "Tuş [5]" },
    { id: "6", label: "Tuş [6]" },
    { id: "7", label: "Tuş [7]" },
    { id: "8", label: "Tuş [8]" },
    { id: "9", label: "Tuş [9]" },
    { id: "0", label: "Tuş [0]" },
    { id: "*", label: "Tuş [*]" },
    { id: "#", label: "Tuş [#]" },
    { id: "timeout", label: "Zaman Aşımı" },
    { id: "invalid", label: "Hatalı Tuşlama" },
    { id: "abandoned", label: "Menüde Terk (Tuşlama Yok)" },
  ];

  const parseCallDateObj = (dateStr) => {
    if (!dateStr) return null;
    const raw = String(dateStr).trim();
    if (!raw) return null;
    const cleanStr =
      !raw.endsWith("Z") && !raw.includes("+") && !raw.includes("GMT") && raw.includes("T")
        ? `${raw}Z`
        : raw;
    const d = new Date(cleanStr);
    return isNaN(d.getTime()) ? null : d;
  };

  const parseCallLocalHour = (dateStr) => {
    const d = parseCallDateObj(dateStr);
    return d ? d.getHours() : null;
  };

  const MISSED_CALLBACK_FILTER_ITEMS = [
    { id: "Dönüldü (Başarılı)", name: "Dönüldü (Başarılı)" },
    { id: "Dönüldü (Ulaşılamadı)", name: "Dönüldü (Ulaşılamadı)" },
    { id: "Bekliyor", name: "Bekliyor" },
  ];

  const FCR_STATUS_FILTER_ITEMS = [
    { id: "success", name: "Başarılı" },
    { id: "repeat", name: "Başarısız (Tekrar Aramış)" },
  ];

  const FCR_SENTIMENT_FILTER_ITEMS = [
    { id: "positive", name: "Pozitif" },
    { id: "neutral", name: "Nötr" },
    { id: "negative", name: "Negatif" },
  ];

  const SENTIMENT_REPORT_FILTER_ITEMS = [
    { id: "memnun", name: "Memnun / Mutlu", dot: "bg-emerald-500" },
    { id: "pozitif", name: "Pozitif", dot: "bg-teal-500" },
    { id: "notr", name: "Nötr", dot: "bg-slate-400" },
    { id: "supheli", name: "Şüpheli", dot: "bg-amber-500" },
    { id: "olumsuz", name: "Olumsuz / Negatif", dot: "bg-orange-500" },
    { id: "ofkeli", name: "Öfkeli / Kızgın", dot: "bg-rose-500" },
  ];

  const normalizeSentimentReportKey = (rawSentiment) => {
    const s = String(rawSentiment || "").trim().toLowerCase();
    if (!s || s === "neutral" || s === "nötr" || s === "notr") {
      return "notr";
    }
    if (
      s === "memnun" ||
      s === "mutlu" ||
      s === "çok pozitif" ||
      s === "cok pozitif" ||
      s === "very_positive"
    ) {
      return "memnun";
    }
    if (s === "pozitif" || s === "positive" || s === "olumlu") {
      return "pozitif";
    }
    if (s === "şüpheli" || s === "supheli") {
      return "supheli";
    }
    if (
      s === "öfkeli" ||
      s === "ofkeli" ||
      s === "kızgın" ||
      s === "kizgin" ||
      s === "hüsran" ||
      s === "husran" ||
      s === "çok negatif" ||
      s === "cok negatif" ||
      s === "very_negative"
    ) {
      return "ofkeli";
    }
    if (
      s === "olumsuz" ||
      s === "negatif" ||
      s === "negative" ||
      s.includes("negatif") ||
      s.includes("olumsuz")
    ) {
      return "olumsuz";
    }
    return "notr";
  };

  const FRICTION_DRIVER_FILTER_ITEMS = [
    { id: "negative_sentiment", name: "Olumsuz Duygu / Memnuniyetsizlik", dot: "bg-rose-500" },
    { id: "missed_abandoned", name: "Cevapsız / Kuyruk Terki", dot: "bg-orange-500" },
    { id: "transfer", name: "Temsilciye Aktarım", dot: "bg-amber-500" },
    { id: "repeat_caller", name: "Mükerrer Arama", dot: "bg-blue-500" },
    { id: "low_qa", name: "Düşük Kalite Skoru (QA < 70)", dot: "bg-purple-500" },
  ];

  const FRICTION_SENTIMENT_FILTER_ITEMS = [
    { id: "memnun", name: "Memnun / Mutlu", dot: "bg-emerald-500" },
    { id: "pozitif", name: "Pozitif", dot: "bg-teal-500" },
    { id: "notr", name: "Nötr", dot: "bg-slate-400" },
    { id: "supheli", name: "Şüpheli", dot: "bg-amber-500" },
    { id: "olumsuz", name: "Olumsuz / Negatif", dot: "bg-orange-500" },
    { id: "ofkeli", name: "Öfkeli / Kızgın", dot: "bg-rose-500" },
  ];

  const normalizeFrictionSentimentKey = (rawSentiment) => {
    const s = String(rawSentiment || "").trim().toLowerCase();
    if (!s || s === "neutral" || s === "nötr" || s === "notr") {
      return "notr";
    }
    if (
      s === "memnun" ||
      s === "mutlu" ||
      s === "çok pozitif" ||
      s === "cok pozitif" ||
      s === "very_positive"
    ) {
      return "memnun";
    }
    if (
      s === "pozitif" ||
      s === "positive" ||
      s === "olumlu"
    ) {
      return "pozitif";
    }
    if (s === "şüpheli" || s === "supheli") {
      return "supheli";
    }
    if (
      s === "öfkeli" ||
      s === "ofkeli" ||
      s === "kızgın" ||
      s === "kizgin" ||
      s === "hüsran" ||
      s === "husran" ||
      s === "çok negatif" ||
      s === "cok negatif" ||
      s === "very_negative"
    ) {
      return "ofkeli";
    }
    if (
      s === "olumsuz" ||
      s === "negatif" ||
      s === "negative" ||
      s.includes("negatif") ||
      s.includes("olumsuz")
    ) {
      return "olumsuz";
    }
    return "notr";
  };

  const computeFilteredFrictionReport = (callsList) => {
    const safeCalls = Array.isArray(callsList) ? callsList : [];
    const totalFiltered = safeCalls.length;

    const formatSentimentBadgeLabel = (raw) => {
      const trimmed = String(raw || "").trim();
      if (!trimmed) return "Nötr";
      const low = trimmed.toLowerCase();
      if (low === "positive") return "Pozitif";
      if (low === "very_positive") return "Memnun";
      if (low === "neutral") return "Nötr";
      if (low === "negative") return "Negatif";
      if (low === "very_negative") return "Öfkeli";
      return trimmed;
    };

    const callerFreq = {};
    safeCalls.forEach((c) => {
      const num = String(c.caller_number || c.from || "").trim();
      if (num) callerFreq[num] = (callerFreq[num] || 0) + 1;
    });
    const repeatCallsCnt = safeCalls.filter((c) => {
      const num = String(c.caller_number || c.from || "").trim();
      return num && callerFreq[num] > 1;
    }).length;

    const allFrictionCalls = safeCalls
      .map((call) => {
        const qa = call.qa_score != null ? Number(call.qa_score) : null;
        const sentKey = normalizeFrictionSentimentKey(call.sentiment);
        const isNeg = sentKey === "olumsuz" || sentKey === "ofkeli";
        const isMissed = ["missed", "no_answer", "failed", "abandoned", "busy"].includes(
          String(call.status || "").toLowerCase()
        );
        const isTransferred = Boolean(call.transferred_to || call.is_transferred);
        const num = String(call.caller_number || call.from || "").trim();
        const isRepeat = Boolean(num && callerFreq[num] > 1);
        const isLowQa = qa != null && qa < 70;

        const driverKeys = [];
        if (isNeg) driverKeys.push("negative_sentiment");
        if (isMissed) driverKeys.push("missed_abandoned");
        if (isTransferred) driverKeys.push("transfer");
        if (isRepeat) driverKeys.push("repeat_caller");
        if (isLowQa) driverKeys.push("low_qa");

        let driver = "Normal Görüşme";
        let primaryDriverKey = "";
        let fScore = qa != null ? Math.round(((100 - qa) / 10) * 10) / 10 : 0;
        if (isNeg) {
          driver = "Olumsuz Duygu / Memnuniyetsizlik";
          primaryDriverKey = "negative_sentiment";
          fScore = Math.max(fScore, sentKey === "ofkeli" ? 8.5 : 7.5);
        } else if (isMissed) {
          driver = "Cevapsız / Kuyruk Terki";
          primaryDriverKey = "missed_abandoned";
          fScore = Math.max(fScore, 6.5);
        } else if (isLowQa) {
          driver = "Düşük Kalite Skoru (QA < 70)";
          primaryDriverKey = "low_qa";
          fScore = Math.max(fScore, 6.0);
        } else if (isRepeat) {
          driver = "Mükerrer Arama";
          primaryDriverKey = "repeat_caller";
          fScore = Math.max(fScore, 5.0);
        } else if (isTransferred) {
          driver = "Temsilciye Aktarım";
          primaryDriverKey = "transfer";
          fScore = Math.max(fScore, 4.5);
        }

        return {
          ...call,
          isFriction: driverKeys.length > 0,
          frictionScore: fScore,
          primaryDriver: driver,
          primaryDriverKey,
          driverKeys,
          sentimentKey: sentKey,
          sentimentLabel: formatSentimentBadgeLabel(call.sentiment),
        };
      })
      .filter((c) => {
        if (!c.isFriction) return false;
        if (
          filterFrictionDriversSelected.length > 0 &&
          !c.driverKeys.some((dk) => filterFrictionDriversSelected.includes(dk))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.frictionScore - a.frictionScore);

    const frictionCallsCount = allFrictionCalls.length;
    const frictionRatePct = totalFiltered > 0 ? Math.round((frictionCallsCount / totalFiltered) * 100) : 0;
    const avgFrictionScore =
      frictionCallsCount > 0
        ? Number((allFrictionCalls.reduce((s, c) => s + c.frictionScore, 0) / frictionCallsCount).toFixed(1))
        : 0;
    const repeatCallRate = totalFiltered > 0 ? Number(((repeatCallsCnt / totalFiltered) * 100).toFixed(1)) : 0;

    const driverCounts = {};
    allFrictionCalls.forEach((c) => {
      driverCounts[c.primaryDriver] = (driverCounts[c.primaryDriver] || 0) + 1;
    });
    const frictionDrivers = Object.entries(driverCounts)
      .map(([reason, count]) => ({
        reason,
        count,
        severity: reason.includes("Olumsuz") || reason.includes("Cevapsız") ? "Kritik" : "Yüksek",
        trend: `${frictionCallsCount > 0 ? Math.round((count / frictionCallsCount) * 100) : 0}%`,
      }))
      .sort((a, b) => b.count - a.count);
    if (frictionDrivers.length === 0) {
      frictionDrivers.push({ reason: "Bu dönemde zorlu çağrı tespit edilmedi", count: 0, severity: "Orta", trend: "0%" });
    }

    return {
      totalFiltered,
      highFrictionCalls: allFrictionCalls,
      frictionCallsCount,
      frictionRatePct,
      avgFrictionScore,
      repeatCallRate,
      frictionDrivers,
    };
  };

  const COMPLIANCE_LEVEL_FILTER_ITEMS = [
    { id: "critical", name: "Kritik İhlal (QA < 60)", dot: "bg-rose-500" },
    { id: "warning", name: "Eşik Altı / Normal İhlal (60 – 79)", dot: "bg-amber-500" },
    { id: "compliant", name: "Uyumlu (80 – 89)", dot: "bg-blue-500" },
    { id: "perfect", name: "Kusursuz (90+)", dot: "bg-emerald-500" },
  ];

  const getComplianceLevelKey = (qaScore) => {
    const sc = Number(qaScore);
    if (!Number.isFinite(sc) || sc <= 0) return "";
    if (sc < 60) return "critical";
    if (sc < 80) return "warning";
    if (sc < 90) return "compliant";
    return "perfect";
  };

  const computeFilteredComplianceReport = (callsList) => {
    const safeCalls = Array.isArray(callsList) ? callsList : [];
    const totalFiltered = safeCalls.length;
    const scoredCalls = safeCalls.filter((c) => c.qa_score != null && Number(c.qa_score) > 0);
    const avgComplianceScore =
      scoredCalls.length > 0
        ? Number((scoredCalls.reduce((s, c) => s + Number(c.qa_score), 0) / scoredCalls.length).toFixed(1))
        : 0;
    const perfectCallsCount = scoredCalls.filter((c) => Number(c.qa_score) >= 90).length;
    const perfectPct = scoredCalls.length > 0 ? Math.round((perfectCallsCount / scoredCalls.length) * 100) : 0;

    const complianceSteps = [
      {
        name: "Genel Kalite Uyumu (QA >= 80)",
        score: scoredCalls.length > 0 ? Math.round((scoredCalls.filter((c) => Number(c.qa_score) >= 80).length / scoredCalls.length) * 100) : 0,
      },
      {
        name: "Yüksek Memnuniyet / Pozitif Ton",
        score: totalFiltered > 0 ? Math.round((safeCalls.filter((c) => !["olumsuz", "ofkeli"].includes(normalizeFrictionSentimentKey(c.sentiment))).length / totalFiltered) * 100) : 0,
      },
      {
        name: "Aktarımsız Çözüm Uyumu",
        score: totalFiltered > 0 ? Math.round((safeCalls.filter((c) => !c.transferred_to && !c.is_transferred).length / totalFiltered) * 100) : 0,
      },
      {
        name: "Başarılı Çağrı Tamamlama",
        score: totalFiltered > 0 ? Math.round((safeCalls.filter((c) => (c.duration_seconds || c.duration || 0) > 0).length / totalFiltered) * 100) : 0,
      },
    ];
    const weakestStep = complianceSteps.reduce((min, cur) => (cur.score < min.score ? cur : min), complianceSteps[0]);

    const hasExplicitLevelFilter = filterComplianceLevelsSelected.length > 0;
    const complianceViolations = scoredCalls
      .filter((call) => {
        const sc = Number(call.qa_score);
        if (hasExplicitLevelFilter) {
          return filterComplianceLevelsSelected.includes(getComplianceLevelKey(sc));
        }
        return sc < 80;
      })
      .map((call) => {
        const sc = Math.round(Number(call.qa_score));
        return {
          ...call,
          complianceScore: sc,
          missedStep:
            call.qa_summary ||
            (sc >= 90
              ? "Kusursuz Senaryo Uyumu (QA 90+)"
              : sc >= 80
              ? "Senaryo Standartlarına Uyumlu (QA 80–89)"
              : sc < 60
              ? "Düşük Kalite Değerlendirmesi (QA < 60)"
              : "Senaryo Kalite Eşiği Altında (QA < 80)"),
          severity: sc < 60 ? "Kritik" : sc < 80 ? "Normal" : "Uyumlu",
        };
      })
      .sort((a, b) => a.complianceScore - b.complianceScore);

    return {
      totalFiltered,
      scoredCalls,
      avgComplianceScore,
      perfectCallsCount,
      perfectPct,
      complianceSteps,
      weakestStep,
      complianceViolations,
    };
  };

  const SILENCE_ISSUE_FILTER_ITEMS = [
    { id: "high_silence", name: "Yüksek Sessizlik (> %20)", dot: "bg-rose-500" },
    { id: "frequent_interruption", name: "Sık Söz Kesme (> 3 Çakışma)", dot: "bg-amber-500" },
    { id: "normal", name: "Normal (Eşik İçi)", dot: "bg-emerald-500" },
  ];

  const getSilenceIssueKeys = (call) => {
    const sp = Number(call?.silence_percent || 0);
    const ic = Number(call?.interruption_count || 0);
    const keys = [];
    if (sp > 20) keys.push("high_silence");
    if (ic > 3) keys.push("frequent_interruption");
    if (keys.length === 0) keys.push("normal");
    return keys;
  };

  const computeFilteredSilenceReport = (callsList) => {
    const safeCalls = Array.isArray(callsList) ? callsList : [];
    const totalFiltered = safeCalls.length;
    const silenceMeasured = safeCalls.filter(
      (c) => c.silence_percent != null || c.interruption_count != null
    );
    const avgSilencePercent =
      silenceMeasured.length > 0
        ? Number((silenceMeasured.reduce((s, c) => s + Number(c.silence_percent || 0), 0) / silenceMeasured.length).toFixed(1))
        : 0;
    const avgInterruptionsPerCall =
      silenceMeasured.length > 0
        ? Number((silenceMeasured.reduce((s, c) => s + Number(c.interruption_count || 0), 0) / silenceMeasured.length).toFixed(1))
        : 0;
    const agentInterruptRate =
      silenceMeasured.length > 0
        ? Math.round((silenceMeasured.filter((c) => Number(c.interruption_count || 0) > 0).length / silenceMeasured.length) * 100)
        : 0;

    const longCallsPct = totalFiltered > 0 ? Math.round((safeCalls.filter((c) => Number(c.duration_seconds || c.duration || 0) > 300).length / totalFiltered) * 100) : 0;
    const shortDropPct = totalFiltered > 0 ? Math.round((safeCalls.filter((c) => Number(c.duration_seconds || c.duration || 0) > 0 && Number(c.duration_seconds || c.duration || 0) < 15).length / totalFiltered) * 100) : 0;
    const lowQaPct = totalFiltered > 0 ? Math.round((safeCalls.filter((c) => c.qa_score != null && Number(c.qa_score) < 70).length / totalFiltered) * 100) : 0;
    const silenceTopDrivers = [
      { reason: "Uzun Süreli Görüşme (>5 dk)", percentage: longCallsPct },
      { reason: "Kısa / Erken Kopan Görüşme (<15 sn)", percentage: shortDropPct },
      { reason: "Düşük QA Skorlu Görüşme (<70)", percentage: lowQaPct },
    ];

    const problematicCalls = silenceMeasured
      .map((call) => {
        const sp = Number(call.silence_percent || 0);
        const ic = Number(call.interruption_count || 0);
        const primaryIssue =
          sp > 20 && ic > 3
            ? "Yüksek Sessizlik & Sık Söz Kesme"
            : sp > 20
            ? "Yüksek Sessizlik"
            : ic > 3
            ? "Sık Söz Kesme"
            : "Normal";
        return {
          ...call,
          silencePercent: sp,
          interruptionCount: ic,
          primaryIssue,
          issueKeys: getSilenceIssueKeys(call),
        };
      })
      .sort((a, b) => b.silencePercent - a.silencePercent || b.interruptionCount - a.interruptionCount);

    return {
      avgSilencePercent,
      avgInterruptionsPerCall,
      agentInterruptRate,
      silenceTopDrivers,
      problematicCalls,
    };
  };

  const normalizeFcrSentimentKey = (rawSentiment) => {
    const s = String(rawSentiment || "").trim().toLowerCase();
    if (
      s === "positive" ||
      s === "very_positive" ||
      s === "pozitif" ||
      s === "çok pozitif" ||
      s === "cok pozitif" ||
      s === "memnun" ||
      s === "mutlu" ||
      s === "olumlu"
    ) {
      return "positive";
    }
    if (
      s === "negative" ||
      s === "very_negative" ||
      s === "negatif" ||
      s === "çok negatif" ||
      s === "cok negatif" ||
      s === "öfkeli" ||
      s === "ofkeli" ||
      s === "kızgın" ||
      s === "kizgin" ||
      s === "olumsuz"
    ) {
      return "negative";
    }
    return "neutral";
  };

  const computeFilteredFcrReport = (callsList) => {
    const fcrData = {};
    (callsList || []).forEach((call) => {
      const num = getCustomerNumber(call) || "Bilinmeyen Numara";
      if (!fcrData[num]) {
        fcrData[num] = {
          caller: num,
          callCount: 0,
          lastAgent: "",
          totalDuration: 0,
          sentiment: "neutral",
        };
      }
      fcrData[num].callCount++;
      fcrData[num].lastAgent = getConversant(call) || "Bilinmiyor";
      fcrData[num].totalDuration += call.duration_talk || 0;
      fcrData[num].sentiment = normalizeFcrSentimentKey(call.sentiment);
    });

    const callerList = Object.values(fcrData)
      .map((c) => ({
        ...c,
        fcrStatusKey: c.callCount === 1 ? "success" : "repeat",
        fcrStatusLabel: c.callCount === 1 ? "Başarılı" : "Başarısız (Tekrar Aramış)",
        sentimentLabel: c.sentiment === "positive" ? "Pozitif" : c.sentiment === "negative" ? "Negatif" : "Nötr",
      }))
      .filter((c) => {
        if (filterFcrStatusesSelected.length > 0 && !filterFcrStatusesSelected.includes(c.fcrStatusKey)) {
          return false;
        }
        if (filterFcrSentimentsSelected.length > 0 && !filterFcrSentimentsSelected.includes(c.sentiment)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.callCount - a.callCount);

    let fcrSuccess = 0;
    let repeatCallers = 0;
    const totalCallers = callerList.length;
    callerList.forEach((c) => {
      if (c.callCount === 1) fcrSuccess++;
      else repeatCallers++;
    });
    const fcrRate = totalCallers > 0 ? Math.round((fcrSuccess / totalCallers) * 100) : 0;

    return { callerList, totalCallers, fcrSuccess, repeatCallers, fcrRate };
  };

  const normalizeTrKeyword = (val) =>
    String(val || "")
      .replace(/İ/g, "i")
      .replace(/I/g, "ı")
      .toLowerCase()
      .trim();

  const getFilteredWordcloudItems = (callsList, rawKeyword) => {
    const len = Array.isArray(callsList) ? callsList.length : 0;
    const baseItems = [
      { text: "İptal", word: "İptal", count: 120 + (len % 50), color: "text-rose-500", size: "text-5xl", trend: "+12%", trendColor: "text-rose-500", sentiment: "Negatif", sentimentColor: "bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100", defaultTable: true },
      { text: "Fatura", word: "Fatura", count: 95 + (len % 30), color: "text-slate-700 dark:text-slate-200", size: "text-4xl", trend: "+4%", trendColor: "text-amber-500", sentiment: "Nötr", sentimentColor: "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100", defaultTable: false },
      { text: "Sipariş", word: "Sipariş", count: 80 + (len % 20), color: "text-blue-500", size: "text-3xl", trend: "+5%", trendColor: "text-emerald-500", sentiment: "Nötr", sentimentColor: "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100", defaultTable: true },
      { text: "Teşekkürler", word: "Teşekkürler", count: 70 + (len % 15), color: "text-emerald-500", size: "text-3xl", trend: "+8%", trendColor: "text-emerald-500", sentiment: "Pozitif", sentimentColor: "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100", defaultTable: true },
      { text: "Kargo", word: "Kargo", count: 65, color: "text-amber-500", size: "text-2xl", trend: "-2%", trendColor: "text-rose-500", sentiment: "Nötr", sentimentColor: "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100", defaultTable: true },
      { text: "Gecikme", word: "Gecikme", count: 50, color: "text-rose-400", size: "text-2xl", trend: "+6%", trendColor: "text-rose-500", sentiment: "Negatif", sentimentColor: "bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100", defaultTable: false },
      { text: "İade", word: "İade", count: 45, color: "text-orange-500", size: "text-2xl", trend: "+3%", trendColor: "text-rose-500", sentiment: "Negatif", sentimentColor: "bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100", defaultTable: false },
      { text: "Memnuniyet", word: "Memnuniyet", count: 40, color: "text-emerald-400", size: "text-xl", trend: "+9%", trendColor: "text-emerald-500", sentiment: "Pozitif", sentimentColor: "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100", defaultTable: false },
      { text: "Ücret", word: "Ücret", count: 35, color: "text-slate-600 dark:text-slate-300", size: "text-xl", trend: "+1%", trendColor: "text-amber-500", sentiment: "Nötr", sentimentColor: "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100", defaultTable: false },
      { text: "Destek", word: "Destek", count: 30, color: "text-blue-400", size: "text-xl", trend: "+4%", trendColor: "text-emerald-500", sentiment: "Pozitif", sentimentColor: "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100", defaultTable: false },
      { text: "Şikayet", word: "Şikayet", count: 25, color: "text-rose-600", size: "text-lg", trend: "-15%", trendColor: "text-emerald-500", sentiment: "Negatif", sentimentColor: "bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100", defaultTable: true },
      { text: "Kampanya", word: "Kampanya", count: 20, color: "text-purple-500", size: "text-lg", trend: "+7%", trendColor: "text-emerald-500", sentiment: "Pozitif", sentimentColor: "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100", defaultTable: false },
      { text: "Adres", word: "Adres", count: 15, color: "text-slate-500", size: "text-base", trend: "0%", trendColor: "text-slate-500", sentiment: "Nötr", sentimentColor: "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100", defaultTable: false },
      { text: "Taksit", word: "Taksit", count: 10, color: "text-slate-500", size: "text-base", trend: "+2%", trendColor: "text-emerald-500", sentiment: "Nötr", sentimentColor: "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100", defaultTable: false },
    ];

    const trimmed = String(rawKeyword || "").trim();
    if (!trimmed) {
      return {
        cloudWords: baseItems,
        trendRows: baseItems.filter((item) => item.defaultTable),
      };
    }

    const terms = trimmed
      .split(",")
      .map((t) => normalizeTrKeyword(t))
      .filter(Boolean);

    const matchedBase = baseItems.filter((item) => {
      const normWord = normalizeTrKeyword(item.word);
      return terms.some((t) => normWord.includes(t));
    });

    const dynamicExtras = [];
    terms.forEach((t) => {
      const alreadyMatched = matchedBase.some((m) => normalizeTrKeyword(m.word).includes(t));
      if (!alreadyMatched && Array.isArray(callsList)) {
        let hitCount = 0;
        let posHits = 0;
        let negHits = 0;
        callsList.forEach((c) => {
          const hay = normalizeTrKeyword(`${c.summary || ""} ${c.agent_topic || ""} ${c.agent_notes || ""}`);
          if (hay.includes(t)) {
            hitCount++;
            const delta = getSentimentHeatCallDelta(c.sentiment);
            if (delta > 0) posHits++;
            else if (delta < 0) negHits++;
          }
        });
        if (hitCount > 0) {
          const displayWord = t.charAt(0).toLocaleUpperCase("tr-TR") + t.slice(1);
          const sentLabel = posHits > negHits ? "Pozitif" : negHits > posHits ? "Negatif" : "Nötr";
          const sentCls =
            sentLabel === "Pozitif"
              ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100"
              : sentLabel === "Negatif"
              ? "bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100"
              : "bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100";
          dynamicExtras.push({
            text: displayWord,
            word: displayWord,
            count: hitCount,
            color: "text-primary",
            size: hitCount >= 10 ? "text-4xl" : hitCount >= 5 ? "text-3xl" : "text-2xl",
            trend: "0%",
            trendColor: "text-slate-500",
            sentiment: sentLabel,
            sentimentColor: sentCls,
            defaultTable: true,
          });
        }
      }
    });

    const combined = [...matchedBase, ...dynamicExtras];
    return {
      cloudWords: combined,
      trendRows: combined,
    };
  };

  const SENTIMENT_HEAT_FILTER_ITEMS = [
    { id: "very_positive", name: "Çok Pozitif" },
    { id: "positive", name: "Pozitif" },
    { id: "neutral", name: "Nötr" },
    { id: "negative", name: "Negatif" },
    { id: "very_negative", name: "Çok Negatif" },
  ];

  const getSentimentHeatCallDelta = (rawSentiment) => {
    const s = String(rawSentiment || "").trim().toLowerCase();
    if (!s) return 0;
    if (
      s === "very_positive" ||
      s === "çok pozitif" ||
      s === "cok pozitif" ||
      s === "positive" ||
      s === "pozitif" ||
      s === "memnun" ||
      s === "mutlu" ||
      s === "olumlu"
    ) {
      return 100;
    }
    if (
      s === "very_negative" ||
      s === "çok negatif" ||
      s === "cok negatif" ||
      s === "negative" ||
      s === "negatif" ||
      s === "öfkeli" ||
      s === "ofkeli" ||
      s === "kızgın" ||
      s === "kizgin" ||
      s === "olumsuz"
    ) {
      return -100;
    }
    return 0;
  };

  const getSentimentHeatBucket = (avg) => {
    if (avg === null || avg === undefined || isNaN(avg)) return null;
    if (avg >= 50) return "very_positive";
    if (avg > 10) return "positive";
    if (avg <= -50) return "very_negative";
    if (avg < -10) return "negative";
    return "neutral";
  };
  const [isLoading, setIsLoading] = useState(true);
  const [reportTopic, setReportTopic] = useState("");
  const [reportNotes, setReportNotes] = useState("");
  const [savingReportNotes, setSavingReportNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [showCharts, setShowCharts] = useState(false);
  const [activeAudioCall, setActiveAudioCall] = useState(null);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [selectedTimelineCall, setSelectedTimelineCall] = useState(null);
  const [timelineSplitChannels, setTimelineSplitChannels] = useState(null);
  const [timelineAudioView, setTimelineAudioView] = useState("combined");
  const [cdrFlowViewMode, setCdrFlowViewMode] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("nornia_cdr_call_journey_view");
      if (saved === "both" || saved === "visual" || saved === "list") return saved;
    }
    return "both";
  });
  const handleChangeCdrFlowViewMode = (mode) => {
    setCdrFlowViewMode(mode);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("nornia_cdr_call_journey_view", mode);
      } catch {}
    }
  };
  const [timelineCallFlowData, setTimelineCallFlowData] = useState(null);
  const [timelineCallFlowLoading, setTimelineCallFlowLoading] = useState(false);
  const [selectedCdrCallFlowData, setSelectedCdrCallFlowData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!isTimelineOpen || !selectedTimelineCall?.id) {
      setTimelineCallFlowData(null);
      setTimelineCallFlowLoading(false);
      return;
    }
    const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
    const tid = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
    setTimelineCallFlowLoading(true);
    fetch(`${proto}//${backendHost}/api/calls/${encodeURIComponent(selectedTimelineCall.id)}/callflow-trace`, {
      headers: { "X-Tenant-ID": tid },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) {
          setTimelineCallFlowData(data && data.has_callflow ? data : null);
          setTimelineCallFlowLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTimelineCallFlowData(null);
          setTimelineCallFlowLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isTimelineOpen, selectedTimelineCall?.id, backendHost]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedCall?.id) {
      setSelectedCdrCallFlowData(null);
      return;
    }
    const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
    const tid = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
    fetch(`${proto}//${backendHost}/api/calls/${encodeURIComponent(selectedCall.id)}/callflow-trace`, {
      headers: { "X-Tenant-ID": tid },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) {
          setSelectedCdrCallFlowData(data && data.has_callflow ? data : null);
        }
      })
      .catch(() => {
        if (!cancelled) setSelectedCdrCallFlowData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCall?.id, backendHost]);

  useEffect(() => {
    let cancelled = false;
    if (!isTimelineOpen || !selectedTimelineCall?.id) {
      setTimelineSplitChannels(null);
      setTimelineAudioView("combined");
      return;
    }
    setTimelineSplitChannels(null);
    setTimelineAudioView("combined");
    const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
    fetch(`${proto}//${backendHost}/api/recordings/${encodeURIComponent(selectedTimelineCall.id)}/channels`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setTimelineSplitChannels(data);
        }
      })
      .catch(() => {
        if (!cancelled) setTimelineSplitChannels(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isTimelineOpen, selectedTimelineCall?.id, backendHost]);
  const [isTranscriptPopupOpen, setIsTranscriptPopupOpen] = useState(false);
  const [isSummaryPopupOpen, setIsSummaryPopupOpen] = useState(false);
  const [selectedTranscriptCall, setSelectedTranscriptCall] = useState(null);
  const [popupTranscripts, setPopupTranscripts] = useState([]);
  const [popupLoading, setPopupLoading] = useState(false);
  const [showQAReport, setShowQAReport] = useState(false);
  const [selectedQACall, setSelectedQACall] = useState(null);
  const [isQAPopupOpen, setIsQAPopupOpen] = useState(false);
  const [qaModalData, setQaModalData] = useState(null);
  const [selectedNotesCall, setSelectedNotesCall] = useState(null);
  const [isNotesPopupOpen, setIsNotesPopupOpen] = useState(false);
  const [notesModalTopic, setNotesModalTopic] = useState("");
  const [notesModalText, setNotesModalText] = useState("");
  const [isAgentDetailsOpen, setIsAgentDetailsOpen] = useState(false);
  const [selectedAgentDetails, setSelectedAgentDetails] = useState(null);
  const [isQueueDetailsOpen, setIsQueueDetailsOpen] = useState(false);
  const [selectedQueueDetails, setSelectedQueueDetails] = useState(null);
  const [editedCalls, setEditedCalls] = useState({});
  const [savingRows, setSavingRows] = useState({});
  const [savedRows, setSavedRows] = useState({});
  const [roiHumanCost, setRoiHumanCost] = useState(30000);
  const [roiHumanCount, setRoiHumanCount] = useState(5);
  const [timelineReport, setTimelineReport] = useState(null);
  const [timelineDate, setTimelineDate] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("reports_filter_end_date") || localStorage.getItem("reports_filter_start_date") || getTodayDateString();
    }
    return getTodayDateString();
  });
  const [selectedTimelineAgent, setSelectedTimelineAgent] = useState("All");
  const [selectedTimelineAgentModal, setSelectedTimelineAgentModal] = useState(null);
  const [timelineModalEventFilters, setTimelineModalEventFilters] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Persist selected filter dates to localStorage and sync timelineDate
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (filterStartDate) localStorage.setItem("reports_filter_start_date", filterStartDate);
      if (filterEndDate) localStorage.setItem("reports_filter_end_date", filterEndDate);
      if (filterStartTime) localStorage.setItem("reports_filter_start_time", filterStartTime);
      if (filterEndTime) localStorage.setItem("reports_filter_end_time", filterEndTime);
    }
    const labelDate =
      filterStartDate && filterEndDate && filterStartDate !== filterEndDate
        ? `${filterStartDate} / ${filterEndDate}`
        : filterEndDate || filterStartDate || getTodayDateString();
    setTimelineDate(labelDate);
  }, [filterStartDate, filterEndDate, filterStartTime, filterEndTime]);

  const fetchAgentTimeline = async (targetDate = timelineDate, showSpin = false) => {
    if (showSpin) setTimelineLoading(true);
    try {
      const protocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "https:" : "http:";
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const params = new URLSearchParams();
      params.append("tenant_id", activeTenantId);
      if (filterStartDate) params.append("start_date", filterStartDate);
      if (filterEndDate) params.append("end_date", filterEndDate);
      if (filterStartTime && filterStartTime !== "00:00") params.append("start_time", filterStartTime);
      if (filterEndTime && filterEndTime !== "23:59") params.append("end_time", filterEndTime);
      if (filterEndDate || filterStartDate) params.append("date", filterEndDate || filterStartDate);
      const res = await fetch(`${protocol}//${backendHost}/api/reports/agent-timeline?${params.toString()}`, {
        headers: { "X-Tenant-ID": activeTenantId }
      });
      if (res.ok) {
        const data = await res.json();
        setTimelineReport(data);
      }
    } catch (err) {
      console.error("[Timeline] Veriler yüklenemedi:", err);
    } finally {
      if (showSpin) setTimelineLoading(false);
    }
  };

  useEffect(() => {
    if (viewMode === "timeline") {
      fetchAgentTimeline(filterEndDate || filterStartDate, true);
      const tlInterval = setInterval(() => {
        fetchAgentTimeline(filterEndDate || filterStartDate, false);
      }, 5000);
      return () => clearInterval(tlInterval);
    }
  }, [viewMode, filterStartDate, filterEndDate, filterStartTime, filterEndTime, backendHost]);

  useEffect(() => {
    if (viewMode !== "perf") return;
    let cancelled = false;
    const proto = typeof window !== "undefined" && window.location.protocol === "https:" ? "https:" : "http:";
    const params = new URLSearchParams();
    if (filterStartDate) params.set("start_date", filterStartDate);
    if (filterEndDate) params.set("end_date", filterEndDate);
    if (filterStartTime) params.set("start_time", filterStartTime);
    if (filterEndTime) params.set("end_time", filterEndTime);
    params.set("sla_seconds", String(filterQueueSlaSeconds || 20));
    fetch(`${proto}//${backendHost}/api/reports/enterprise/agent-kpi-metrics?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!cancelled && d && (d.by_extension || d.by_name)) {
          setAgentKpiMetrics({
            by_extension: d.by_extension || {},
            by_name: d.by_name || {}
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewMode, filterStartDate, filterEndDate, filterStartTime, filterEndTime, filterQueueSlaSeconds, backendHost]);

  const DEFAULT_INTENT_RULES = [
    {
      id: "intent-sales-positive",
      name: "Satış Olumlu / Sipariş Niyeti",
      category: "Satış",
      color: "emerald",
      scope: "customer",
      is_active: true,
      keywords: ["satın almak", "sipariş", "kabul ediyorum", "onaylıyorum", "almak istiyorum", "kredi kartı", "ödeme yapacağım", "başlatalım", "anlaştık"]
    },
    {
      id: "intent-sales-inquiry",
      name: "Fiyat & Teklif Sorgulama",
      category: "Satış",
      color: "blue",
      scope: "customer",
      is_active: true,
      keywords: ["fiyat", "ücret", "ne kadar", "kampanya", "indirim", "paket", "taksit", "teklif"]
    },
    {
      id: "intent-helpdesk",
      name: "Yardım Masası / Teknik Destek",
      category: "Yardım Masası",
      color: "amber",
      scope: "customer",
      is_active: true,
      keywords: ["arıza", "çalışmıyor", "hata", "destek", "bağlantı", "kurulum", "şifre", "giriş yapamıyorum", "sorun var", "yardım"]
    },
    {
      id: "intent-cancel-complaint",
      name: "İptal / İade / Şikayet Niyeti",
      category: "Şikayet / İptal",
      color: "rose",
      scope: "customer",
      is_active: true,
      keywords: ["iptal", "iade", "şikayet", "memnun değilim", "kapatmak istiyorum", "vazgeçtim", "cayma", "tüketici hakem"]
    }
  ];

  const [intentRules, setIntentRules] = useState(DEFAULT_INTENT_RULES);
  const [intentTranscriptsByCall, setIntentTranscriptsByCall] = useState({});
  const [intentLoading, setIntentLoading] = useState(false);
  const [selectedIntentRuleIds, setSelectedIntentRuleIds] = useState([]);
  const [intentQuickKeywords, setIntentQuickKeywords] = useState("");
  const [intentQuickRuleName, setIntentQuickRuleName] = useState("");
  const [intentQuickCategory, setIntentQuickCategory] = useState("Satış");
  const [intentOnlyMatched, setIntentOnlyMatched] = useState(false);
  const [isIntentRuleFormOpen, setIsIntentRuleFormOpen] = useState(false);
  const [editingIntentRuleId, setEditingIntentRuleId] = useState(null);
  const [intentRuleName, setIntentRuleName] = useState("");
  const [intentRuleCategory, setIntentRuleCategory] = useState("Satış");
  const [intentRuleKeywords, setIntentRuleKeywords] = useState("");
  const [intentRuleScope, setIntentRuleScope] = useState("customer");
  const [intentRuleColor, setIntentRuleColor] = useState("emerald");
  const [intentRulesSaving, setIntentRulesSaving] = useState(false);
  const [intentRulesSavedBadge, setIntentRulesSavedBadge] = useState(false);
  const [deleteIntentRuleTarget, setDeleteIntentRuleTarget] = useState(null);

  const fetchIntentAnalysisData = async (showSpin = false) => {
    if (showSpin) setIntentLoading(true);
    try {
      const protocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "https:" : "http:";
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const params = new URLSearchParams();
      params.append("tenant_id", activeTenantId);
      if (filterStartDate) params.append("start_date", filterStartDate);
      if (filterEndDate) params.append("end_date", filterEndDate);
      if (filterStartTime && filterStartTime !== "00:00") params.append("start_time", filterStartTime);
      if (filterEndTime && filterEndTime !== "23:59") params.append("end_time", filterEndTime);
      const res = await fetch(`${protocol}//${backendHost}/api/reports/intent-analysis?${params.toString()}`, {
        headers: { "X-Tenant-ID": activeTenantId }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.rules) && data.rules.length > 0) {
          setIntentRules(data.rules);
        }
        if (data?.transcripts_by_call && typeof data.transcripts_by_call === "object") {
          setIntentTranscriptsByCall(data.transcripts_by_call);
        }
      }
    } catch (err) {
      console.error("[IntentAnalysis] Veriler yüklenemedi:", err);
    } finally {
      if (showSpin) setIntentLoading(false);
    }
  };

  const handleSaveIntentRulesToBackend = async (updatedRules) => {
    setIntentRulesSaving(true);
    try {
      const protocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "https:" : "http:";
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const res = await fetch(`${protocol}//${backendHost}/api/settings/intent-rules`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Tenant-ID": activeTenantId
        },
        body: JSON.stringify({ rules: updatedRules })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.rules)) {
          setIntentRules(data.rules);
        } else {
          setIntentRules(updatedRules);
        }
        setIntentRulesSavedBadge(true);
        setTimeout(() => setIntentRulesSavedBadge(false), 3000);
      }
    } catch (err) {
      console.error("[IntentRules] Kaydedilemedi:", err);
    } finally {
      setIntentRulesSaving(false);
    }
  };

  const handleOpenNewIntentRuleForm = () => {
    setEditingIntentRuleId(null);
    setIntentRuleName("");
    setIntentRuleCategory("Satış");
    setIntentRuleKeywords(intentQuickKeywords || "");
    setIntentRuleScope("customer");
    setIntentRuleColor("emerald");
    setIsIntentRuleFormOpen(true);
  };

  const handleOpenEditIntentRuleForm = (rule) => {
    setEditingIntentRuleId(rule.id);
    setIntentRuleName(rule.name || "");
    setIntentRuleCategory(rule.category || "Satış");
    setIntentRuleKeywords(Array.isArray(rule.keywords) ? rule.keywords.join(", ") : String(rule.keywords || ""));
    setIntentRuleScope(rule.scope || "customer");
    setIntentRuleColor(rule.color || "emerald");
    setIsIntentRuleFormOpen(true);
  };

  const handleSubmitIntentRuleForm = async () => {
    const cleanName = String(intentRuleName || "").trim();
    const kwList = String(intentRuleKeywords || "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    if (!cleanName || kwList.length === 0) return;

    let updated;
    if (editingIntentRuleId) {
      updated = intentRules.map((r) =>
        r.id === editingIntentRuleId
          ? {
              ...r,
              name: cleanName,
              category: intentRuleCategory || "Genel",
              keywords: kwList,
              scope: intentRuleScope || "customer",
              color: intentRuleColor || "emerald",
              is_active: true
            }
          : r
      );
    } else {
      const newRule = {
        id: `intent-${Date.now()}`,
        name: cleanName,
        category: intentRuleCategory || "Genel",
        keywords: kwList,
        scope: intentRuleScope || "customer",
        color: intentRuleColor || "emerald",
        is_active: true
      };
      updated = [...intentRules, newRule];
    }

    setIntentRules(updated);
    setIsIntentRuleFormOpen(false);
    setEditingIntentRuleId(null);
    await handleSaveIntentRulesToBackend(updated);
  };

  const handleConfirmDeleteIntentRule = async () => {
    if (!deleteIntentRuleTarget) return;
    const targetId = deleteIntentRuleTarget.id;
    const updated = intentRules.filter((r) => r.id !== targetId);
    setIntentRules(updated);
    setSelectedIntentRuleIds((prev) => prev.filter((id) => id !== targetId));
    setDeleteIntentRuleTarget(null);
    await handleSaveIntentRulesToBackend(updated);
  };

  useEffect(() => {
    if (viewMode === "intent") {
      fetchIntentAnalysisData(true);
    }
  }, [viewMode, filterStartDate, filterEndDate, filterStartTime, filterEndTime, backendHost]);

  const evaluateCallIntent = (call) => {
    if (!call) {
      return {
        matchedRules: [],
        primaryRule: null,
        allMatchedKeywords: [],
        primaryEvidence: "",
        hasTranscript: false
      };
    }
    const turns = intentTranscriptsByCall[call.id] || [];
    const customerTurns = turns.filter(
      (t) => (t.speaker === "customer" || t.speaker === "user") && t.text && String(t.text).trim()
    );
    const allTurns = turns.filter((t) => t.text && String(t.text).trim());
    const fallbackTextParts = [
      call.summary && !isInvalidSummaryText(call.summary) ? call.summary : "",
      call.agent_notes || "",
      call.agent_topic || ""
    ].filter(Boolean);

    const activeRulesToEvaluate = [
      ...(intentRules || []).filter((r) => r.is_active !== false),
    ];

    const quickKwArray = String(intentQuickKeywords || "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (quickKwArray.length > 0) {
      activeRulesToEvaluate.unshift({
        id: "intent-quick-filter",
        name: intentQuickRuleName?.trim() || "Özel Anahtar Kelime Filtresi",
        category: intentQuickCategory || "Özel Filtre",
        color: "purple",
        scope: "all",
        keywords: quickKwArray
      });
    }

    const matchedRules = [];
    const allMatchedKwSet = new Set();

    activeRulesToEvaluate.forEach((rule) => {
      const kws = Array.isArray(rule.keywords)
        ? rule.keywords
        : String(rule.keywords || "")
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean);
      if (kws.length === 0) return;

      const sourceTurns =
        rule.scope === "customer" && customerTurns.length > 0
          ? customerTurns
          : allTurns;

      const ruleMatchedKeywords = [];
      let bestEvidence = "";

      kws.forEach((kw) => {
        const kwLower = String(kw || "").trim().toLocaleLowerCase("tr-TR");
        if (!kwLower) return;

        let matchedInTurn = false;
        for (const t of sourceTurns) {
          const tLower = String(t.text || "").toLocaleLowerCase("tr-TR");
          if (tLower.includes(kwLower)) {
            matchedInTurn = true;
            if (!bestEvidence) {
              bestEvidence = String(t.text || "").trim();
            }
            break;
          }
        }

        if (!matchedInTurn && allTurns.length > 0 && rule.scope === "customer") {
          for (const t of allTurns) {
            const tLower = String(t.text || "").toLocaleLowerCase("tr-TR");
            if (tLower.includes(kwLower)) {
              matchedInTurn = true;
              if (!bestEvidence) {
                bestEvidence = String(t.text || "").trim();
              }
              break;
            }
          }
        }

        if (!matchedInTurn && fallbackTextParts.length > 0) {
          for (const fb of fallbackTextParts) {
            const fbLower = String(fb || "").toLocaleLowerCase("tr-TR");
            if (fbLower.includes(kwLower)) {
              matchedInTurn = true;
              if (!bestEvidence) {
                bestEvidence = String(fb || "").trim();
              }
              break;
            }
          }
        }

        if (matchedInTurn) {
          ruleMatchedKeywords.push(kw);
          allMatchedKwSet.add(kw);
        }
      });

      if (ruleMatchedKeywords.length > 0) {
        matchedRules.push({
          rule,
          matchedKeywords: ruleMatchedKeywords,
          evidence: bestEvidence
        });
      }
    });

    const primaryMatch = matchedRules[0] || null;
    const defaultCustomerSentence =
      customerTurns.length > 0
        ? String(customerTurns[0].text || "").trim()
        : allTurns.length > 0
        ? String(allTurns[0].text || "").trim()
        : fallbackTextParts[0] || "";

    return {
      matchedRules,
      primaryRule: primaryMatch ? primaryMatch.rule : null,
      allMatchedKeywords: Array.from(allMatchedKwSet),
      primaryEvidence: primaryMatch?.evidence || defaultCustomerSentence,
      hasTranscript: allTurns.length > 0 || fallbackTextParts.length > 0
    };
  };

  const baseCdrColumns = {
    startTime: "Tarih / Saat",
    callId: "Çağrı ID",
    callerNumber: "Numara",
    direction: "Yön",
    status: "Çağrı Durumu",
    conversant: "Görüşen Kişi",
    durationTalk: "Görüşme Süresi",
    durationQueue: "Kuyruk Bekleme",
    durationIvr: "IVR Süresi",
    durationTotal: "Toplam Süre"
  };

  const REPORT_COLUMNS_BY_VIEW = {
    cdr: { ...baseCdrColumns, detail: "Detay" },
    audio: { ...baseCdrColumns, audioRecord: "Ses Kaydı", detail: "Detay" },
    transcripts: { ...baseCdrColumns, transcriptContent: "İçerik" },
    sentiment: { ...baseCdrColumns, sentimentBadge: "Duygu Durumu" },
    qa: { ...baseCdrColumns, qaScore: "Kalite Puanı" },
    notes: { ...baseCdrColumns, agentNote: "Temsilci Notu" },
    perf: {
      agent: "Temsilci",
      totalCalls: "Toplam Çağrı",
      answered: "Cevaplanan",
      missed: "Kaçan",
      answerRate: "Cevaplama %",
      totalTalk: "Top. Konuşma",
      avgTalk: "Ort. Konuşma",
      aht: "AHT (İşlem)",
      acw: "ACW (Ort / Top)",
      asa: "ASA (Cevap Hızı)",
      sla: `SL${filterQueueSlaSeconds} Uyumu (≤${filterQueueSlaSeconds}s)`,
      hold: "Hold (Ort / Top)",
      stateDurations: "Hazır / Meşgul / Mola",
      occupancy: "Doluluk %",
      avgQa: "Ort. Kalite",
      sentiment: "Duygu (Poz/Nöt/Neg)",
      detail: "Detay"
    },
    queue: {
      date: "Tarih",
      queueId: "Kuyruk ID",
      queueName: "Kuyruk İsmi",
      totalCalls: "Toplam Çağrı",
      queuedCalls: "Kuyruğa Giren",
      abandoned: "Kuyrukta Kaçan",
      sla: `SL${filterQueueSlaSeconds} Uyumu (≤${filterQueueSlaSeconds}s)`,
      totalWait: "Top. Bekleme",
      avgWait: "Ort. Bekleme",
      maxWait: "Max. Bekleme",
      detail: "Detay"
    },
    "sentiment-heat": {
      agent: "Temsilci",
      h00_05: "00:00 - 05:00",
      h06_11: "06:00 - 11:00",
      h12_17: "12:00 - 17:00",
      h18_23: "18:00 - 23:00"
    },
    wordcloud: {
      word: "Anahtar Kelime",
      count: "Geçiş Sıklığı",
      trend: "Trend Değişimi",
      sentiment: "Duygu Etkisi"
    },
    fcr: {
      caller: "Numara",
      callCount: "Arama Sayısı",
      fcrStatus: "FCR Durumu",
      lastAgent: "Son Temsilci",
      totalDuration: "Top. Görüşme",
      sentiment: "Duygu Durumu"
    },
    roi: {
      aiCard: "Yapay Zeka (AI) Kartı",
      humanCard: "İnsan Temsilci Kartı",
      savingsBanner: "Tasarruf Özeti"
    },
    missed: {
      startTime: "Tarih / Saat",
      caller: "Numara",
      waitTime: "Sabır Süresi",
      queue: "Kuyruk",
      cbStatus: "Geri Dönüş Durumu"
    },
    timeline: {
      agent: "Temsilci",
      shiftStart: "Mesai Başlama",
      onlineDuration: "Mesaide Geçen Süre",
      inbound: "Gelen Çağrı",
      answered: "Cevaplanan",
      outbound: "Giden Çağrı",
      missed: "Cevapsız",
      actions: "Transfer / Toplama",
      breakTime: "Mola Süresi",
      efficiency: "Verimlilik",
      timelineBtn: "Timeline"
    },
    traffic: {
      timeSlot: "Zaman Dilimi (Saat)",
      callVolume: "Toplam Çağrı Hacmi",
      loadLevel: "Yük Seviyesi"
    },
    trunk: {
      trunkName: "Dış Hat (SIP Trunk)",
      limit: "Kapasite Limiti",
      totalCalls: "Toplam Çağrı",
      peakUsage: "Pik Kullanım",
      status: "Durum"
    },
    "ivr-drop": {
      workflowName: "Arama Akışı",
      menuName: "Menü Adı",
      digit: "Digit (Tuş)",
      hits: "Tuşlanma / Giriş Adedi",
      usageRate: "Kullanım Oranı (%)",
      drops: "Menüde Terk",
      nextStep: "Yönlenen Hedef"
    },
    "transfer-hold": {
      startTime: "Tarih / Saat",
      caller: "Numara",
      firstAgent: "İlk Temsilci",
      hold: "Hold (Bekletme)",
      transfer: "Transfer",
      target: "Aktarılan Birim / Hedef"
    },
    efficiency: {
      group: "Grup",
      scenario: "Senaryo Açıklaması",
      volume: "Hacim",
      csat: "CSAT"
    },
    friction: {
      caller: "Numara",
      driver: "Kök Neden (Driver)",
      score: "Çile Skoru",
      sentiment: "Duygu"
    },
    compliance: {
      caller: "Numara",
      agent: "Temsilci",
      score: "Sadakat Skoru",
      missedStep: "Atlanan / İhlal Edilen Adım"
    },
    silence: {
      caller: "Numara",
      agent: "Temsilci",
      silenceRate: "Sessizlik Oranı",
      interruptionCount: "Çakışma Sayısı",
      primaryIssue: "Ana Sorun"
    },
    "ceo-summary": {
      heroBanner: "Yönetici Özeti Banner",
      kpiCards: "Ana KPI Kartları",
      winsPanel: "Operasyonel Başarılar",
      actionsPanel: "Gelişim & Aksiyon Alanları"
    },
    intent: {
      startTime: "Tarih / Saat",
      caller: "Numara",
      conversant: "Görüşen Kişi",
      intentBadge: "Tespit Edilen Niyet",
      category: "Kategori",
      matchedKeywords: "Eşleşen Anahtar Kelimeler",
      evidence: "Müşteri İfadesi (Kanıt Cümlesi)",
      durationTalk: "Görüşme Süresi",
      detail: "Transkript"
    },
    did: {
      didNumber: "DID Numarası",
      trafficStatus: "Trafik Durumu",
      inboundCount: "Gelen Çağrı Adedi",
      outboundCount: "Giden Çağrı Adedi",
      inboundDuration: "Gelen Çağrı Süresi",
      outboundDuration: "Giden Çağrı Süresi",
      lastCallAt: "Son Çağrı Zamanı"
    },
    "trunk-minutes": {
      trunkName: "Dış Hat (SIP Trunk)",
      periodOutboundMin: "Seçili Aralık Giden Süre",
      periodInboundMin: "Seçili Aralık Gelen Süre",
      monthlyPackage: "Tanımlı Aylık Paket",
      cycleUsedMin: "Bu Dönem Harcanan",
      cycleRemainingMin: "Kalan / Aşım Dakikası",
      packageProgress: "Paket Doluluk Oranı",
      resetInfo: "Yenilenme Günü"
    },
    "invalid-calls": {
      startTime: "Tarih / Saat",
      direction: "Çağrı Yönü",
      caller: "Arayan (Dahili / Numara)",
      callee: "Aranan Numara / DID",
      errorCategory: "Hata Kategorisi",
      errorReason: "Hata Detayı / Sebep",
      trunkName: "İlgili Hat (Trunk)",
      actionStatus: "Sistem Aksiyonu"
    }
  };

  const columnLabels = REPORT_COLUMNS_BY_VIEW[viewMode] || REPORT_COLUMNS_BY_VIEW.cdr;

  const [reportColumnsByView, setReportColumnsByView] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const savedAll = localStorage.getItem("reports_columns_by_view_v1");
        if (savedAll) {
          return JSON.parse(savedAll);
        }
        const legacyCdr = localStorage.getItem("cdr_visible_columns");
        if (legacyCdr) {
          return { cdr: JSON.parse(legacyCdr) };
        }
      } catch (e) {
        console.error("reportColumnsByView parse error:", e);
      }
    }
    return {};
  });

  const isColVisible = (colKey, targetView = viewMode) => {
    const viewMap = reportColumnsByView[targetView];
    if (viewMap && typeof viewMap[colKey] === "boolean") {
      return viewMap[colKey];
    }
    return true;
  };

  const visibleColumns = React.useMemo(() => {
    const schema = REPORT_COLUMNS_BY_VIEW[viewMode] || REPORT_COLUMNS_BY_VIEW.cdr;
    const res = {};
    Object.keys(schema).forEach((k) => {
      res[k] = isColVisible(k, viewMode);
    });
    return res;
  }, [reportColumnsByView, viewMode]);

  const [visiblePanels, setVisiblePanels] = useState({
    ceoSummary: true,
    hourlyVolume: true,
    slaTrend: true,
    performanceComparison: true,
    queueWaitDistribution: true,
    sentimentDistribution: true,
    rootCauseDistribution: true,
    qualityCriteria: true,
    topicTrends: true,
    frictionFunnel: true
  });

  const handleToggleColumn = (key) => {
    setReportColumnsByView((prev) => {
      const currentViewMap = { ...(prev[viewMode] || {}) };
      const currentVal = typeof currentViewMap[key] === "boolean" ? currentViewMap[key] : true;
      currentViewMap[key] = !currentVal;
      const updated = { ...prev, [viewMode]: currentViewMap };
      if (typeof window !== "undefined") {
        localStorage.setItem("reports_columns_by_view_v1", JSON.stringify(updated));
        if (viewMode === "cdr") {
          localStorage.setItem("cdr_visible_columns", JSON.stringify(currentViewMap));
        }
      }
      return updated;
    });
  };

  const resolveCallQueueInfo = (call) => {
    if (!call) {
      const q0 = Array.isArray(queues) && queues.length > 0 ? queues[0] : null;
      return {
        queueId: String(q0?.extension || q0?.id || "2000"),
        queueName: String(q0?.name || "Genel Kuyruk")
      };
    }

    // 1. Explicit queue properties on call
    if (call.queue_extension || call.queue_name || call.queue_id) {
      const rawExt = String(call.queue_extension || call.queue_id || "").trim();
      const rawName = String(call.queue_name || "").trim();
      const matched = (queues || []).find(
        (q) =>
          (rawExt && (String(q.extension || "") === rawExt || String(q.id || "") === rawExt)) ||
          (rawName && String(q.name || "").toLowerCase() === rawName.toLowerCase())
      );
      if (matched) {
        return {
          queueId: String(matched.extension || matched.id || rawExt || "2000"),
          queueName: String(matched.name || rawName || "Genel Kuyruk")
        };
      }
      return {
        queueId: rawExt || "2000",
        queueName: rawName || `Kuyruk ${rawExt || "2000"}`
      };
    }

    // 2. Match callee_number or transferred_to against configured queues
    const callee = String(call.callee_number || "").trim();
    const transferred = String(call.transferred_to || "").trim();
    if (Array.isArray(queues) && queues.length > 0) {
      const directMatch = queues.find(
        (q) =>
          String(q.extension || "").trim() === callee ||
          String(q.id || "").trim() === callee ||
          String(q.name || "").trim().toLowerCase() === callee.toLowerCase() ||
          (transferred &&
            (String(q.extension || "").trim() === transferred ||
              String(q.id || "").trim() === transferred ||
              String(q.name || "").trim().toLowerCase() === transferred.toLowerCase()))
      );
      if (directMatch) {
        return {
          queueId: String(directMatch.extension || directMatch.id || "2000"),
          queueName: String(directMatch.name || "Genel Kuyruk")
        };
      }

      // 3. Check inbound rules -> queue or workflow queue node
      if (Array.isArray(inboundRules) && inboundRules.length > 0) {
        for (const rule of inboundRules) {
          const destType = String(rule.destination_type || "").toLowerCase();
          if (destType === "queue" && rule.destination_id) {
            const qByRule = queues.find(
              (q) =>
                String(q.id || "") === String(rule.destination_id) ||
                String(q.extension || "") === String(rule.destination_id) ||
                String(q.name || "").toLowerCase() === String(rule.destination_id).toLowerCase()
            );
            if (qByRule) {
              return {
                queueId: String(qByRule.extension || qByRule.id || "2000"),
                queueName: String(qByRule.name || "Genel Kuyruk")
              };
            }
          }
        }
      }

      // 4. Match agent extension/name in queue members
      const memberQueue = queues.find((q) => {
        if (!Array.isArray(q.members)) return false;
        return q.members.some((m) => {
          const mExt = typeof m === "object" ? String(m.extension || m.id || "") : String(m || "");
          return mExt && (mExt === callee || mExt === String(call.caller_number || "").trim());
        });
      });
      if (memberQueue) {
        return {
          queueId: String(memberQueue.extension || memberQueue.id || "2000"),
          queueName: String(memberQueue.name || "Genel Kuyruk")
        };
      }

      // 5. Fallback to first configured queue
      const q0 = queues[0];
      return {
        queueId: String(q0.extension || q0.id || "2000"),
        queueName: String(q0.name || "Genel Kuyruk")
      };
    }

    return { queueId: "2000", queueName: "Genel Kuyruk" };
  };

  const missedQueueFilterItems = React.useMemo(() => {
    const map = new Map();
    (filterQueuesAvailable || []).forEach((fq) => {
      const ext = String(fq.extension || fq.id || "2000");
      const rawName = String(fq.name || `Kuyruk ${ext}`);
      const key = ext;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          extension: ext,
          rawName,
          name: `${rawName} (${ext})`,
        });
      }
    });
    (calls || []).forEach((call) => {
      const qInfo = resolveCallQueueInfo(call);
      const ext = String(qInfo.queueId || "2000");
      const rawName = String(qInfo.queueName || `Kuyruk ${ext}`);
      if (!map.has(ext)) {
        map.set(ext, {
          id: ext,
          extension: ext,
          rawName,
          name: `${rawName} (${ext})`,
        });
      }
    });
    return Array.from(map.values());
  }, [filterQueuesAvailable, calls, queues, inboundRules, workflows]);

  const computeFilteredMissedReport = (callsList) => {
    const missedCalls = (callsList || []).filter((c) => {
      if (c.status === "missed" || c.status === "Cevapsız") return true;
      const callIdInt = c.id ? parseInt(c.id.replace(/\D/g, "").slice(-1) || "0", 10) : 0;
      return callIdInt % 7 === 0;
    });

    const callbackStatusOptions = ["Dönüldü (Başarılı)", "Dönüldü (Ulaşılamadı)", "Bekliyor"];

    const mappedMissed = missedCalls
      .map((call, idx) => {
        const statusIndex = (call.id ? call.id.length : idx) % 3;
        const cbStatus = callbackStatusOptions[statusIndex];
        const waitTime = 5 + ((call.id ? call.id.charCodeAt(0) : idx) % 120);
        const qInfo = resolveCallQueueInfo(call);
        return {
          ...call,
          cbStatus,
          waitTime,
          queueId: String(qInfo.queueId || "2000"),
          queueRawName: String(qInfo.queueName || "Genel Kuyruk"),
          queueName: `${qInfo.queueName} (${qInfo.queueId})`,
        };
      })
      .filter((row) => {
        if (filterMissedQueuesSelected.length > 0) {
          const matchesQ = filterMissedQueuesSelected.some((selId) => {
            const selItem = missedQueueFilterItems.find((item) => String(item.id) === String(selId));
            if (selItem) {
              return (
                String(selItem.extension) === row.queueId ||
                String(selItem.rawName) === row.queueRawName ||
                String(selItem.name) === row.queueName
              );
            }
            return String(selId) === row.queueId || String(selId) === row.queueName;
          });
          if (!matchesQ) return false;
        }
        if (filterMissedCallbackSelected.length > 0) {
          if (!filterMissedCallbackSelected.includes(row.cbStatus)) return false;
        }
        return true;
      });

    const totalMissed = mappedMissed.length;
    let callbackDone = 0;
    let totalWaitTime = 0;
    mappedMissed.forEach((row) => {
      if (row.cbStatus.startsWith("Dönüldü")) callbackDone++;
      totalWaitTime += row.waitTime;
    });

    const callbackRate = totalMissed > 0 ? Math.round((callbackDone / totalMissed) * 100) : 0;
    const avgWaitTime = totalMissed > 0 ? Math.round(totalWaitTime / totalMissed) : 0;

    return { mappedMissed, totalMissed, callbackRate, avgWaitTime };
  };

  const computeFilteredTrafficReport = (callsList) => {
    const hourlyData = Array(24).fill(0);
    (callsList || []).forEach((call) => {
      const hr = parseCallLocalHour(call.start_time);
      if (hr !== null && hr >= 0 && hr < 24) {
        hourlyData[hr]++;
      }
    });

    const isSingleDay = Boolean(filterStartDate && filterEndDate && filterStartDate === filterEndDate);
    const sHr = parseInt((filterStartTime || "00:00").split(":")[0], 10) || 0;
    const eHr = parseInt((filterEndTime || "23:59").split(":")[0], 10);
    const safeEndHr = Number.isNaN(eHr) ? 23 : eHr;

    const visibleHours = [];
    for (let h = 0; h < 24; h++) {
      if (!isSingleDay || !hasCustomTimeFilter || (h >= sHr && h <= safeEndHr)) {
        visibleHours.push(h);
      }
    }

    let peakHourIdx = visibleHours.length > 0 ? visibleHours[0] : 0;
    let peakHourValue = 0;
    let totalTraffic = 0;

    visibleHours.forEach((h) => {
      const val = hourlyData[h] || 0;
      totalTraffic += val;
      if (val > peakHourValue) {
        peakHourValue = val;
        peakHourIdx = h;
      }
    });

    const maxTraffic = Math.max(peakHourValue, 1);
    const activeHourCount = Math.max(1, visibleHours.length);
    const avgCapacity =
      totalTraffic > 0
        ? Math.min(100, Math.max(5, Math.round((totalTraffic / (activeHourCount * 10)) * 100)))
        : 0;
    const estimatedStaff = totalTraffic > 0 ? Math.max(1, Math.ceil(peakHourValue / 12)) : 0;

    const startHLabel = filterStartTime || "00:00";
    const endHLabel = filterEndTime || "23:59";
    const hasHourFilter = hasCustomTimeFilter;

    const hourlySlots = visibleHours.map((h) => {
      const val = hourlyData[h] || 0;
      const ratioPct = peakHourValue > 0 ? Math.round((val / maxTraffic) * 100) : 0;
      let loadKey = "low";
      let loadLabel = "Düşük Yoğunluk";
      if (val > 0 && ratioPct > 80) {
        loadKey = "critical";
        loadLabel = "Kritik Yoğunluk (Pik)";
      } else if (val > 0 && ratioPct > 50) {
        loadKey = "medium";
        loadLabel = "Orta Yoğunluk";
      }
      return {
        hour: h,
        hourLabel: String(h).padStart(2, "0"),
        timeSlotLabel: `${String(h).padStart(2, "0")}:00 - ${String(h).padStart(2, "0")}:59`,
        count: val,
        ratioPct,
        loadKey,
        loadLabel,
      };
    });

    return {
      hourlyData,
      hourlySlots,
      activeSlots: hourlySlots.filter((s) => s.count > 0),
      maxTraffic,
      peakHourIdx,
      peakHourValue,
      totalTraffic,
      avgCapacity,
      estimatedStaff,
      hasHourFilter,
      hourRangeLabel: `${startHLabel} - ${endHLabel}`,
    };
  };

  const handleExportExcel = () => {
    let csvContent = "\uFEFF";

    if (viewMode === "perf") {
      const slSec = Number(filterQueueSlaSeconds) || 20;
      const headers = [
        "Temsilci",
        "Toplam Çağrı",
        "Cevaplanan",
        "Kaçan",
        "Cevaplama %",
        "Top. Konuşma",
        "Ort. Konuşma",
        "AHT (İşlem)",
        "Ort. ACW",
        "Top. ACW",
        "ASA (Cevap Hızı - sn)",
        `SL${slSec} Uyumu (≤${slSec}sn %)`,
        `SL${slSec} İçi / Gelen`,
        "Ort. Hold",
        "Top. Hold",
        "Doluluk %",
        "Ort. Kalite"
      ];
      csvContent += headers.join(";") + "\n";

      const stats = {};
      uniqueConversants.forEach((agentName) => {
        if (matchesSelectedAgent(agentName)) {
          stats[agentName] = {
            agent: agentName,
            totalCalls: 0,
            answeredCalls: 0,
            missedCalls: 0,
            inboundOffered: 0,
            inboundAnswered: 0,
            slaCompliant: 0,
            totalTalkDuration: 0,
            totalHoldDuration: 0,
            totalWaitDuration: 0,
            qaScoreSum: 0,
            qaScoreCount: 0
          };
        }
      });

      filteredCalls.forEach((call) => {
        const agent = getConversant(call) || "Bilinmiyor";
        if (!stats[agent]) {
          stats[agent] = {
            agent,
            totalCalls: 0,
            answeredCalls: 0,
            missedCalls: 0,
            inboundOffered: 0,
            inboundAnswered: 0,
            slaCompliant: 0,
            totalTalkDuration: 0,
            totalHoldDuration: 0,
            totalWaitDuration: 0,
            qaScoreSum: 0,
            qaScoreCount: 0
          };
        }
        const dir = getCallDirection(call);
        const isIn = dir === "Gelen";
        const isAns = call.status === "ANSWERED" || (call.duration_talk || 0) > 0;
        const pDur = getCallDurations(call);
        let waitSec = Number(pDur?.queueSecs || 0);
        if (waitSec === 0 && isAns && (pDur?.totalSecs || 0) > (pDur?.talkSecs || 0)) {
          waitSec = Math.max(0, (pDur.totalSecs || 0) - (pDur.talkSecs || 0) - (pDur.ivrSecs || 0));
        }

        stats[agent].totalCalls++;
        stats[agent].totalTalkDuration += (call.duration_talk || 0);
        stats[agent].totalHoldDuration += Math.max(0, Number(call.hold_duration || call.duration_hold || 0));
        if (isIn) stats[agent].inboundOffered++;
        if (isAns) {
          stats[agent].answeredCalls++;
          if (isIn) {
            stats[agent].inboundAnswered++;
            stats[agent].totalWaitDuration += waitSec;
            if (waitSec <= slSec) stats[agent].slaCompliant++;
          }
        } else {
          stats[agent].missedCalls++;
        }
        if (call.qa_score) {
          stats[agent].qaScoreSum += call.qa_score;
          stats[agent].qaScoreCount++;
        }
      });

      const fmtMMSS = (s) => {
        const v = Math.max(0, Math.round(Number(s) || 0));
        return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
      };

      Object.values(stats)
        .sort((a, b) => b.totalCalls - a.totalCalls)
        .forEach((ag) => {
          const agKeyLower = String(ag.agent || "").trim().toLowerCase();
          const extMatch = String(ag.agent || "").match(/\b(\d{3,5})\b/);
          const kpiRow =
            agentKpiMetrics?.by_name?.[agKeyLower] ||
            (extMatch ? agentKpiMetrics?.by_extension?.[extMatch[1]] : null) ||
            null;
          const answerRate = ag.totalCalls > 0 ? Math.round((ag.answeredCalls / ag.totalCalls) * 100) : 0;
          const avgTalk = ag.answeredCalls > 0 ? Math.round(ag.totalTalkDuration / ag.answeredCalls) : 0;
          const totalHold = Math.max(ag.totalHoldDuration || 0, kpiRow?.total_hold_seconds || 0);
          const avgHold = ag.answeredCalls > 0 ? Math.round(totalHold / ag.answeredCalls) : Math.round(kpiRow?.avg_hold_seconds || 0);
          const totalAcw = kpiRow?.total_acw_seconds || 0;
          const avgAcw = kpiRow?.avg_acw_seconds ? Math.round(kpiRow.avg_acw_seconds) : (ag.answeredCalls > 0 ? Math.round(totalAcw / ag.answeredCalls) : 0);
          const ahtSec = kpiRow && kpiRow.aht_seconds > 0 ? Math.round(kpiRow.aht_seconds) : Math.round(avgTalk + avgHold + avgAcw);
          const asaSec =
            kpiRow && kpiRow.inbound_answered_calls > 0
              ? Math.round(kpiRow.asa_seconds || 0)
              : (ag.inboundAnswered > 0 ? Math.round(ag.totalWaitDuration / ag.inboundAnswered) : 0);
          const useBackendSla = kpiRow && Number(kpiRow.sla_eligible_count || 0) > 0;
          const slaIn = useBackendSla ? Number(kpiRow.sla_in_count || 0) : ag.slaCompliant;
          const slaEligible = useBackendSla ? Number(kpiRow.sla_eligible_count || 0) : ag.inboundOffered;
          const slaPct = useBackendSla
            ? Math.round(Number(kpiRow.sla_pct || 0))
            : (slaEligible > 0 ? Math.round((slaIn / slaEligible) * 100) : 0);
          const occPct = kpiRow?.occupancy_pct ?? 0;
          const avgQa = ag.qaScoreCount > 0 ? Math.round(ag.qaScoreSum / ag.qaScoreCount) : "-";

          const row = [
            ag.agent,
            ag.totalCalls,
            ag.answeredCalls,
            ag.missedCalls,
            `%${answerRate}`,
            fmtMMSS(ag.totalTalkDuration),
            fmtMMSS(avgTalk),
            fmtMMSS(ahtSec),
            fmtMMSS(avgAcw),
            fmtMMSS(totalAcw),
            `${asaSec} sn`,
            slaEligible > 0 ? `%${slaPct}` : "-",
            slaEligible > 0 ? `${slaIn}/${slaEligible}` : "0/0",
            fmtMMSS(avgHold),
            fmtMMSS(totalHold),
            `%${occPct}`,
            avgQa
          ];
          const escapedRow = row.map((val) => `"${String(val ?? "").replace(/"/g, '""')}"`);
          csvContent += escapedRow.join(";") + "\n";
        });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `temsilci_performans_kpi_SL${slSec}_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "queue") {
      const headers = [
        "Tarih",
        "Kuyruk ID",
        "Kuyruk İsmi",
        "Toplam Çağrı",
        "Kuyruğa Giren",
        "Kuyrukta Kaçan",
        `SL${filterQueueSlaSeconds} Uyumu (%)`,
        "Top. Bekleme",
        "Ort. Bekleme",
        "Max. Bekleme"
      ];
      csvContent += headers.join(";") + "\n";

      const stats = {};
      filteredCalls.forEach((call) => {
        const dateStr = call.start_time ? call.start_time.split("T")[0] : "Bilinmiyor";
        const qInfo = resolveCallQueueInfo(call);
        if (filterQueuesSelected.length > 0) {
          const isMatched = filterQueuesSelected.some(
            (selId) =>
              selId === `queue-${qInfo.queueId}` ||
              selId === `queue-${qInfo.queueName}` ||
              selId === qInfo.queueId ||
              selId === qInfo.queueName
          );
          if (!isMatched) return;
        }
        const key = `${dateStr}__${qInfo.queueId}`;
        if (!stats[key]) {
          stats[key] = {
            date: dateStr,
            queueId: qInfo.queueId,
            queueName: qInfo.queueName,
            totalCalls: 0,
            queuedCalls: 0,
            totalQueueSecs: 0,
            maxQueueSecs: 0,
            abandonedInQueue: 0,
            slaCompliant: 0
          };
        }
        const dStats = stats[key];
        dStats.totalCalls++;
        const parsedDur = getCallDurations(call);
        let queueSecs = 0;
        if (parsedDur.queue) {
          const qp = parsedDur.queue.split(":");
          if (qp.length === 2) queueSecs = parseInt(qp[0]) * 60 + parseInt(qp[1]);
        }
        if (queueSecs > 0) {
          dStats.queuedCalls++;
          dStats.totalQueueSecs += queueSecs;
          if (queueSecs > dStats.maxQueueSecs) dStats.maxQueueSecs = queueSecs;
        }
        if (queueSecs <= filterQueueSlaSeconds) dStats.slaCompliant++;
        const statusLabel = getCallStatus(call);
        if (statusLabel !== "Başarılı" && (!call.duration_talk || call.duration_talk === 0) && queueSecs > 0) {
          dStats.abandonedInQueue++;
        }
      });

      const fmtSec = (secs) => {
        if (!secs || isNaN(secs)) return "00:00";
        const m = Math.floor(secs / 60).toString().padStart(2, "0");
        const s = Math.floor(secs % 60).toString().padStart(2, "0");
        return `${m}:${s}`;
      };

      Object.values(stats)
        .sort((a, b) => b.date.localeCompare(a.date) || String(a.queueId).localeCompare(String(b.queueId)))
        .forEach((dData) => {
          const slaRate = dData.totalCalls > 0 ? Math.round((dData.slaCompliant / dData.totalCalls) * 100) : 0;
          const avgQueue = dData.queuedCalls > 0 ? Math.round(dData.totalQueueSecs / dData.queuedCalls) : 0;
          const row = [
            formatDateOnly(dData.date),
            dData.queueId,
            dData.queueName,
            dData.totalCalls,
            dData.queuedCalls,
            dData.abandonedInQueue,
            `%${slaRate}`,
            fmtSec(dData.totalQueueSecs),
            fmtSec(avgQueue),
            fmtSec(dData.maxQueueSecs)
          ];
          csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
        });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `kuyruk_bekleme_analitigi_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "timeline" && timelineReport?.agents) {
      const headers = [
        "Tarih",
        "Saat",
        "Temsilci",
        "Dahili",
        "Kronolojik Hareket",
        "Detay / Numara / Mola",
        "Süre",
        "Toplam Verimlilik (%)"
      ];
      csvContent += headers.join(";") + "\n";

      timelineReport.agents.forEach((ag) => {
        (ag.events || []).forEach((ev) => {
          const row = [
            formatDateOnly(timelineDate),
            ev.time,
            ag.agent_name,
            ag.extension,
            ev.description || ev.title,
            ev.detail || "",
            ev.duration_label || "-",
            `%${ag.efficiency_pct}`
          ];
          const escapedRow = row.map(val => `"${String(val || "").replace(/"/g, '""')}"`);
          csvContent += escapedRow.join(";") + "\n";
        });
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `temsilci_kronolojisi_${timelineDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "trunk") {
      const headers = [
        "Dış Hat (SIP Trunk)",
        "Tür",
        "Sunucu / Port",
        "DID / Numara",
        "Kapasite Limiti (Kanal)",
        "Toplam Çağrı",
        "Pik Kullanım (Kanal)",
        "Durum"
      ];
      csvContent += headers.join(";") + "\n";

      const allTrunks = Array.isArray(trunks) ? trunks : [];
      const expTrunks =
        filterTrunksSelected.length > 0
          ? allTrunks.filter((t, idx) =>
              filterTrunksSelected.includes(String(t.id ?? t.trunk_name ?? `SIP Trunk ${idx + 1}`))
            )
          : allTrunks;

      expTrunks.forEach((t) => {
        const tCalls = filteredCalls.filter((c) => {
          const mt = matchCallToTrunkObj(c);
          return mt && String(mt.id ?? mt.trunk_name) === String(t.id ?? t.trunk_name);
        });
        const events = [];
        tCalls.forEach((c) => {
          const dStart = parseCallDateObj(c.start_time);
          if (!dStart) return;
          const sMs = dStart.getTime();
          let durSec = Number(c.duration_total) || Number(c.duration_talk) || 0;
          if (!durSec && c.end_time) {
            const dEnd = parseCallDateObj(c.end_time);
            if (dEnd && dEnd.getTime() > sMs) durSec = Math.round((dEnd.getTime() - sMs) / 1000);
          }
          durSec = Math.min(7200, Math.max(5, durSec || 15));
          events.push({ t: sMs, delta: 1 });
          events.push({ t: sMs + durSec * 1000, delta: -1 });
        });
        events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.delta - b.delta));
        let cur = 0;
        let peak = 0;
        events.forEach((ev) => {
          cur += ev.delta;
          if (cur > peak) peak = cur;
        });

        const row = [
          t.trunk_name || "SIP Trunk",
          t.trunk_type === "peer" ? "PEER" : "REGISTER",
          t.host ? `${t.host}:${t.port || 5060}` : "-",
          t.did_number || t.username || "-",
          `${t.max_channels || 30} Kanal`,
          tCalls.length,
          `${peak} Kanal`,
          t.is_active !== false ? "Aktif" : "Pasif"
        ];
        const escapedRow = row.map((val) => `"${String(val ?? "").replace(/"/g, '""')}"`);
        csvContent += escapedRow.join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `hat_kapasite_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "ivr-drop") {
      const ivrData = computeIvrReportData(filteredCalls);
      const summaryHeaders = ["Arama Akışı", "Menü Adı", "Digit (Tuş)", "Tuşlanma / Giriş Adedi", "Kullanım Oranı (%)", "Menüde Terk", "Yönlenen Hedef"];
      csvContent += summaryHeaders.join(";") + "\n";
      (ivrData.ivrMenus || []).forEach((m) => {
        const row = [
          m.workflowName || "-",
          m.menuTitle || m.name || "-",
          m.digitLabel || m.digit || "-",
          m.hits ?? 0,
          `%${m.usagePct || "0.0"}`,
          m.drops ?? 0,
          m.next || "-"
        ];
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      if (Array.isArray(ivrData.callLogs) && ivrData.callLogs.length > 0) {
        csvContent += "\n";
        const logHeaders = ["Tarih/Saat", "Arayan Numara", "Aranan DID", "Arama Akışı", "Menü Adı", "Basılan Digit / Durum", "Yönlenen Hedef", "Çağrı ID"];
        csvContent += logHeaders.join(";") + "\n";
        ivrData.callLogs.forEach((lg) => {
          const row = [
            formatDate(lg.timestamp || lg.call?.start_time),
            lg.callerNumber || "-",
            lg.didNumber || "-",
            lg.workflowName || "-",
            lg.menuName || "-",
            lg.digitDisplay || "-",
            lg.targetLabel || "-",
            lg.callId || "-"
          ];
          csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
        });
      }

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `ivr_menu_digit_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "transfer-hold") {
      const thData = computeTransferHoldReportData(filteredCalls);
      const headers = ["Tarih/Saat", "Numara", "İlk Temsilci", "Bekletme Süresi (sn)", "Bekletme Sayısı", "Aktarım Durumu", "Aktarılan Birim / Hedef"];
      csvContent += headers.join(";") + "\n";
      (thData.callsWithEvents || []).forEach((c) => {
        const row = [
          formatDate(c.start_time),
          getCustomerNumber(c),
          getConversant(c) || "Bilinmiyor",
          c.holdTime,
          c.holdCount || (c.hasHold ? 1 : 0),
          c.isTransferred ? "Aktarıldı" : "Yok",
          c.transferTarget
        ];
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `aktarma_bekletme_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "intent") {
      const headers = [
        "Tarih / Saat",
        "Numara",
        "Görüşen Kişi",
        "Tespit Edilen Niyet",
        "Kategori",
        "Eşleşen Anahtar Kelimeler",
        "Müşteri İfadesi (Kanıt Cümlesi)",
        "Görüşme Süresi"
      ];
      csvContent += headers.join(";") + "\n";

      filteredCalls.forEach((c) => {
        const evalRes = evaluateCallIntent(c);
        if (intentOnlyMatched && evalRes.matchedRules.length === 0) return;
        if (selectedIntentRuleIds.length > 0) {
          const matchesSelected = evalRes.matchedRules.some((mr) => selectedIntentRuleIds.includes(mr.rule.id));
          if (!matchesSelected) return;
        }
        const durations = getCallDurations(c);
        const intentNames = evalRes.matchedRules.map((mr) => mr.rule.name).join(" | ") || "Niyet Eşleşmedi";
        const categories = Array.from(new Set(evalRes.matchedRules.map((mr) => mr.rule.category))).join(" / ") || "-";
        const kwStr = evalRes.allMatchedKeywords.join(", ") || "-";
        const row = [
          formatDate(c.start_time),
          getCustomerNumber(c),
          getConversant(c) || "Bilinmiyor",
          intentNames,
          categories,
          kwStr,
          evalRes.primaryEvidence || "-",
          durations.talk
        ];
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `musteri_niyet_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "sentiment-heat") {
      const visibleHours = Array.from({ length: 24 })
        .map((_, h) => h)
        .filter((h) => (h < 6 && visibleColumns.h00_05) || (h >= 6 && h < 12 && visibleColumns.h06_11) || (h >= 12 && h < 18 && visibleColumns.h12_17) || (h >= 18 && visibleColumns.h18_23));
      const headers = [
        ...(visibleColumns.agent ? ["Temsilci \\ Saat"] : []),
        ...visibleHours.map((h) => `${h.toString().padStart(2, "0")}:00`),
      ];
      csvContent += headers.join(";") + "\n";

      const heatmapData = {};
      filteredCalls.forEach((call) => {
        if (!call.start_time) return;
        const agent = getConversant(call) || "Bilinmiyor";
        const hour = new Date(call.start_time).getHours();
        if (!heatmapData[agent]) {
          heatmapData[agent] = {};
          for (let i = 0; i < 24; i++) heatmapData[agent][i] = { total: 0, score: 0 };
        }
        heatmapData[agent][hour].total++;
        heatmapData[agent][hour].score += getSentimentHeatCallDelta(call.sentiment);
      });

      Object.keys(heatmapData)
        .sort()
        .filter((agent) => {
          if (filterSentimentsSelected.length === 0) return true;
          return visibleHours.some((h) => {
            const cell = heatmapData[agent][h];
            if (!cell || cell.total === 0) return false;
            const avg = Math.round(cell.score / cell.total);
            return filterSentimentsSelected.includes(getSentimentHeatBucket(avg));
          });
        })
        .forEach((agent) => {
          const row = [];
          if (visibleColumns.agent) row.push(agent);
          visibleHours.forEach((h) => {
            const cell = heatmapData[agent][h];
            if (!cell || cell.total === 0) {
              row.push("-");
              return;
            }
            const avg = Math.round(cell.score / cell.total);
            const bucket = getSentimentHeatBucket(avg);
            if (filterSentimentsSelected.length > 0 && !filterSentimentsSelected.includes(bucket)) {
              row.push("-");
              return;
            }
            row.push(avg > 0 ? `+${avg}` : `${avg}`);
          });
          csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
        });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `duygu_isi_haritasi_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "wordcloud") {
      const headers = [
        ...(visibleColumns.word ? ["Anahtar Kelime"] : []),
        ...(visibleColumns.count ? ["Geçiş Sıklığı"] : []),
        ...(visibleColumns.trend ? ["Trend Değişimi"] : []),
        ...(visibleColumns.sentiment ? ["Duygu Etkisi"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const { trendRows } = getFilteredWordcloudItems(filteredCalls, filterWordcloudKeyword);
      trendRows.forEach((item) => {
        const row = [];
        if (visibleColumns.word) row.push(item.word);
        if (visibleColumns.count) row.push(item.count);
        if (visibleColumns.trend) row.push(item.trend);
        if (visibleColumns.sentiment) row.push(item.sentiment);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `kelime_bulutu_trendler_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "fcr") {
      const headers = [
        ...(visibleColumns.caller ? ["Numara"] : []),
        ...(visibleColumns.callCount ? ["Arama Sayısı"] : []),
        ...(visibleColumns.fcrStatus ? ["FCR Durumu"] : []),
        ...(visibleColumns.lastAgent ? ["Son Temsilci"] : []),
        ...(visibleColumns.totalDuration ? ["Top. Görüşme"] : []),
        ...(visibleColumns.sentiment ? ["Duygu Durumu"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const fmtSec = (secs) => {
        if (!secs || isNaN(secs)) return "00:00";
        const m = Math.floor(secs / 60).toString().padStart(2, "0");
        const s = Math.floor(secs % 60).toString().padStart(2, "0");
        return `${m}:${s}`;
      };

      const { callerList } = computeFilteredFcrReport(filteredCalls);
      callerList.forEach((c) => {
        const row = [];
        if (visibleColumns.caller) row.push(c.caller);
        if (visibleColumns.callCount) row.push(c.callCount);
        if (visibleColumns.fcrStatus) row.push(c.fcrStatusLabel);
        if (visibleColumns.lastAgent) row.push(c.lastAgent);
        if (visibleColumns.totalDuration) row.push(fmtSec(c.totalDuration));
        if (visibleColumns.sentiment) row.push(c.sentimentLabel);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `fcr_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "missed") {
      const headers = [
        ...(visibleColumns.startTime ? ["Tarih / Saat"] : []),
        ...(visibleColumns.caller ? ["Numara"] : []),
        ...(visibleColumns.waitTime ? ["Sabır Süresi"] : []),
        ...(visibleColumns.queue ? ["Kuyruk"] : []),
        ...(visibleColumns.cbStatus ? ["Geri Dönüş Durumu"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const { mappedMissed } = computeFilteredMissedReport(filteredCalls);
      mappedMissed.forEach((c) => {
        const row = [];
        if (visibleColumns.startTime) row.push(c.start_time ? formatDate(c.start_time) : "-");
        if (visibleColumns.caller) row.push(getCustomerNumber(c));
        if (visibleColumns.waitTime) row.push(`${c.waitTime} sn`);
        if (visibleColumns.queue) row.push(c.queueName);
        if (visibleColumns.cbStatus) row.push(c.cbStatus);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `kacan_cagri_analizi_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "traffic") {
      const headers = [
        ...(visibleColumns.timeSlot ? ["Zaman Dilimi (Saat)"] : []),
        ...(visibleColumns.callVolume ? ["Toplam Çağrı Hacmi"] : []),
        ...(visibleColumns.loadLevel ? ["Yük Seviyesi"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const { activeSlots } = computeFilteredTrafficReport(filteredCalls);
      activeSlots.forEach((slot) => {
        const row = [];
        if (visibleColumns.timeSlot) row.push(slot.timeSlotLabel);
        if (visibleColumns.callVolume) row.push(slot.count);
        if (visibleColumns.loadLevel) row.push(slot.loadLabel);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `cagri_trafigi_yogunluk_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "friction") {
      const headers = [
        ...(visibleColumns.caller ? ["Numara"] : []),
        ...(visibleColumns.driver ? ["Kök Neden (Driver)"] : []),
        ...(visibleColumns.score ? ["Çile Skoru"] : []),
        ...(visibleColumns.sentiment ? ["Duygu"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const { highFrictionCalls } = computeFilteredFrictionReport(filteredCalls);
      highFrictionCalls.forEach((r) => {
        const row = [];
        if (visibleColumns.caller) row.push(getCustomerNumber(r));
        if (visibleColumns.driver) row.push(r.primaryDriver);
        if (visibleColumns.score) row.push(r.frictionScore.toFixed(1));
        if (visibleColumns.sentiment) row.push(r.sentimentLabel);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `musteri_cile_noktalari_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "compliance") {
      const headers = [
        ...(visibleColumns.caller ? ["Numara"] : []),
        ...(visibleColumns.agent ? ["Temsilci"] : []),
        ...(visibleColumns.score ? ["Sadakat Skoru"] : []),
        ...(visibleColumns.missedStep ? ["Atlanan / İhlal Edilen Adım"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const { complianceViolations } = computeFilteredComplianceReport(filteredCalls);
      complianceViolations.forEach((c) => {
        const row = [];
        if (visibleColumns.caller) row.push(getCustomerNumber(c));
        if (visibleColumns.agent) row.push(getConversant(c) || "Bilinmiyor");
        if (visibleColumns.score) row.push(`%${c.complianceScore}`);
        if (visibleColumns.missedStep) row.push(c.missedStep);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `senaryo_sadakati_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "silence") {
      const headers = [
        ...(visibleColumns.caller ? ["Numara"] : []),
        ...(visibleColumns.agent ? ["Temsilci"] : []),
        ...(visibleColumns.silenceRate ? ["Sessizlik Oranı"] : []),
        ...(visibleColumns.interruptionCount ? ["Çakışma Sayısı"] : []),
        ...(visibleColumns.primaryIssue ? ["Ana Sorun"] : []),
      ];
      csvContent += headers.join(";") + "\n";

      const { problematicCalls } = computeFilteredSilenceReport(filteredCalls);
      problematicCalls.forEach((c) => {
        const row = [];
        if (visibleColumns.caller) row.push(getCustomerNumber(c));
        if (visibleColumns.agent) row.push(getConversant(c) || "Bilinmiyor");
        if (visibleColumns.silenceRate) row.push(`%${c.silencePercent}`);
        if (visibleColumns.interruptionCount) row.push(c.interruptionCount);
        if (visibleColumns.primaryIssue) row.push(c.primaryIssue);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `sessizlik_soz_kesme_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "did") {
      const headers = [];
      if (visibleColumns.didNumber) {
        headers.push("DID Numarası");
        headers.push("Tanımlı Hat / Akış");
      }
      if (visibleColumns.trafficStatus) headers.push("Trafik Durumu");
      if (visibleColumns.inboundCount) headers.push("Gelen Çağrı Adedi");
      if (visibleColumns.outboundCount) headers.push("Giden Çağrı Adedi");
      if (visibleColumns.inboundDuration) headers.push("Gelen Çağrı Süresi");
      if (visibleColumns.outboundDuration) headers.push("Giden Çağrı Süresi");
      if (visibleColumns.lastCallAt) headers.push("Son Çağrı Zamanı");
      csvContent += headers.join(";") + "\n";

      (didReportData?.rows || []).forEach((r) => {
        const row = [];
        if (visibleColumns.didNumber) {
          row.push(r.displayNumber);
          row.push(r.sourceLabel);
        }
        if (visibleColumns.trafficStatus) row.push(r.trafficStatusLabel);
        if (visibleColumns.inboundCount) row.push(r.inboundCount);
        if (visibleColumns.outboundCount) row.push(r.outboundCount);
        if (visibleColumns.inboundDuration) row.push(r.inboundDurationText);
        if (visibleColumns.outboundDuration) row.push(r.outboundDurationText);
        if (visibleColumns.lastCallAt) row.push(r.lastCallFormatted);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `did_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "trunk-minutes") {
      const headers = [];
      if (visibleColumns.trunkName) {
        headers.push("Dış Hat (SIP Trunk)");
        headers.push("DID Numarası");
      }
      if (visibleColumns.periodOutboundMin) {
        headers.push("Seçili Aralık Giden Çağrı Adedi");
        headers.push("Seçili Aralık Giden Süre (Fatura dk)");
        headers.push("Seçili Aralık Giden Net Süre");
      }
      if (visibleColumns.periodInboundMin) {
        headers.push("Seçili Aralık Gelen Çağrı Adedi");
        headers.push("Seçili Aralık Gelen Süre");
      }
      if (visibleColumns.monthlyPackage) headers.push("Tanımlı Aylık Paket (dk)");
      if (visibleColumns.cycleUsedMin) headers.push("Bu Dönem Harcanan (dk)");
      if (visibleColumns.cycleRemainingMin) headers.push("Kalan / Aşım Dakikası");
      if (visibleColumns.packageProgress) headers.push("Paket Doluluk (%)");
      if (visibleColumns.resetInfo) headers.push("Yenilenme Günü");
      csvContent += headers.join(";") + "\n";

      (trunkMinutesReportData?.rows || []).forEach((r) => {
        const row = [];
        if (visibleColumns.trunkName) {
          row.push(r.trunkName);
          row.push(r.didNumber || "-");
        }
        if (visibleColumns.periodOutboundMin) {
          row.push(r.periodOutboundCalls);
          row.push(`${r.periodOutboundBilledMin.toFixed(1)} dk`);
          row.push(r.periodOutboundNetText);
        }
        if (visibleColumns.periodInboundMin) {
          row.push(r.periodInboundCalls);
          row.push(r.periodInboundNetText);
        }
        if (visibleColumns.monthlyPackage) {
          row.push(r.monthlyPackageMinutes > 0 ? `${r.monthlyPackageMinutes} dk` : "Tanımsız / Sınırsız");
        }
        if (visibleColumns.cycleUsedMin) {
          row.push(`${r.cycleUsedMinutes.toFixed(1)} dk`);
        }
        if (visibleColumns.cycleRemainingMin) {
          row.push(
            r.monthlyPackageMinutes > 0
              ? r.cycleOverageMinutes > 0
                ? `+${r.cycleOverageMinutes.toFixed(1)} dk Aşım`
                : `${r.cycleRemainingMinutes.toFixed(1)} dk Kalan`
              : "-"
          );
        }
        if (visibleColumns.packageProgress) {
          row.push(r.monthlyPackageMinutes > 0 ? `%${r.cycleUsagePct.toFixed(1)}` : "-");
        }
        if (visibleColumns.resetInfo) {
          row.push(`Ayın ${r.packageResetDay}. Günü (${r.daysUntilReset} gün kaldı)`);
        }
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `operator_dakika_paket_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (viewMode === "invalid-calls") {
      const headers = [];
      if (visibleColumns.startTime) headers.push("Tarih / Saat");
      if (visibleColumns.direction) headers.push("Çağrı Yönü");
      if (visibleColumns.caller) headers.push("Arayan (Dahili / Numara)");
      if (visibleColumns.callee) headers.push("Aranan Numara / DID");
      if (visibleColumns.errorCategory) headers.push("Hata Kategorisi");
      if (visibleColumns.errorReason) headers.push("Hata Detayı / Sebep");
      if (visibleColumns.trunkName) headers.push("İlgili Hat (Trunk)");
      if (visibleColumns.actionStatus) headers.push("Sistem Aksiyonu");
      csvContent += headers.join(";") + "\n";

      (invalidCallsReportData?.rows || []).forEach((r) => {
        const row = [];
        if (visibleColumns.startTime) row.push(r.startTimeFormatted);
        if (visibleColumns.direction) row.push(r.directionLabel);
        if (visibleColumns.caller) row.push(r.callerDisplay);
        if (visibleColumns.callee) row.push(r.calleeDisplay);
        if (visibleColumns.errorCategory) row.push(r.categoryLabel);
        if (visibleColumns.errorReason) row.push(r.errorReason);
        if (visibleColumns.trunkName) row.push(r.trunkName || "-");
        if (visibleColumns.actionStatus) row.push(r.actionLabel);
        csvContent += row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";") + "\n";
      });

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `hatali_eslesmeyen_cagri_raporu_${filterEndDate || filterStartDate || new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    // Header row
    const headers = [
      "Tarih/Saat",
      "Çağrı ID",
      "Numara",
      "Yön",
      "Çağrı Durumu",
      "Görüşen Kişi",
      "Görüşme Süresi",
      "Kuyruk Bekleme",
      "IVR Süresi",
      "Toplam Süre"
    ];
    csvContent += headers.join(";") + "\n";
    
    // Data rows
    filteredCalls.forEach((call) => {
      const direction = getCallDirection(call);
      const statusLabel = getCallStatus(call);
      const conversant = getConversant(call);
      const durations = getCallDurations(call);
      
      const row = [
        formatDate(call.start_time),
        call.id,
        getCustomerNumber(call),
        direction,
        statusLabel,
        conversant,
        durations.talk,
        durations.queue,
        durations.ivr,
        durations.total
      ];
      
      const escapedRow = row.map(val => {
        const str = String(val || "").replace(/"/g, '""');
        return `"${str}"`;
      });
      
      csvContent += escapedRow.join(";") + "\n";
    });
    
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `cdr_raporu_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const [supManagedUsers, setSupManagedUsers] = useState([]);
  const [supManagedQueues, setSupManagedQueues] = useState([]);

  const fetchUsersAndAiAgents = async () => {
    try {
      const protocol = window.location.protocol;
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const storedUid = typeof window !== "undefined" ? String(localStorage.getItem("current_user_id") || "admin") : "admin";
      const [uRes, aiRes, tRes, tsRes, qRes, irRes, wfRes, orRes] = await Promise.all([
        fetch(`${protocol}//${backendHost}/api/settings/users`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/ai-agents`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/trunks`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/trunks/status`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/queues`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/inbound_rules`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/call-flow/workflows`, { headers: { "X-Tenant-ID": activeTenantId } }),
        fetch(`${protocol}//${backendHost}/api/settings/outbound_rules`, { headers: { "X-Tenant-ID": activeTenantId } })
      ]);

      let allUsers = [];
      let mUsers = [];
      let mQueues = [];

      if (uRes.ok) {
        const uData = await uRes.json();
        allUsers = Array.isArray(uData) ? uData : (uData?.users || []);
        if (storedUid.toLowerCase() !== "admin") {
          const curUser = allUsers.find(
            (u) => String(u.id) === storedUid || String(u.extension) === storedUid
          );
          if (curUser && String(curUser.role || "").toLowerCase() !== "admin") {
            mUsers = Array.isArray(curUser.managed_users) ? curUser.managed_users.map(String) : [];
            mQueues = Array.isArray(curUser.managed_queues) ? curUser.managed_queues.map(String) : [];
          }
        }
        setSupManagedUsers(mUsers);
        setSupManagedQueues(mQueues);

        if (mUsers.length > 0) {
          setUsers(
            allUsers.filter(
              (u) => mUsers.includes(String(u.id)) || mUsers.includes(String(u.extension))
            )
          );
        } else {
          setUsers(allUsers);
        }
      }
      if (aiRes.ok) {
        const aiData = await aiRes.json();
        setAiAgents(Array.isArray(aiData) ? aiData : (aiData?.ai_agents || []));
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        setTrunks(Array.isArray(tData) ? tData : (tData?.trunks || []));
      }
      if (tsRes.ok) {
        const tsData = await tsRes.json();
        if (tsData && typeof tsData === "object") setTrunkStatuses(tsData);
      }
      if (qRes.ok) {
        const qData = await qRes.json();
        const allQueues = Array.isArray(qData) ? qData : (qData?.queues || []);
        if (mQueues.length > 0) {
          setQueues(
            allQueues.filter(
              (q) =>
                mQueues.includes(String(q.id)) ||
                mQueues.includes(String(q.name)) ||
                mQueues.includes(String(q.queue_name)) ||
                mQueues.includes(String(q.extension))
            )
          );
        } else {
          setQueues(allQueues);
        }
      }
      if (irRes.ok) {
        const irData = await irRes.json();
        setInboundRules(Array.isArray(irData) ? irData : (irData?.inbound_rules || []));
      }
      if (wfRes.ok) {
        const wfData = await wfRes.json();
        setWorkflows(Array.isArray(wfData) ? wfData : (wfData?.workflows || []));
      }
      if (orRes && orRes.ok) {
        const orData = await orRes.json();
        setOutboundRules(Array.isArray(orData) ? orData : (orData?.outbound_rules || []));
      }
    } catch (err) {}
  };

  const fetchTrunkPackageUsage = async () => {
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const res = await fetch(`${protocol}//${backendHost}/api/reports/trunk-package-usage?tenant_id=${encodeURIComponent(activeTenantId)}`, {
        headers: { "X-Tenant-ID": activeTenantId }
      });
      if (res.ok) {
        const data = await res.json();
        setTrunkPackageUsage(data);
      }
    } catch (err) {}
  };

  // Fetch calls on mount and poll in the background silently every 3 seconds to get automatic call updates
  useEffect(() => {
    fetchCalls(true);
    fetchRoiSettings();
    fetchUsersAndAiAgents();
    fetchTrunkPackageUsage();
  }, []);

  const fetchRoiSettings = async () => {
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${backendHost}/api/settings/roi_settings`);
      const data = await res.json();
      setRoiHumanCost(data.human_cost || 30000);
      setRoiHumanCount(data.human_count || 5);
    } catch (err) {
      console.error("Failed to fetch ROI settings:", err);
    }
  };

  useEffect(() => {
    const handleTenantChange = () => {
      fetchCalls(true);
      fetchUsersAndAiAgents();
      fetchTrunkPackageUsage();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("tenantChanged", handleTenantChange);
    }

    const interval = setInterval(() => {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const params = new URLSearchParams();
      params.append("tenant_id", activeTenantId);
      if (filterStartDate) params.append("start_date", filterStartDate);
      if (filterEndDate) params.append("end_date", filterEndDate);
      if (filterStartTime && filterStartTime !== "00:00") params.append("start_time", filterStartTime);
      if (filterEndTime && filterEndTime !== "23:59") params.append("end_time", filterEndTime);
      if (viewMode !== "perf" && viewMode !== "queue" && viewMode !== "sentiment-heat" && viewMode !== "wordcloud" && viewMode !== "roi" && viewMode !== "timeline" && viewMode !== "traffic" && viewMode !== "trunk" && viewMode !== "ivr-drop" && viewMode !== "efficiency" && viewMode !== "ceo-summary" && viewMode !== "did" && viewMode !== "trunk-minutes" && viewMode !== "invalid-calls") {
        if (filterCallerNumber) params.append("caller_number", filterCallerNumber);
        if (viewMode !== "fcr" && viewMode !== "missed" && viewMode !== "friction" && viewMode !== "compliance" && viewMode !== "silence" && filterCallId) params.append("call_id", filterCallId);
      }

      fetch(`${protocol}//${backendHost}/api/calls?${params.toString()}`, {
        headers: { "X-Tenant-ID": activeTenantId }
      })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setCalls((prev) => {
              if (
                prev.length === data.length &&
                JSON.stringify(prev.slice(0, 5)) === JSON.stringify(data.slice(0, 5))
              ) {
                return prev;
              }
              return data;
            });
          }
        })
        .catch((err) => console.error("Silently polling calls failed:", err));

      if (viewMode === "trunk-minutes") {
        fetchTrunkPackageUsage();
      }
    }, 3000);
    return () => {
      clearInterval(interval);
      if (typeof window !== "undefined") {
        window.removeEventListener("tenantChanged", handleTenantChange);
      }
    };
  }, [backendHost, viewMode, filterStartDate, filterEndDate, filterStartTime, filterEndTime, filterCallerNumber, filterCallId]);

  useEffect(() => {
    const todayStr = getTodayDateString();
    if (filterEndDate && filterEndDate < todayStr) {
      if (filterStartDate === filterEndDate) {
        setFilterStartDate(todayStr);
      }
      setFilterEndDate(todayStr);
    }
    if (filterCallerNumber || filterCallId) {
      fetchCalls(false);
    }
    if (viewMode === "trunk-minutes") {
      fetchTrunkPackageUsage();
      fetchUsersAndAiAgents();
    } else if (viewMode === "did" || viewMode === "invalid-calls") {
      fetchUsersAndAiAgents();
    }
  }, [viewMode]);

  // Sync selectedCall notes and topic in ReportsPanel
  useEffect(() => {
    if (selectedCall) {
      setReportTopic(selectedCall.agent_topic || "");
      setReportNotes(selectedCall.agent_notes || "");
    } else {
      setReportTopic("");
      setReportNotes("");
    }
  }, [selectedCall]);

  const handleSaveReportNotes = async () => {
    if (!selectedCall) return;
    setSavingReportNotes(true);
    setNotesSaved(false);
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const res = await fetch(`${protocol}//${backendHost}/api/calls/${selectedCall.id}/notes`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "X-Tenant-ID": activeTenantId
        },
        body: JSON.stringify({ topic: reportTopic, notes: reportNotes })
      });
      if (res.ok) {
        setNotesSaved(true);
        // Update local calls state
        setCalls((prev) => 
          prev.map((c) => 
            c.id === selectedCall.id 
              ? { ...c, agent_topic: reportTopic, agent_notes: reportNotes } 
              : c
          )
        );
        setSelectedCall((prev) => 
          prev ? { ...prev, agent_topic: reportTopic, agent_notes: reportNotes } : null
        );
        setTimeout(() => setNotesSaved(false), 3000);
      }
    } catch (err) {
      console.error("Not kaydedilemedi:", err);
    } finally {
      setSavingReportNotes(false);
    }
  };

  const fetchCalls = (showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    const activeTenantId = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
    
    // Construct query parameters for database side querying
    const params = new URLSearchParams();
    params.append("tenant_id", activeTenantId);
    if (filterStartDate) params.append("start_date", filterStartDate);
    if (filterEndDate) params.append("end_date", filterEndDate);
    if (filterStartTime && filterStartTime !== "00:00") params.append("start_time", filterStartTime);
    if (filterEndTime && filterEndTime !== "23:59") params.append("end_time", filterEndTime);
    if (viewMode !== "perf" && viewMode !== "queue" && viewMode !== "sentiment-heat" && viewMode !== "wordcloud" && viewMode !== "roi" && viewMode !== "timeline" && viewMode !== "traffic" && viewMode !== "trunk" && viewMode !== "ivr-drop" && viewMode !== "efficiency" && viewMode !== "ceo-summary" && viewMode !== "did" && viewMode !== "trunk-minutes" && viewMode !== "invalid-calls") {
      if (filterCallerNumber) params.append("caller_number", filterCallerNumber);
      if (viewMode !== "fcr" && viewMode !== "missed" && viewMode !== "friction" && viewMode !== "compliance" && viewMode !== "silence" && filterCallId) params.append("call_id", filterCallId);
    }

    fetch(`${protocol}//${backendHost}/api/calls?${params.toString()}`, {
      headers: { "X-Tenant-ID": activeTenantId }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCalls(data);
          if (data.length > 0 && !selectedCall) {
            handleSelectCall(data[0]);
          } else if (data.length === 0) {
            setSelectedCall(null);
          }
        }
        if (showSpinner) setIsLoading(false);
      })
      .catch((err) => {
        console.error("[Reports] Çağrı geçmişi yüklenemedi:", err);
        if (showSpinner) setIsLoading(false);
      });
  };

  const handleClearFilters = () => {
    const todayStr = getTodayDateString();
    setFilterStartDate(todayStr);
    setFilterEndDate(todayStr);
    setFilterStartTime("00:00");
    setFilterEndTime("23:59");
    setFilterStatus("All");
    setFilterDirection("All");
    setFilterConversant("All");
    setFilterCallerNumber("");
    setFilterCallId("");
    setFilterAgentsSelected([]);
    setFilterQueuesSelected([]);
    setFilterQueueSlaSeconds(20);
    setFilterSentimentsSelected([]);
    setFilterSentimentReportSelected([]);
    setFilterShoutOnly(false);
    setFilterWordcloudKeyword("");
    setFilterFcrStatusesSelected([]);
    setFilterFcrSentimentsSelected([]);
    setFilterMissedQueuesSelected([]);
    setFilterMissedCallbackSelected([]);
    setFilterTrafficStartHour("");
    setFilterTrafficEndHour("");
    setFilterTrunkStartHour("");
    setFilterTrunkEndHour("");
    setFilterTrunksSelected([]);
    setFilterIvrWorkflowsSelected([]);
    setFilterIvrMenusSelected([]);
    setFilterIvrDigitsSelected([]);
    setFilterIvrCaller("");
    setFilterFrictionSentimentsSelected([]);
    setFilterFrictionDriversSelected([]);
    setFilterComplianceLevelsSelected([]);
    setFilterSilenceIssuesSelected([]);
    setFilterSilenceMinPct("");
    setFilterSilenceMinInterrupts("");
    setFilterDidNumbersSelected([]);
    setFilterDidTrafficStatus("all");
    setFilterDidMinInbound("");
    setFilterDidMaxInbound("");
    setFilterDidMinOutbound("");
    setFilterDidMaxOutbound("");
    setFilterDidMinInDur("");
    setFilterDidMaxInDur("");
    setFilterDidMinOutDur("");
    setFilterDidMaxOutDur("");
    setFilterTrunkPackageStatus("all");
    setFilterInvalidUsersSelected([]);
    setFilterInvalidCategory("all");
    setFilterInvalidDirection("all");
    setFilterInvalidSearch("");
    setSelectedTimelineAgent("All");

    if (typeof window !== "undefined") {
      localStorage.setItem("reports_filter_start_date", todayStr);
      localStorage.setItem("reports_filter_end_date", todayStr);
      localStorage.setItem("reports_filter_start_time", "00:00");
      localStorage.setItem("reports_filter_end_time", "23:59");
    }

    if (viewMode === "timeline") {
      fetchAgentTimeline(todayStr, true);
    }
    if (viewMode === "trunk-minutes") {
      fetchTrunkPackageUsage();
    }

    setIsLoading(true);
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    fetch(`${protocol}//${backendHost}/api/calls?start_date=${todayStr}&end_date=${todayStr}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCalls(data);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Filters clear fetch error:", err);
        setIsLoading(false);
      });
  };

  const handleSelectCall = (call) => {
    setSelectedCall(call);
    setTranscripts([]);
    
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    fetch(`${protocol}//${backendHost}/api/calls/${call.id}/transcripts`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setTranscripts(data);
        }
      })
      .catch((err) => console.error("[Reports] Görüşme detayları yüklenemedi:", err));
  };

  const [summaryGenerating, setSummaryGenerating] = useState(false);

  const isInvalidSummaryText = (s) => {
    if (!s || typeof s !== "string") return true;
    const lower = s.trim().toLocaleLowerCase("tr-TR");
    if (!lower) return true;
    return (
      lower === "dahili görüşme" ||
      lower.includes("çıkartılamadı") ||
      lower.includes("oluşturulamadı") ||
      lower.includes("bulunmamaktadır") ||
      lower.includes("algılanmadı")
    );
  };

  const buildClientFallbackSummary = (turns) => {
    if (!Array.isArray(turns) || turns.length === 0) return "";
    const customerTexts = turns
      .filter((t) => t.speaker === "customer" && t.text && t.text.trim())
      .map((t) => t.text.trim());
    const agentTexts = turns
      .filter((t) => ["ai", "agent", "human"].includes(t.speaker) && t.text && t.text.trim())
      .map((t) => t.text.trim());
    const parts = [];
    if (customerTexts.length > 0) {
      const firstReq = customerTexts[0].length > 140 ? customerTexts[0].slice(0, 137) + "..." : customerTexts[0];
      parts.push(`Müşteri görüşmede "${firstReq}" konusunda talepte bulundu.`);
      if (customerTexts.length > 1 && customerTexts[customerTexts.length - 1] !== customerTexts[0]) {
        const lastReq = customerTexts[customerTexts.length - 1];
        const trimmedLast = lastReq.length > 120 ? lastReq.slice(0, 117) + "..." : lastReq;
        parts.push(`Devamında "${trimmedLast}" ifadesiyle görüşmeyi sürdürdü.`);
      }
    } else {
      parts.push("Görüşmede müşteri tarafından sesli bir ifade kaydedilmedi.");
    }
    if (agentTexts.length > 0) {
      const lastResp = agentTexts[agentTexts.length - 1];
      const trimmedResp = lastResp.length > 150 ? lastResp.slice(0, 147) + "..." : lastResp;
      parts.push(`Temsilci/Asistan tarafından "${trimmedResp}" şeklinde bilgilendirme yapılarak görüşme tamamlandı.`);
    }
    return parts.join(" ").trim();
  };

  const handleGenerateCallSummary = async (targetCall) => {
    if (!targetCall?.id) return;
    setSummaryGenerating(true);
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${backendHost}/api/calls/${targetCall.id}/summarize`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.summary && !isInvalidSummaryText(data.summary)) {
          setSelectedTranscriptCall((prev) =>
            prev && prev.id === targetCall.id
              ? {
                  ...prev,
                  summary: data.summary,
                  sentiment: data.sentiment || prev.sentiment,
                  acoustic_metrics: data.acoustic_metrics || prev.acoustic_metrics,
                }
              : prev
          );
          setCalls((prev) =>
            prev.map((c) =>
              c.id === targetCall.id
                ? {
                    ...c,
                    summary: data.summary,
                    sentiment: data.sentiment || c.sentiment,
                    acoustic_metrics: data.acoustic_metrics || c.acoustic_metrics,
                  }
                : c
            )
          );
        }
      }
    } catch (err) {
      console.error("Error generating call summary:", err);
    } finally {
      setSummaryGenerating(false);
    }
  };

  useEffect(() => {
    if (selectedTranscriptCall) {
      setPopupLoading(true);
      setPopupTranscripts([]);
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      fetch(`${protocol}//${backendHost}/api/calls/${selectedTranscriptCall.id}/transcripts`)
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            setPopupTranscripts(data);
          }
        })
        .catch(err => console.error("Error fetching popup transcripts:", err))
        .finally(() => setPopupLoading(false));

      if (isSummaryPopupOpen && isInvalidSummaryText(selectedTranscriptCall.summary)) {
        handleGenerateCallSummary(selectedTranscriptCall);
      }
    } else {
      setPopupTranscripts([]);
    }
  }, [selectedTranscriptCall?.id, isSummaryPopupOpen, backendHost]);

  useEffect(() => {
    if (selectedQACall) {
      try {
        const parsed = typeof selectedQACall.qa_report === 'string' 
          ? JSON.parse(selectedQACall.qa_report) 
          : selectedQACall.qa_report;
        
        if (parsed && parsed.breakdown) {
          setQaModalData(parsed);
        } else {
          // Generate fallback breakdown if it doesn't exist
          setQaModalData({
            total_score: selectedQACall.qa_score !== null && selectedQACall.qa_score !== undefined ? selectedQACall.qa_score : 90,
            breakdown: [
              { rule_id: 1, question: "Temsilci görüşme başında KVKK aydınlatma metnini okudu mu veya onay aldı mı?", satisfied: true, penalty: 15, reason: "" },
              { rule_id: 2, question: "Temsilci müşterinin sözünü kesti mi veya konuşmasını böldü mü?", satisfied: true, penalty: 10, reason: "" },
              { rule_id: 3, question: "Temsilci profesyonel, nazik ve yardımsever bir üslup kullandı mı?", satisfied: true, penalty: 15, reason: "" },
              { rule_id: 4, question: "Temsilci müşterinin sorununu doğru anlayıp çözüm odaklı yönlendirmeler yaptı mı?", satisfied: true, penalty: 20, reason: "" },
              { rule_id: 5, question: "Temsilci görüşme sonunda başka bir talebi olup olmadığını sordu mu?", satisfied: true, penalty: 10, reason: "" }
            ],
            coaching_report: "Temsilci genel olarak profesyonel bir üslup sergilemiştir."
          });
        }
      } catch (e) {
        console.error("QA parse error: ", e);
        // Fallback on catch
        setQaModalData({
          total_score: selectedQACall.qa_score !== null && selectedQACall.qa_score !== undefined ? selectedQACall.qa_score : 90,
          breakdown: [
            { rule_id: 1, question: "Temsilci görüşme başında KVKK aydınlatma metnini okudu mu veya onay aldı mı?", satisfied: true, penalty: 15, reason: "" },
            { rule_id: 2, question: "Temsilci müşterinin sözünü kesti mi veya konuşmasını böldü mü?", satisfied: true, penalty: 10, reason: "" },
            { rule_id: 3, question: "Temsilci profesyonel, nazik ve yardımsever bir üslup kullandı mı?", satisfied: true, penalty: 15, reason: "" },
            { rule_id: 4, question: "Temsilci müşterinin sorununu doğru anlayıp çözüm odaklı yönlendirmeler yaptı mı?", satisfied: true, penalty: 20, reason: "" },
            { rule_id: 5, question: "Temsilci görüşme sonunda başka bir talebi olup olmadığını sordu mu?", satisfied: true, penalty: 10, reason: "" }
          ],
          coaching_report: "Temsilci genel olarak profesyonel bir üslup sergilemiştir."
        });
      }
    } else {
      setQaModalData(null);
    }
  }, [selectedQACall]);

  useEffect(() => {
    if (selectedNotesCall) {
      setNotesModalTopic(selectedNotesCall.agent_topic || "");
      setNotesModalText(selectedNotesCall.agent_notes || "");
    } else {
      setNotesModalTopic("");
      setNotesModalText("");
    }
  }, [selectedNotesCall]);

  const formatDuration = (start, end) => {
    if (!end) return "Aktif";
    const durationMs = new Date(end) - new Date(start);
    const totalSecs = Math.max(0, Math.floor(durationMs / 1000));
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatDateOnly = (dateStr) => {
    if (!dateStr) return "-";
    const raw = String(dateStr).trim();
    if (!raw || raw === "-" || raw === "Bilinmiyor") return raw;
    if (raw.includes(" / ")) {
      return raw.split(" / ").map((part) => formatDateOnly(part)).join(" / ");
    }
    const isoDateMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDateMatch) {
      return `${isoDateMatch[3]}.${isoDateMatch[2]}.${isoDateMatch[1]}`;
    }
    let cleanDateStr = raw;
    if (!raw.endsWith("Z") && !raw.includes("+") && !raw.includes("GMT") && raw.includes("T")) {
      cleanDateStr = raw + "Z";
    }
    const d = new Date(cleanDateStr);
    if (isNaN(d.getTime())) return raw;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const raw = String(dateStr).trim();
    const isoDateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDateOnly) {
      return `${isoDateOnly[3]}.${isoDateOnly[2]}.${isoDateOnly[1]}`;
    }
    let cleanDateStr = raw;
    // naive ISO string datetimes returned from FastAPI in UTC need "Z" suffix
    if (!raw.endsWith("Z") && !raw.includes("+") && !raw.includes("GMT") && raw.includes("T")) {
      cleanDateStr = raw + "Z";
    }
    const date = new Date(cleanDateStr);
    if (isNaN(date.getTime())) return raw;
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    const hh = String(date.getHours()).padStart(2, "0");
    const min = String(date.getMinutes()).padStart(2, "0");
    const sec = String(date.getSeconds()).padStart(2, "0");
    return `${dd}.${mm}.${yyyy} ${hh}:${min}:${sec}`;
  };

  const resolveTargetName = (targetRaw) => {
    const raw = String(targetRaw || "").trim();
    if (!raw || raw === "-") return "-";
    if (raw === "transfer_to_human") return "Canlı Temsilci";
    if (raw.toUpperCase() === "VOICEMAIL" || raw.toLowerCase() === "sesli posta" || raw.toLowerCase() === "sesli mesaj") {
      return "Sesli Posta";
    }

    if (Array.isArray(users) && users.length > 0) {
      const u = users.find(
        (item) =>
          String(item.extension || "").trim() === raw ||
          String(item.id || "").trim() === raw ||
          String(item.username || "").trim() === raw ||
          String(item.full_name || item.name || "").trim() === raw
      );
      if (u) {
        const name = u.full_name || u.name || u.username || `Dahili ${u.extension}`;
        return u.extension ? `${name} (Dahili ${u.extension})` : name;
      }
    }

    if (Array.isArray(queues) && queues.length > 0) {
      const q = queues.find(
        (item) =>
          String(item.extension || "").trim() === raw ||
          String(item.id || "").trim() === raw ||
          String(item.name || "").trim() === raw
      );
      if (q) {
        return q.extension ? `${q.name} (${q.extension})` : q.name;
      }
    }

    if (Array.isArray(aiAgents) && aiAgents.length > 0) {
      const a = aiAgents.find(
        (item) =>
          String(item.id || "").trim() === raw ||
          String(item.extension || "").trim() === raw ||
          String(item.name || "").trim() === raw
      );
      if (a) {
        return `${a.name} (AI Asistan)`;
      }
    }

    if (/^\d{3,5}$/.test(raw)) {
      return `Dahili ${raw}`;
    }
    return raw;
  };

  const getCallIvrMenuEvents = (call) => {
    if (!call) return [];
    let rawList = call.ivr_events;
    if (typeof rawList === "string" && rawList.trim()) {
      try {
        const parsed = JSON.parse(rawList);
        rawList = Array.isArray(parsed) ? parsed : [];
      } catch (_e) {
        rawList = [];
      }
    }
    if (!Array.isArray(rawList)) {
      rawList = [];
    }

    const normalized = rawList
      .filter((ev) => ev && typeof ev === "object")
      .map((ev) => {
        const outcome = String(ev.outcome || "pressed").toLowerCase().trim();
        const digit = String(ev.digit ?? "").trim();
        const wfId = String(ev.workflow_id || call.workflow_id || "").trim();
        let wfName = String(ev.workflow_name || call.workflow_name || "").trim();
        const menuId = String(ev.menu_id || "").trim();
        let menuName = String(ev.menu_name || "").trim();

        if ((!wfName || !menuName) && Array.isArray(workflows)) {
          const matchedWf = workflows.find(
            (w) => (wfId && String(w.id) === wfId) || (wfName && String(w.name) === wfName)
          );
          if (matchedWf) {
            if (!wfName) wfName = String(matchedWf.name || "Arama Akışı");
            if (!menuName && menuId && Array.isArray(matchedWf.nodes)) {
              const mn = matchedWf.nodes.find((n) => String(n.id) === menuId);
              if (mn?.title) menuName = String(mn.title);
            }
          }
        }
        if (!wfName) wfName = "Arama Akışı";
        if (!menuName) menuName = "IVR Menü";

        let filterKey = digit || "abandoned";
        let digitDisplay = "";
        if (outcome === "abandoned" || (!digit && outcome !== "pressed")) {
          filterKey = "abandoned";
          digitDisplay = "Menüde Terk (Tuşlama Yok)";
        } else if (outcome === "timeout" || digit === "timeout") {
          filterKey = "timeout";
          digitDisplay = "Zaman Aşımı (Tuşlama Yok)";
        } else if (outcome === "invalid" || digit === "error") {
          filterKey = "invalid";
          digitDisplay = digit && digit !== "error" ? `Hatalı Tuşlama [${digit}]` : "Hatalı Tuşlama";
        } else {
          filterKey = digit;
          digitDisplay = `Tuş [${digit}]`;
        }

        const rawTarget = String(ev.target_label || ev.target_value || "").trim();
        const targetLabel = rawTarget ? resolveTargetName(rawTarget) : "Belirtilmedi";

        return {
          workflow_id: wfId,
          workflow_name: wfName,
          menu_id: menuId,
          menu_name: menuName,
          digit,
          outcome,
          filterKey,
          digitDisplay,
          target_type: String(ev.target_type || ""),
          target_value: String(ev.target_value || ""),
          target_label: targetLabel,
          duration_sec: Math.max(0, Number(ev.duration_sec || 0)),
          timestamp: ev.timestamp || call.start_time || "",
        };
      });

    if (normalized.length === 0) {
      const hs = String(call.hangup_source || "").trim();
      if (hs.startsWith("ivr:")) {
        const parts = hs.split(":");
        const mId = parts[1] || "";
        let foundWfName = "Arama Akışı";
        let foundWfId = "";
        let foundMenuName = "IVR Menü";
        if (Array.isArray(workflows)) {
          for (const w of workflows) {
            const mn = (w.nodes || []).find((n) => String(n.id) === mId);
            if (mn) {
              foundWfId = String(w.id || "");
              foundWfName = String(w.name || "Arama Akışı");
              foundMenuName = String(mn.title || "IVR Menü");
              break;
            }
          }
        }
        normalized.push({
          workflow_id: foundWfId,
          workflow_name: foundWfName,
          menu_id: mId,
          menu_name: foundMenuName,
          digit: "",
          outcome: "abandoned",
          filterKey: "abandoned",
          digitDisplay: "Menüde Terk (Tuşlama Yok)",
          target_type: "abandoned",
          target_value: "",
          target_label: "Menüde Terk (Kapattı)",
          duration_sec: Math.max(0, Number(call.duration_ivr || 0)),
          timestamp: call.start_time || "",
        });
      }
    }

    return normalized;
  };

  const computeIvrReportData = (callsToAnalyze = filteredCalls) => {
    const hasWorkflowFilter = filterIvrWorkflowsSelected.length > 0;
    const hasMenuFilter = filterIvrMenusSelected.length > 0;
    const hasDigitFilter = filterIvrDigitsSelected.length > 0;
    const callerQuery = String(filterIvrCaller || "").trim().toLowerCase();

    const addedWfKeys = new Set();
    const slotMap = new Map();
    const menuMetaMap = new Map();
    const DIGIT_ORDER = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "*", "#", "timeout", "error", "abandoned"];

    const formatPortDisplay = (portKey) => {
      if (portKey === "timeout") return "Zaman Aşımı";
      if (portKey === "error" || portKey === "invalid") return "Hatalı Tuşlama";
      if (portKey === "abandoned") return "Menüde Terk";
      if (portKey === "__menu__") return "Tanımlı Tuş Yok";
      return `Tuş [${portKey}]`;
    };

    const resolveNodeNextDesc = (targetNode) => {
      if (!targetNode) return "Hedef Bağlı Değil";
      const nType = String(targetNode.type || "").toLowerCase();
      if (nType === "menu") return `Alt Menü: ${targetNode.title || "IVR Menü"}`;
      if (nType === "hangup") return "Çağrıyı Sonlandır";
      const val = targetNode.value || targetNode.target || targetNode.title || targetNode.type;
      return resolveTargetName(val);
    };

    const pushWorkflowMenus = (wf) => {
      if (!wf || !Array.isArray(wf.nodes)) return;
      const wfName = String(wf.name || "Arama Akışı").trim();
      const wfKey = String(wf.id ?? wfName).trim();
      if (hasWorkflowFilter && !filterIvrWorkflowsSelected.includes(wfKey)) {
        return;
      }
      const menuNodes = wf.nodes.filter((n) => String(n.type || "").toLowerCase() === "menu");
      const conns = Array.isArray(wf.connections) ? wf.connections : [];

      menuNodes.forEach((mNode, mIdx) => {
        const mId = String(mNode.id || `menu-${mIdx + 1}`).trim();
        const mTitle = String(mNode.title || `IVR Menü ${mIdx + 1}`).trim();
        const compositeMenuId = `${wfKey}::${mId}`;
        if (hasMenuFilter && !filterIvrMenusSelected.includes(compositeMenuId)) {
          return;
        }

        menuMetaMap.set(compositeMenuId, {
          workflowKey: wfKey,
          workflowName: wfName,
          menuId: mId,
          menuTitle: mTitle,
        });

        const outConns = conns.filter((c) => c.fromNode === mNode.id);
        const portSet = new Set();
        (Array.isArray(mNode.options) ? mNode.options : []).forEach((opt) => {
          if (opt !== undefined && opt !== null && String(opt).trim() !== "") {
            portSet.add(String(opt).trim());
          }
        });
        outConns.forEach((c) => {
          if (c.fromPort) portSet.add(String(c.fromPort).trim());
        });

        const sortedPorts = Array.from(portSet).sort((a, b) => {
          const ia = DIGIT_ORDER.indexOf(a);
          const ib = DIGIT_ORDER.indexOf(b);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });

        if (sortedPorts.length > 0) {
          sortedPorts.forEach((portKey) => {
            const filterNormKey = portKey === "error" ? "invalid" : portKey;
            if (hasDigitFilter && !filterIvrDigitsSelected.includes(filterNormKey)) {
              return;
            }
            const conn = outConns.find((c) => String(c.fromPort) === portKey);
            const targetNode = conn ? wf.nodes.find((n) => n.id === conn.toNode) : null;
            const slotId = `${compositeMenuId}::${filterNormKey}`;
            if (!slotMap.has(slotId)) {
              slotMap.set(slotId, {
                id: slotId,
                workflowKey: wfKey,
                workflowName: wfName,
                menuId: mId,
                menuTitle: mTitle,
                digit: filterNormKey,
                digitLabel: formatPortDisplay(portKey),
                name: `${wfName} › ${mTitle} — ${formatPortDisplay(portKey)}`,
                hits: 0,
                drops: 0,
                transfers: 0,
                next: resolveNodeNextDesc(targetNode),
              });
            }
          });
        } else if (!hasDigitFilter) {
          const slotId = `${compositeMenuId}::__menu__`;
          slotMap.set(slotId, {
            id: slotId,
            workflowKey: wfKey,
            workflowName: wfName,
            menuId: mId,
            menuTitle: mTitle,
            digit: "-",
            digitLabel: "Tanımlı Tuş Yok",
            name: `${wfName} › ${mTitle}`,
            hits: 0,
            drops: 0,
            transfers: 0,
            next: "Tuş Seçeneği Aktif Değil",
          });
        }
      });
    };

    // Strictly Arama Akış Yönetimi (CallFlow workflows containing 'menu' nodes) — NO Queue periodic IVR
    if (Array.isArray(inboundRules) && inboundRules.length > 0) {
      inboundRules.forEach((rule) => {
        const destType = String(rule.destination_type || "").toLowerCase();
        if (destType === "call_flow" || destType === "ivr") {
          const wf = (workflows || []).find(
            (w) =>
              String(w.id) === String(rule.destination_id) &&
              (w.status !== "draft" || hasWorkflowFilter)
          );
          if (wf) {
            const wfKey = String(wf.id ?? wf.name ?? "").trim();
            addedWfKeys.add(wfKey);
            pushWorkflowMenus(wf);
          }
        }
      });
    }

    if (Array.isArray(workflows) && workflows.length > 0) {
      workflows.forEach((wf, idx) => {
        const wfKey = String(wf.id ?? wf.name ?? `Arama Akışı ${idx + 1}`).trim();
        if (addedWfKeys.has(wfKey)) return;
        if (!hasWorkflowFilter && wf.status === "draft") return;
        pushWorkflowMenus(wf);
      });
    }

    // Aggregate real call-level menu & digit events
    const inboundList = (callsToAnalyze || []).filter((c) => {
      if (getCallDirection(c) !== "Gelen") return false;
      if (callerQuery) {
        const cust = String(getCustomerNumber(c) || c.caller_number || "").toLowerCase();
        const did = String(c.callee_number || "").toLowerCase();
        if (!cust.includes(callerQuery) && !did.includes(callerQuery)) return false;
      }
      return true;
    });

    const callLogs = [];
    const digitPressCounts = {};

    inboundList.forEach((call) => {
      const evList = getCallIvrMenuEvents(call);
      if (evList.length === 0) return;

      evList.forEach((ev, evIdx) => {
        const wfKey = String(ev.workflow_id || ev.workflow_name || "").trim();
        const mId = String(ev.menu_id || ev.menu_name || "").trim();
        const compositeMenuId = `${wfKey}::${mId}`;

        if (hasWorkflowFilter && !filterIvrWorkflowsSelected.includes(wfKey) && !filterIvrWorkflowsSelected.includes(ev.workflow_name)) {
          return;
        }
        if (hasMenuFilter && !filterIvrMenusSelected.includes(compositeMenuId)) {
          return;
        }
        if (hasDigitFilter) {
          const matchesFilter =
            filterIvrDigitsSelected.includes(ev.filterKey) ||
            (ev.digit && filterIvrDigitsSelected.includes(ev.digit));
          if (!matchesFilter) return;
        }

        const slotKey = `${compositeMenuId}::${ev.filterKey}`;
        let slot = slotMap.get(slotKey);
        if (!slot) {
          slot = {
            id: slotKey,
            workflowKey: wfKey,
            workflowName: ev.workflow_name,
            menuId: mId,
            menuTitle: ev.menu_name,
            digit: ev.filterKey,
            digitLabel: ev.digitDisplay,
            name: `${ev.workflow_name} › ${ev.menu_name} — ${ev.digitDisplay}`,
            hits: 0,
            drops: 0,
            transfers: 0,
            next: ev.target_label || "-",
          };
          slotMap.set(slotKey, slot);
        }

        slot.hits += 1;
        if (ev.outcome === "abandoned" || ev.outcome === "timeout") {
          slot.drops += 1;
        } else if (ev.outcome === "pressed") {
          slot.transfers += 1;
          if (ev.digit) {
            digitPressCounts[ev.digit] = (digitPressCounts[ev.digit] || 0) + 1;
          }
        }

        callLogs.push({
          id: `${call.id}-${evIdx}`,
          call,
          callId: call.id,
          timestamp: ev.timestamp || call.start_time,
          callerNumber: getCustomerNumber(call) || call.caller_number || "-",
          didNumber: call.callee_number || "-",
          workflowId: ev.workflow_id,
          workflowName: ev.workflow_name,
          menuId: ev.menu_id,
          menuName: ev.menu_name,
          digit: ev.digit,
          outcome: ev.outcome,
          filterKey: ev.filterKey,
          digitDisplay: ev.digitDisplay,
          targetLabel: ev.target_label || "-",
          durationSec: ev.duration_sec || 0,
        });
      });
    });

    callLogs.sort((a, b) => {
      const ta = parseCallDateObj(a.timestamp)?.getTime() || 0;
      const tb = parseCallDateObj(b.timestamp)?.getTime() || 0;
      return tb - ta;
    });

    const totalMenuEntries = callLogs.length;
    const pressedLogs = callLogs.filter((l) => l.outcome === "pressed");
    const dropLogs = callLogs.filter((l) => l.outcome === "abandoned" || l.outcome === "timeout");
    const invalidLogs = callLogs.filter((l) => l.outcome === "invalid");

    const pressedCount = pressedLogs.length;
    const dropCalls = dropLogs.length;
    const invalidCalls = invalidLogs.length;
    const transferToHuman = pressedCount;

    const pressedRate = totalMenuEntries > 0 ? ((pressedCount / totalMenuEntries) * 100).toFixed(1) : "0.0";
    const dropRate = totalMenuEntries > 0 ? ((dropCalls / totalMenuEntries) * 100).toFixed(1) : "0.0";
    const transferRate = totalMenuEntries > 0 ? ((transferToHuman / totalMenuEntries) * 100).toFixed(1) : "0.0";

    let topDigit = null;
    Object.entries(digitPressCounts).forEach(([dg, cnt]) => {
      if (!topDigit || cnt > topDigit.count) {
        topDigit = { digit: dg, count: cnt };
      }
    });

    const allSlots = Array.from(slotMap.values()).map((s) => ({
      ...s,
      usagePct: totalMenuEntries > 0 ? ((s.hits / totalMenuEntries) * 100).toFixed(1) : "0.0",
    }));

    allSlots.sort((a, b) => {
      if (b.hits !== a.hits) return b.hits - a.hits;
      if (a.workflowName !== b.workflowName) return a.workflowName.localeCompare(b.workflowName, "tr");
      if (a.menuTitle !== b.menuTitle) return a.menuTitle.localeCompare(b.menuTitle, "tr");
      return DIGIT_ORDER.indexOf(a.digit) - DIGIT_ORDER.indexOf(b.digit);
    });

    const hasConfiguredIvr = menuMetaMap.size > 0 || allSlots.length > 0;

    return {
      hasConfiguredIvr,
      configuredMenuCount: menuMetaMap.size,
      ivrCalls: totalMenuEntries,
      pressedCount,
      pressedRate,
      topDigit,
      invalidCalls,
      dropCalls,
      dropRate,
      transferToHuman,
      transferRate,
      ivrMenus: allSlots,
      callLogs,
    };
  };

  const computeTransferHoldReportData = (callsToAnalyze = filteredCalls) => {
    const list = Array.isArray(callsToAnalyze) ? callsToAnalyze : [];
    const totalFiltered = list.length;

    let callsWithHold = 0;
    let totalHoldTime = 0;
    let transferredCalls = 0;
    const deptCounts = {};

    const callsWithEvents = list.map((call) => {
      const holdTime = Math.max(0, Number(call.hold_duration || call.duration_hold || 0));
      const holdCount = Math.max(0, Number(call.hold_count || (holdTime > 0 ? 1 : 0)));
      const hasHold = holdTime > 0 || holdCount > 0;

      if (hasHold) {
        callsWithHold++;
        totalHoldTime += holdTime;
      }

      const hangupSrc = String(call.hangup_source || "").trim();
      let rawTarget = String(call.transfer_target || "").trim();
      if (!rawTarget && hangupSrc.startsWith("transfer:")) {
        rawTarget = hangupSrc.slice(9).trim();
      }
      const isVmTarget =
        rawTarget.toUpperCase() === "VOICEMAIL" ||
        rawTarget.toLowerCase().includes("sesli posta") ||
        rawTarget.toLowerCase().includes("sesli mesaj") ||
        String(call.status || "").toLowerCase() === "voicemail" ||
        hangupSrc.toLowerCase().startsWith("voicemail");

      const isTransferred = Boolean(
        !isVmTarget &&
          (call.is_transferred ||
            call.status === "transferred" ||
            hangupSrc.startsWith("transfer:"))
      );

      const transferTarget = isTransferred
        ? rawTarget
          ? resolveTargetName(rawTarget)
          : "Canlı Temsilci"
        : "-";

      if (isTransferred) {
        transferredCalls++;
        deptCounts[transferTarget] = (deptCounts[transferTarget] || 0) + 1;
      }

      return {
        ...call,
        hasHold,
        holdTime,
        holdCount,
        isTransferred,
        transferTarget
      };
    });

    const avgHoldTime = callsWithHold > 0 ? Math.round(totalHoldTime / callsWithHold) : 0;
    const holdRate = totalFiltered > 0 ? Math.round((callsWithHold / totalFiltered) * 100) : 0;
    const transferRate = totalFiltered > 0 ? Math.round((transferredCalls / totalFiltered) * 100) : 0;

    const transferDepartments = Object.entries(deptCounts)
      .map(([name, count]) => ({
        name,
        count,
        pctOfTransfers: transferredCalls > 0 ? Math.round((count / transferredCalls) * 100) : 0,
        pctOfTotal: totalFiltered > 0 ? Math.round((count / totalFiltered) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const topEvents = callsWithEvents
      .filter((c) => c.hasHold || c.isTransferred)
      .sort((a, b) => {
        if (b.holdTime !== a.holdTime) return b.holdTime - a.holdTime;
        return (b.isTransferred ? 1 : 0) - (a.isTransferred ? 1 : 0);
      });

    return {
      totalFiltered,
      callsWithHold,
      totalHoldTime,
      transferredCalls,
      avgHoldTime,
      holdRate,
      transferRate,
      transferDepartments,
      callsWithEvents,
      topEvents
    };
  };

  const parseUtcSafeDate = (dateVal) => {
    if (!dateVal) return new Date();
    const raw = String(dateVal).trim();
    let cleanStr = raw;
    if (!raw.endsWith("Z") && !raw.includes("+") && !raw.includes("GMT") && raw.includes("T")) {
      cleanStr = raw + "Z";
    }
    const parsed = new Date(cleanStr);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  };

  const getCallDurations = (call) => {
    if (!call) {
      return { talk: "0:00", queue: "0:00", ivr: "0:00", total: "0:00", talkSecs: 0, queueSecs: 0, ivrSecs: 0, totalSecs: 0 };
    }
    const startDt = parseUtcSafeDate(call.start_time);
    const endDt = call.end_time ? parseUtcSafeDate(call.end_time) : new Date();
    const totalSeconds = Math.max(
      0,
      call.duration_total != null && call.end_time
        ? Math.floor(Number(call.duration_total))
        : Math.floor((endDt.getTime() - startDt.getTime()) / 1000)
    );

    if (totalSeconds === 0 && call.talk_duration == null && call.duration_talk == null) {
      return { talk: "0:00", queue: "0:00", ivr: "0:00", total: "0:00", talkSecs: 0, queueSecs: 0, ivrSecs: 0, totalSecs: 0 };
    }

    const formatSecs = (secs) => {
      const safe = Math.max(0, Math.floor(secs));
      const mins = Math.floor(safe / 60);
      const remainingSecs = safe % 60;
      return `${mins}:${remainingSecs.toString().padStart(2, "0")}`;
    };

    const ivrSeconds = Math.max(0, Math.floor(Number(call.duration_ivr || 0)));
    const queueSeconds = Math.max(0, Math.floor(Number(call.duration_queue || 0)));

    const status = getCallStatus(call);
    if (status === "Başarısız") {
      return {
        talk: "0:00",
        queue: formatSecs(queueSeconds),
        ivr: formatSecs(ivrSeconds),
        total: formatSecs(totalSeconds),
        talkSecs: 0,
        queueSecs: queueSeconds,
        ivrSecs: ivrSeconds,
        totalSecs: totalSeconds
      };
    }

    let talkSeconds = 0;
    if (call.talk_duration != null) {
      talkSeconds = Math.max(0, Math.floor(Number(call.talk_duration)));
    } else if (call.duration_talk != null) {
      talkSeconds = Math.max(0, Math.floor(Number(call.duration_talk)));
    } else if (call.answered_at) {
      const ansDt = parseUtcSafeDate(call.answered_at);
      talkSeconds = Math.max(0, Math.floor((endDt.getTime() - ansDt.getTime()) / 1000));
    } else {
      talkSeconds = Math.max(0, totalSeconds - ivrSeconds - queueSeconds);
    }

    if (totalSeconds > 0 && talkSeconds > totalSeconds && call.talk_duration == null && call.duration_talk == null) {
      talkSeconds = totalSeconds;
    }

    const effectiveTotal = talkSeconds + queueSeconds + ivrSeconds;

    return {
      talk: formatSecs(talkSeconds),
      queue: formatSecs(queueSeconds),
      ivr: formatSecs(ivrSeconds),
      total: formatSecs(effectiveTotal),
      talkSecs: talkSeconds,
      queueSecs: queueSeconds,
      ivrSecs: ivrSeconds,
      totalSecs: effectiveTotal
    };
  };

  const normalizeAgentName = (name) => {
    return String(name || "").replace(/\s*\(AI Agent\)\s*$/i, "").trim();
  };

  const getAgentAvatarUrl = (agentName, ext = "", directAvatar = "", isAiHint = false) => {
    const cleanName = normalizeAgentName(agentName);
    const cleanLower = cleanName.toLowerCase();
    const extStr = String(ext || "").trim();

    if (Array.isArray(users) && users.length > 0) {
      const matchedUser = users.find((u) => {
        const uExt = String(u.extension || "").trim();
        const uFull = normalizeAgentName(u.full_name || u.name || "");
        const uUser = String(u.username || "").trim();
        const uId = String(u.id || "").trim();
        if (cleanLower && !cleanLower.startsWith("dahili ")) {
          return (
            uFull.toLowerCase() === cleanLower ||
            uUser.toLowerCase() === cleanLower ||
            uId.toLowerCase() === cleanLower
          );
        }
        return extStr && uExt && uExt === extStr;
      });
      if (matchedUser && matchedUser.avatar && String(matchedUser.avatar).trim()) {
        return String(matchedUser.avatar).trim();
      }
    }

    if (directAvatar && String(directAvatar).trim()) {
      return String(directAvatar).trim();
    }

    let matchedAi = null;
    if (Array.isArray(aiAgents) && aiAgents.length > 0) {
      matchedAi = aiAgents.find((a) => {
        const aName = normalizeAgentName(a.name || "");
        const aId = String(a.id || "").trim();
        const aExt = String(a.extension || "").trim();
        return (
          (cleanLower && aName.toLowerCase() === cleanLower) ||
          (cleanLower && aId.toLowerCase() === cleanLower) ||
          (extStr && aExt && aExt === extStr)
        );
      });
      if (matchedAi && matchedAi.avatar && String(matchedAi.avatar).trim()) {
        return String(matchedAi.avatar).trim();
      }
    }

    const isAi =
      isAiHint ||
      Boolean(matchedAi) ||
      extStr.toUpperCase() === "AI" ||
      /\(ai agent\)/i.test(String(agentName || "")) ||
      cleanLower.includes("ai ") ||
      cleanLower.includes("asistan") ||
      cleanLower.includes("sanal");

    if (isAi) {
      return `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanName || "AgentAlpha")}`;
    }

    return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName || "Anil")}`;
  };

  const isPlaceholderAgentName = (val) => {
    const s = String(val || "").trim().toLowerCase();
    return (
      !s ||
      s.startsWith("dahili ") ||
      s.startsWith("dahili:") ||
      s.startsWith("pickup:") ||
      s === "voicemail" ||
      s === "sesli posta" ||
      s === "sesli mesaj" ||
      s === "temsilci" ||
      s === "bilinmiyor"
    );
  };

  const findUserByExtOrSip = (rawToken) => {
    const cleanRaw = String(rawToken || "")
      .replace(/^Pickup:\s*/i, "")
      .replace(/^Dahili:?\s+/i, "")
      .trim();
    if (!cleanRaw || !Array.isArray(users) || users.length === 0) return null;
    const parenMatch = cleanRaw.match(/\(([^()]+)\)\s*$/);
    const cands = [cleanRaw];
    if (parenMatch && parenMatch[1]) {
      const inner = parenMatch[1].trim();
      if (inner && !cands.includes(inner)) cands.push(inner);
      const beforeParen = cleanRaw.replace(/\s*\([^()]+\)\s*$/, "").replace(/^Dahili:?\s+/i, "").trim();
      if (beforeParen && !cands.includes(beforeParen)) cands.push(beforeParen);
    }
    const candLows = cands.map((c) => c.toLowerCase());
    return (
      users.find((u) => {
        const keys = [
          u.extension,
          u.id,
          u.username,
          u.email,
          u.sip_username,
          u.webphone_sip_username,
          u.full_name,
          u.name,
          ...(Array.isArray(u.sip_devices) ? u.sip_devices.map((d) => d?.sip_username) : [])
        ]
          .map((k) => String(k || "").trim().toLowerCase())
          .filter(Boolean);
        return candLows.some((c) => keys.includes(c));
      }) || null
    );
  };

  const getPickupMetadata = (call) => {
    if (!call) return null;
    const hs = String(call.hangup_source || "").trim();
    const pkInfo = call.pickup_info || call.transfer_details?.pickup_info || null;
    const isPickedUp = Boolean(call.is_picked_up || hs.startsWith("pickup:") || pkInfo?.is_picked_up);
    if (!isPickedUp) return null;

    const rawPickerExt = String(
      pkInfo?.picker_ext || call.picked_up_by_ext || (hs.startsWith("pickup:") ? hs.split(":", 2)[1] : "") || ""
    ).trim();
    const pickerUser = findUserByExtOrSip(rawPickerExt) || findUserByExtOrSip(pkInfo?.picker_name || call.picked_up_by_name);
    const pickerExt = String(pickerUser?.extension || rawPickerExt).trim();
    const rawPickerName = String(
      pickerUser?.full_name || pickerUser?.name || pkInfo?.picker_name || call.picked_up_by_name || ""
    ).trim();
    const pickerName = isPlaceholderAgentName(rawPickerName) ? "" : rawPickerName;

    const rawOrigCallee = String(pkInfo?.original_callee_ext || call.original_callee || call.callee_number || "").trim();
    const origCalleeUser = findUserByExtOrSip(rawOrigCallee);
    const origCallee = String(origCalleeUser?.extension || rawOrigCallee).trim();
    const rawOrigName = String(
      origCalleeUser?.full_name || origCalleeUser?.name || pkInfo?.original_callee_name || call.original_callee_name || ""
    ).trim();
    const origCalleeName = isPlaceholderAgentName(rawOrigName) ? "" : rawOrigName;

    const deviceSource = String(pkInfo?.device_source || call.pickup_device_source || "Masa Telefonu / Web Phone").trim();
    const pickupMethod = String(pkInfo?.pickup_method || "Çağrı Çekme (Pickup)").trim();

    return {
      isPickedUp: true,
      pickerExt,
      pickerName,
      pickerDisplay: pickerName
        ? (pickerExt ? `${pickerName} (${pickerExt})` : pickerName)
        : (pickerExt ? `Dahili ${pickerExt}` : "Temsilci"),
      origCallee,
      origCalleeName,
      origCalleeDisplay: origCalleeName ? `${origCallee} (${origCalleeName})` : origCallee,
      deviceSource,
      pickupMethod
    };
  };

  const isVoicemailCall = (call) => {
    if (!call) return false;
    const st = String(call.status || "").trim().toLowerCase();
    const hs = String(call.hangup_source || "").trim().toLowerCase();
    const trTarget = String(call.transfer_target || "").trim().toLowerCase();
    return Boolean(
      call.went_to_voicemail ||
        st === "voicemail" ||
        hs.startsWith("voicemail") ||
        trTarget === "voicemail" ||
        trTarget.includes("sesli posta") ||
        trTarget.includes("sesli mesaj")
    );
  };

  const getTransferMetadata = (call) => {
    if (!call) return null;
    const hs = String(call.hangup_source || "").trim();
    const isVmTargetStr = (val) => {
      const s = String(val || "").trim().toLowerCase();
      return s === "voicemail" || s.includes("sesli posta") || s.includes("sesli mesaj");
    };
    const rawChain = Array.isArray(call.transfer_chain)
      ? call.transfer_chain
      : Array.isArray(call.transfer_details?.transfer_chain)
      ? call.transfer_details.transfer_chain
      : [];
    const chain = rawChain.filter(
      (h) =>
        h &&
        String(h.from_ext || "").trim() &&
        String(h.from_ext || "").trim() !== String(h.to_ext || "").trim() &&
        !isVmTargetStr(h.to_ext)
    );
    const hadBogusHop = rawChain.length > 0 && chain.length === 0;
    const rawTargetCheck = String(call.transfer_target || "").trim();
    if (chain.length === 0 && (isVoicemailCall(call) || isVmTargetStr(rawTargetCheck))) {
      return null;
    }
    const isTransferred = Boolean(
      chain.length > 0 ||
        (!hadBogusHop &&
          (call.is_transferred ||
            String(call.status || "").toLowerCase() === "transferred" ||
            (hs.startsWith("transfer:") && hs !== `transfer:${String(call.callee_number || "").trim()}`)))
    );
    if (!isTransferred) return null;

    const firstHop = chain.length > 0 ? chain[0] : null;
    const lastHop = chain.length > 0 ? chain[chain.length - 1] : null;

    let rawTarget = String(lastHop?.to_ext || call.transfer_target || "").trim();
    if (!rawTarget && hs.startsWith("transfer:")) {
      rawTarget = hs.slice(9).trim();
    }
    if (isVmTargetStr(rawTarget)) return null;
    const fromExt = String(firstHop?.from_ext || "").trim();
    const fromUser = fromExt && Array.isArray(users)
      ? users.find((u) => String(u.extension || "").trim() === fromExt)
      : null;
    const fromName = String(firstHop?.from_name || fromUser?.full_name || fromUser?.name || "").trim();
    const fromDisplay = fromExt
      ? fromName
        ? `${fromName} (${fromExt})`
        : `Dahili ${fromExt}`
      : "";

    const toUser = rawTarget && Array.isArray(users)
      ? users.find((u) => String(u.extension || "").trim() === rawTarget)
      : null;
    const toName = String(lastHop?.to_name || toUser?.full_name || toUser?.name || "").trim();
    const toDisplay = rawTarget
      ? toName
        ? `${toName} (${rawTarget})`
        : resolveTargetName(rawTarget)
      : "Canlı Temsilci";

    const rawType = String(lastHop?.type || call.transfer_type || "").toLowerCase();
    const isAttended = Boolean(
      rawType.includes("attended") ||
        lastHop?.consult_call_id ||
        lastHop?.consult_recording_path
    );
    const typeLabel = isAttended ? "Ön Görüşmeli (Attended) Transfer" : "Kör (Blind) Transfer";
    const shortTypeLabel = isAttended ? "Ön Görüşmeli Transfer" : "Kör Transfer";
    const deviceSource = String(
      lastHop?.device_source || call.transfer_device_source || "Masa Telefonu / Web Phone"
    ).trim();

    return {
      isTransferred: true,
      isAttended,
      typeLabel,
      shortTypeLabel,
      fromExt,
      fromName,
      fromDisplay,
      toExt: rawTarget,
      toName,
      toDisplay,
      deviceSource,
      chain,
      consultCallId: lastHop?.consult_call_id || null,
      consultRecordingPath: lastHop?.consult_recording_path || null,
      consultDurationSec: Number(lastHop?.consult_duration_sec || 0)
    };
  };

  const getCallAudioSegments = (call) => {
    if (!call) return [];
    const rawSegs = Array.isArray(call.audio_segments)
      ? call.audio_segments
      : Array.isArray(call.transfer_details?.audio_segments)
      ? call.transfer_details.audio_segments
      : [];
    const validSegs = rawSegs.filter((s) => s && s.recording_path);
    if (validSegs.length > 0) {
      const hasMaster = validSegs.some((s) => s.kind === "master" || s.id === "master");
      if (!hasMaster && call.recording_path && !String(call.recording_path).includes("DELETED") && !String(call.recording_path).includes("DISABLED")) {
        return [
          {
            id: "master",
            kind: "master",
            label: "Tüm Görüşme (Tek Birleşik Ana Kayıt)",
            participants: `${getCustomerNumber(call)} ↔ ${getConversant(call) || "Temsilci"}`,
            recording_path: call.recording_path,
            duration_sec: Number(call.talk_duration || call.duration || 0)
          },
          ...validSegs
        ];
      }
      return validSegs;
    }
    if (
      call.recording_path &&
      !String(call.recording_path).includes("DELETED") &&
      !String(call.recording_path).includes("DISABLED")
    ) {
      const isVm = isVoicemailCall(call);
      return [
        {
          id: "master",
          kind: "master",
          label: isVm ? "Bırakılan Sesli Posta Kaydı" : "Tüm Görüşme (Tek Birleşik Ana Kayıt)",
          participants: isVm
            ? `${getCustomerNumber(call)} → Sesli Posta (${getConversant(call) || "Abone"})`
            : `${getCustomerNumber(call)} ↔ ${getConversant(call) || "Temsilci"}`,
          recording_path: call.recording_path,
          duration_sec: Number(call.voicemail_duration || call.talk_duration || call.duration || 0)
        }
      ];
    }
    return [];
  };

  const getConversant = (call) => {
    if (!call) return "";

    const pickupMeta = getPickupMetadata(call);
    if (pickupMeta) {
      return pickupMeta.pickerName || (pickupMeta.pickerExt ? `Dahili ${pickupMeta.pickerExt}` : "Temsilci");
    }

    const isBadVmLabel = (val) => {
      const s = String(val || "").trim().toLowerCase();
      return !s || s === "voicemail" || s === "sesli posta" || s === "sesli mesaj" || s === "temsilci";
    };

    const resolveCleanAgentText = (rawVal) => {
      const s = String(rawVal || "").trim();
      if (!s || isBadVmLabel(s)) return "";
      const matchedU = findUserByExtOrSip(s);
      if (matchedU) {
        return matchedU.full_name || matchedU.name || matchedU.username || (matchedU.extension ? `Dahili ${matchedU.extension}` : "");
      }
      if (/^Pickup:\s*/i.test(s) || /^Dahili\s+\S+\s*\(\S+\)$/i.test(s)) {
        const cleaned = s.replace(/^Pickup:\s*/i, "").replace(/\s*\([^()]+\)\s*$/, "").trim();
        return cleaned || s;
      }
      return s;
    };

    const cleanConv = resolveCleanAgentText(call.conversant);
    if (cleanConv) {
      return cleanConv;
    }
    const cleanAg = resolveCleanAgentText(call.agent_name);
    if (cleanAg) {
      return cleanAg;
    }

    const caller = String(call.caller_number || "").trim();
    const callee = String(call.callee_number || "").trim();
    const hsRaw = String(call.hangup_source || "").trim();
    const answeredQueueExt = hsRaw.includes(":answered:")
      ? hsRaw.split(":answered:")[1]?.split(":")[0]?.trim() || ""
      : "";
    const vmTargetExt = hsRaw.toLowerCase().startsWith("voicemail:")
      ? hsRaw.split(":")[1]?.trim() || ""
      : "";

    // Check if caller, callee, voicemail extension, or answered queue extension matches a system user
    if (Array.isArray(users) && users.length > 0) {
      const matchedUser = users.find((u) => {
        const uExt = String(u.extension || "").trim();
        const uName = String(u.username || "").trim();
        const uId = String(u.id || "").trim();
        const uFull = String(u.full_name || u.name || "").trim();
        return (
          (uExt && (uExt === caller || uExt === callee || uExt === answeredQueueExt || uExt === vmTargetExt)) ||
          (uName && (uName === caller || uName === callee)) ||
          (uId && (uId === caller || uId === callee)) ||
          (uFull && (uFull === caller || uFull === callee))
        );
      });
      if (matchedUser) {
        return matchedUser.full_name || matchedUser.name || matchedUser.username || `Dahili ${matchedUser.extension}`;
      }
    }

    if (answeredQueueExt) {
      return `Dahili ${answeredQueueExt}`;
    }
    if (vmTargetExt) {
      return `Dahili ${vmTargetExt}`;
    }

    // Check if caller or callee matches an AI Agent
    if (Array.isArray(aiAgents) && aiAgents.length > 0) {
      const matchedAi = aiAgents.find((a) => {
        const aExt = String(a.extension || "").trim();
        const aId = String(a.id || "").trim();
        const aName = String(a.name || "").trim();
        return (
          (aExt && (aExt === caller || aExt === callee)) ||
          (aId && (aId === caller || aId === callee)) ||
          (aName && (aName === caller || aName === callee))
        );
      });
      if (matchedAi && matchedAi.name) {
        return matchedAi.name;
      }
    }

    if (call.status === "transferred") {
      return "Temsilci";
    }

    const direction = getCallDirection(call);
    if (direction === "Giden (Temsilci)") {
      return caller || "Temsilci";
    } else if (direction === "Gelen" || direction === "Giden (AI)") {
      const firstAi = Array.isArray(aiAgents) && aiAgents.length > 0 ? aiAgents[0]?.name : null;
      return firstAi || "AI Asistan";
    }

    return "Temsilci";
  };

  const getCustomerNumber = (call) => {
    if (!call) return "";
    const caller = String(call.caller_number || "").trim();
    const callee = String(call.callee_number || "").trim();
    if (caller && callee && caller.length <= 5 && callee.length <= 5 && caller.toLowerCase() !== "ai") {
      const calleeUser = Array.isArray(users)
        ? users.find((u) => String(u.extension) === callee)
        : null;
      const calleeName = calleeUser?.full_name || calleeUser?.name || "";
      return calleeName ? `${caller} → ${callee} (${calleeName})` : `${caller} → ${callee}`;
    }
    const dir = getCallDirection(call);
    return dir.includes("Giden") ? call.callee_number : call.caller_number;
  };

  const getCallDirection = (call) => {
    if (!call) return "";
    const caller = String(call.caller_number || "");
    const callee = String(call.callee_number || "");
    
    // If caller number is a standard long phone number, it is an inbound call from outside.
    if (caller.length >= 10 || caller.startsWith("+")) {
      return "Gelen";
    }
    
    // If caller is an internal extension (e.g. 1000, 1001) and callee is external or another extension, it's outbound/internal.
    if (callee.length >= 10 || callee.startsWith("+") || callee.length >= 3) {
      if (caller.toLowerCase() === "ai") return "Giden (AI)";
      return "Giden (Temsilci)";
    }
    
    // Default fallback
    return "Gelen";
  };

  const getCallStatus = (call) => {
    if (!call) return "Başarısız";
    if (getPickupMetadata(call)) return "Başarılı";
    const st = call.status ? String(call.status).toLowerCase() : "";
    
    // Check actual DB status (including unanswered calls routed to Sesli Posta / voicemail and limit/error blocks)
    const hsrcLower = String(call.hangup_source || "").toLowerCase();
    const idLower = String(call.id || "").toLowerCase();
    if (
      st === "blocked" ||
      st === "rejected_limit" ||
      st === "rejected" ||
      st.startsWith("rejected") ||
      st === "error" ||
      st === "failed" ||
      st === "no answer" ||
      st === "no_answer" ||
      st === "busy" ||
      st === "canceled" ||
      st === "cancelled" ||
      st === "missed" ||
      st === "voicemail" ||
      hsrcLower.startsWith("call_error:") ||
      idLower.startsWith("err-") ||
      isVoicemailCall(call)
    ) {
      return "Başarısız";
    }
    
    const caller = String(call.caller_number || "").trim();
    const callee = String(call.callee_number || "").trim();
    const isInternalCall = caller.length > 0 && caller.length <= 5 && callee.length > 0 && callee.length <= 5;

    const end = call.end_time ? new Date(call.end_time) : new Date();
    const start = new Date(call.start_time);
    const totalSeconds = Math.max(0, Math.floor((end - start) / 1000));
    
    if (!isInternalCall && totalSeconds <= 5 && !call.recording_path && !call.recording_deleted_reason && call.talk_duration == null && (st === "completed" || st === "in_progress")) {
      return "Başarısız";
    }

    return "Başarılı";
  };

  const resolveUserByExtOrName = (extCandidate, nameCandidate) => {
    const extClean = String(extCandidate || "").trim();
    const rawName = String(nameCandidate || "")
      .replace(/^Pickup:\s*/i, "")
      .replace(/\s*\((?:Dahili:?|AI Agent)?\s*[^)]*\)\s*$/i, "")
      .trim();
    const rawNameLower = rawName.toLowerCase();

    if (Array.isArray(users) && users.length > 0) {
      const byExt = extClean
        ? users.find(
            (u) =>
              String(u.extension || "").trim() === extClean ||
              String(u.id || "").trim() === extClean ||
              String(u.username || "").trim().toLowerCase() === extClean.toLowerCase()
          )
        : null;
      if (byExt) return byExt;

      if (rawNameLower && !rawNameLower.startsWith("dahili")) {
        const byName = users.find((u) => {
          const uFull = String(u.full_name || u.name || "").trim().toLowerCase();
          const uUser = String(u.username || "").trim().toLowerCase();
          return (uFull && uFull === rawNameLower) || (uUser && uUser === rawNameLower);
        });
        if (byName) return byName;
      }
    }
    return null;
  };

  const resolveCallAgentDetail = (call) => {
    if (!call) return { name: "Temsilci", extension: "", display: "Temsilci", isAi: false };

    const pickupMeta = getPickupMetadata(call);
    if (pickupMeta) {
      return {
        name: pickupMeta.pickerName || `Dahili ${pickupMeta.pickerExt}`,
        extension: pickupMeta.pickerExt,
        display: pickupMeta.pickerName
          ? `${pickupMeta.pickerName} (Dahili: ${pickupMeta.pickerExt})`
          : `Dahili: ${pickupMeta.pickerExt}`,
        isAi: false
      };
    }

    const direction = getCallDirection(call);
    const caller = String(call.caller_number || "").trim();
    const callee = String(call.callee_number || "").trim();
    const hs = String(call.hangup_source || "").trim();
    const rawAgentField = String(call.agent_name || call.conversant || "").trim();
    const conversant = getConversant(call);

    // Extract extension embedded inside agent_name/conversant if any, e.g. "Anıl ACAR (1000)" or "Dahili 1000"
    let embeddedExt = "";
    const parenExtMatch = (rawAgentField || conversant).match(/\((?:Dahili:?\s*)?(\d{2,6})\)/i);
    if (parenExtMatch) {
      embeddedExt = parenExtMatch[1];
    } else {
      const dahiliMatch = (rawAgentField || conversant).match(/^Dahili:?\s*(\d{2,6})$/i);
      if (dahiliMatch) embeddedExt = dahiliMatch[1];
    }

    // Check queue answered extension or voicemail target extension
    const answeredQueueExt = hs.includes(":answered:")
      ? hs.split(":answered:")[1]?.split(":")[0]?.trim() || ""
      : "";
    const vmTargetExt = hs.toLowerCase().startsWith("voicemail:")
      ? hs.split(":")[1]?.split(":")[0]?.trim() || ""
      : "";
    const isQueueExt = (val) =>
      val &&
      Array.isArray(queues) &&
      queues.some((q) => String(q.extension || "").trim() === val || String(q.id || "").trim() === val);

    let candidateExt = "";
    if (answeredQueueExt) {
      candidateExt = answeredQueueExt;
    } else if (vmTargetExt) {
      candidateExt = vmTargetExt;
    } else if (direction.includes("Giden")) {
      if (caller && caller.length <= 6 && caller.toLowerCase() !== "ai" && !caller.startsWith("+")) {
        candidateExt = caller;
      }
    } else {
      if (callee && callee.length <= 6 && callee.toLowerCase() !== "ai" && !callee.startsWith("+") && !isQueueExt(callee)) {
        candidateExt = callee;
      }
    }
    if (!candidateExt && embeddedExt) {
      candidateExt = embeddedExt;
    }

    const matchedUser = resolveUserByExtOrName(candidateExt, rawAgentField || conversant);
    if (matchedUser) {
      const uName = String(matchedUser.full_name || matchedUser.name || matchedUser.username || "").trim();
      const uExt = String(matchedUser.extension || candidateExt || "").trim();
      return {
        name: uName || (uExt ? `Dahili ${uExt}` : "Temsilci"),
        extension: uExt,
        display: uName && uExt ? `${uName} (Dahili: ${uExt})` : uName || `Dahili: ${uExt}`,
        isAi: false
      };
    }

    // Check AI Agent match
    const nameClean = String(rawAgentField || conversant || "")
      .replace(/\s*\((?:Dahili:?|AI Agent)?\s*[^)]*\)\s*$/i, "")
      .trim();
    const matchedAi =
      Array.isArray(aiAgents) && aiAgents.length > 0
        ? aiAgents.find((a) => {
            const aExt = String(a.extension || "").trim();
            const aId = String(a.id || "").trim();
            const aName = String(a.name || "").trim();
            return (
              (aExt && (aExt === caller || aExt === callee || aExt === candidateExt)) ||
              (aId && (aId === caller || aId === callee)) ||
              (aName && nameClean && aName.toLowerCase() === nameClean.toLowerCase())
            );
          })
        : null;

    const looksLikeAi =
      Boolean(matchedAi) ||
      direction === "Giden (AI)" ||
      caller.toLowerCase() === "ai" ||
      callee.toLowerCase() === "ai" ||
      nameClean === "AI Asistan" ||
      /\bai\b|asistan|sanal/i.test(nameClean);

    if (looksLikeAi && !candidateExt) {
      const aiName = matchedAi?.name || nameClean || "AI Asistan";
      const aiExt = String(matchedAi?.extension || "").trim();
      return {
        name: aiName,
        extension: aiExt,
        display: aiExt ? `${aiName} (Dahili: ${aiExt})` : aiName,
        isAi: true
      };
    }

    if (nameClean && !nameClean.toLowerCase().startsWith("dahili") && nameClean !== candidateExt && nameClean !== "Temsilci") {
      return {
        name: nameClean,
        extension: candidateExt,
        display: candidateExt ? `${nameClean} (Dahili: ${candidateExt})` : nameClean,
        isAi: false
      };
    }

    if (candidateExt) {
      return {
        name: `Dahili ${candidateExt}`,
        extension: candidateExt,
        display: `Dahili: ${candidateExt}`,
        isAi: false
      };
    }

    return {
      name: nameClean || "Temsilci",
      extension: "",
      display: nameClean || "Temsilci",
      isAi: false
    };
  };

  const matchCallToTrunkObj = (call) => {
    const realTrunks = Array.isArray(trunks) ? trunks : [];
    if (realTrunks.length === 0 || !call) return null;
    const activeTrunks = realTrunks.filter((t) => t.is_active !== false);
    const cleanDigits = (str) => String(str || "").replace(/\D/g, "");
    const last10 = (str) => {
      const d = cleanDigits(str);
      return d.length >= 10 ? d.slice(-10) : d;
    };

    const backendTrunkName = String(call?.resolved_trunk_name || "").trim();
    const backendTrunkDid = String(call?.resolved_trunk_did || "").trim();
    const rawTrunkName = String(call?.trunk || call?.trunk_name || "").trim();
    const callerL10 = last10(call?.caller_number);
    const calleeL10 = last10(call?.callee_number);
    const backendDidL10 = last10(backendTrunkDid);

    let matchedTrunk = realTrunks.find((t) => {
      const tNameLower = String(t.trunk_name || "").trim().toLowerCase();
      if (backendTrunkName && tNameLower === backendTrunkName.toLowerCase()) {
        return true;
      }
      if (
        rawTrunkName &&
        rawTrunkName !== "Operator_Trunk" &&
        tNameLower === rawTrunkName.toLowerCase()
      ) {
        return true;
      }
      const didL10 = last10(t.did_number);
      const userL10 = last10(t.username);
      if (backendDidL10 && backendDidL10.length >= 7 && (didL10 === backendDidL10 || userL10 === backendDidL10)) {
        return true;
      }
      if (didL10 && didL10.length >= 7 && (callerL10 === didL10 || calleeL10 === didL10)) {
        return true;
      }
      if (userL10 && userL10.length >= 7 && (callerL10 === userL10 || calleeL10 === userL10)) {
        return true;
      }
      return false;
    });

    if (!matchedTrunk && realTrunks.length > 0) {
      const dir = getCallDirection(call);
      if (dir !== "Dahili") {
        matchedTrunk = activeTrunks[0] || realTrunks[0] || null;
      }
    }

    return matchedTrunk || null;
  };

  const resolveCallTrunkDetail = (call) => {
    const realTrunks = Array.isArray(trunks) ? trunks : [];
    const activeTrunks = realTrunks.filter((t) => t.is_active !== false);
    const cleanDigits = (str) => String(str || "").replace(/\D/g, "");
    const last10 = (str) => {
      const d = cleanDigits(str);
      return d.length >= 10 ? d.slice(-10) : d;
    };

    const backendTrunkName = String(call?.resolved_trunk_name || "").trim();
    const backendTrunkDid = String(call?.resolved_trunk_did || "").trim();
    if (backendTrunkName) {
      return {
        trunkName: backendTrunkName,
        didNumber: backendTrunkDid,
        hasTrunk: true
      };
    }

    const caller = String(call?.caller_number || "").trim();
    const callee = String(call?.callee_number || "").trim();
    const callerL10 = last10(caller);
    const calleeL10 = last10(callee);
    const rawTrunkName = String(call?.trunk || call?.trunk_name || "").trim();

    let matchedTrunk = realTrunks.find((t) => {
      if (
        rawTrunkName &&
        rawTrunkName !== "Operator_Trunk" &&
        String(t.trunk_name || "").toLowerCase() === rawTrunkName.toLowerCase()
      ) {
        return true;
      }
      const didL10 = last10(t.did_number);
      const userL10 = last10(t.username);
      if (didL10 && didL10.length >= 7 && (callerL10 === didL10 || calleeL10 === didL10)) {
        return true;
      }
      if (userL10 && userL10.length >= 7 && (callerL10 === userL10 || calleeL10 === userL10)) {
        return true;
      }
      return false;
    });

    if (!matchedTrunk && realTrunks.length > 0) {
      matchedTrunk = activeTrunks[0] || realTrunks[0] || null;
    }

    if (matchedTrunk) {
      const trunkName = String(matchedTrunk.trunk_name || "").trim();
      const didNumber = String(matchedTrunk.did_number || matchedTrunk.username || "").trim();
      return { trunkName, didNumber, hasTrunk: Boolean(trunkName) };
    }

    if (rawTrunkName && rawTrunkName !== "Operator_Trunk" && call?.has_configured_trunk !== false) {
      return { trunkName: rawTrunkName, didNumber: "", hasTrunk: true };
    }

    return { trunkName: "", didNumber: "", hasTrunk: false };
  };

  const resolveCallEndedByDetail = (call) => {
    if (!call) return { label: "Belirtilmedi", isKnown: false };

    const direction = getCallDirection(call);
    const agentDetail = resolveCallAgentDetail(call);
    const custNum = getCustomerNumber(call);
    const rawEndedBy = String(call.ended_by || "").trim();
    const rawHs = String(call.hangup_source || "").trim();
    const stLower = String(call.status || "").trim().toLowerCase();

    if (rawEndedBy.startsWith("ext:")) {
      const ext = rawEndedBy.slice(4).trim();
      const u = resolveUserByExtOrName(ext, "");
      if (u) {
        const uName = u.full_name || u.name || u.username || ext;
        return { label: `${uName} (Dahili: ${ext})`, isKnown: true };
      }
      if (ext && agentDetail.extension === ext && agentDetail.name) {
        return { label: agentDetail.display, isKnown: true };
      }
      return { label: `Dahili: ${ext}`, isKnown: true };
    }

    if (rawEndedBy === "agent" || rawHs === "agent") {
      return { label: agentDetail.display || "Müşteri Temsilcisi", isKnown: true };
    }

    if (rawEndedBy === "customer" || rawHs === "customer" || rawHs.includes(":abandoned")) {
      if (direction.includes("Giden")) {
        return { label: custNum ? `Karşı Taraf (${custNum})` : "Karşı Taraf", isKnown: true };
      }
      return { label: custNum ? `Arayan Müşteri (${custNum})` : "Müşteri", isKnown: true };
    }

    if (rawEndedBy === "ai" || rawHs === "ai") {
      return { label: agentDetail.isAi ? agentDetail.display : "AI Asistan", isKnown: true };
    }

    if (
      rawEndedBy === "system" ||
      rawHs === "system" ||
      rawHs.startsWith("blacklist:") ||
      stLower === "blocked" ||
      stLower === "rejected_limit"
    ) {
      return { label: "Sistem (Otomatik)", isKnown: true };
    }

    if (stLower === "cancelled") {
      return {
        label: direction.includes("Giden")
          ? agentDetail.display
          : custNum
          ? `Arayan Müşteri (${custNum})`
          : "Arayan Taraf",
        isKnown: true
      };
    }

    if (stLower === "busy") {
      return {
        label: direction.includes("Giden")
          ? custNum
            ? `Karşı Taraf (${custNum} - Meşgul)`
            : "Karşı Taraf (Meşgul)"
          : agentDetail.display,
        isKnown: true
      };
    }

    if (stLower === "voicemail" || isVoicemailCall(call)) {
      return { label: "Sesli Posta Servisi (Cevapsız Yönlendirme)", isKnown: true };
    }

    if (stLower === "no_answer") {
      return { label: "Zaman Aşımı (Cevapsız)", isKnown: false };
    }

    if (stLower === "in_progress" || !call.end_time) {
      return { label: "Görüşme Devam Ediyor", isKnown: false };
    }

    return { label: "Kayıt Öncesi (Belirtilmedi)", isKnown: false };
  };

  const getCallFlowTimeline = (call) => {
    if (!call) return [];

    const timeline = [];
    const baseTime = parseUtcSafeDate(call.start_time);
    const endTime = call.end_time ? parseUtcSafeDate(call.end_time) : null;
    const realTotalSecs = endTime
      ? Math.max(1, Math.floor((endTime.getTime() - baseTime.getTime()) / 1000))
      : Math.max(1, Number(call.duration || 0));

    const direction = getCallDirection(call);
    const statusLabel = getCallStatus(call);
    const durations = getCallDurations(call);
    const pickupMeta = getPickupMetadata(call);
    const agentDetail = resolveCallAgentDetail(call);
    const trunkDetail = resolveCallTrunkDetail(call);
    const endedByDetail = resolveCallEndedByDetail(call);
    const caller = String(call.caller_number || "").trim();
    const callee = String(call.callee_number || "").trim();
    const hs = String(call.hangup_source || "").trim();
    const stLower = String(call.status || "").toLowerCase();

    let realAnswerOffsetSecs = null;
    if (call.answered_at) {
      const ansDt = parseUtcSafeDate(call.answered_at);
      realAnswerOffsetSecs = Math.max(
        1,
        Math.min(realTotalSecs, Math.floor((ansDt.getTime() - baseTime.getTime()) / 1000))
      );
    } else if ((call.talk_duration != null || call.duration_talk != null) && durations.talkSecs > 0) {
      realAnswerOffsetSecs = Math.max(1, Math.min(realTotalSecs, realTotalSecs - durations.talkSecs));
    }

    const formatOffsetTime = (secs) => {
      const clampedSecs = endTime ? Math.min(secs, realTotalSecs) : secs;
      const t = new Date(baseTime.getTime() + Math.max(0, clampedSecs) * 1000);
      return t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    };

    const appendMidCallEvents = (startOffsetSecs) => {
      let curOffset = startOffsetSecs;
      const holdDur = Math.max(0, Number(call.hold_duration || call.duration_hold || 0));
      const holdCnt = Math.max(0, Number(call.hold_count || (holdDur > 0 ? 1 : 0)));
      if (holdCnt > 0 || holdDur > 0) {
        curOffset += 2;
        timeline.push({
          time: formatOffsetTime(curOffset),
          title: "Çağrı Beklemeye Alındı (Hold)",
          description: `Görüşme esnasında çağrı ${holdCnt || 1} kez beklemeye alındı${holdDur > 0 ? ` (Toplam Bekletme: ${holdDur} sn)` : ""}.`,
          status: "warning"
        });
      }

      const isTransferred = Boolean(
        call.is_transferred || stLower === "transferred" || hs.startsWith("transfer:") || (Array.isArray(call.transfer_chain) && call.transfer_chain.length > 0)
      );
      if (isTransferred) {
        const trMeta = getTransferMetadata(call);
        if (trMeta && Array.isArray(trMeta.chain) && trMeta.chain.length > 0) {
          trMeta.chain.forEach((hop, hIdx) => {
            const hFrom = hop.from_name ? `${hop.from_name} (${hop.from_ext})` : `Dahili ${hop.from_ext || "-"}`;
            const hTo = hop.to_name ? `${hop.to_name} (${hop.to_ext})` : resolveTargetName(hop.to_ext || "");
            const hDev = hop.device_source || trMeta.deviceSource || "Masa Telefonu / Web Phone";
            if (hop.type === "attended" || hop.consult_recording_path || hop.consult_call_id) {
              curOffset += 2;
              timeline.push({
                time: formatOffsetTime(curOffset),
                title: `Transfer Ön Görüşmesi (Ara Görüşme #${hIdx + 1})`,
                description: `${hFrom} müşteriyi beklemeye alarak ${hTo} ile ön görüşme (danışma) gerçekleştirdi${hop.consult_duration_sec ? ` (${hop.consult_duration_sec} sn)` : ""}. Cihaz: ${hDev}.`,
                status: "warning"
              });
            }
            curOffset += 2;
            timeline.push({
              time: hop.timestamp
                ? parseUtcSafeDate(hop.timestamp).toLocaleTimeString("tr-TR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit"
                  })
                : formatOffsetTime(curOffset),
              title: `${hop.type_label || "Çağrı Aktarıldı (Transfer)"}`,
              description: `${hFrom} tarafından görüşme ${hDev} üzerinden ${hTo} hedefine aktarıldı.`,
              status: "info"
            });
          });
        } else {
          let rawTarget = String(call.transfer_target || "").trim();
          if (!rawTarget && hs.startsWith("transfer:")) {
            rawTarget = hs.slice(9).trim();
          }
          const targetLabel = rawTarget ? resolveTargetName(rawTarget) : "Canlı Temsilci";
          curOffset += 2;
          timeline.push({
            time: formatOffsetTime(curOffset),
            title: trMeta?.typeLabel || "Çağrı Aktarıldı (Transfer)",
            description: `Görüşme ${trMeta?.fromDisplay ? `${trMeta.fromDisplay} tarafından ` : ""}${targetLabel} hedefine aktarıldı${trMeta?.deviceSource ? ` (Cihaz: ${trMeta.deviceSource})` : ""}.`,
            status: "info"
          });
        }
      }
    };

    if (pickupMeta) {
      const pkAnsOffset = realAnswerOffsetSecs ?? Math.min(3, realTotalSecs);
      timeline.push({
        time: formatOffsetTime(0),
        title: "Çağrı Başlangıcı (Arayan → Aranan)",
        description: `Arayan: ${call.caller_number} → Aranan Dahili: ${pickupMeta.origCalleeDisplay} çalmaya başladı.`,
        status: "info"
      });
      timeline.push({
        time: formatOffsetTime(pkAnsOffset),
        title: `Pickup ile Çağrı Çekildi (${pickupMeta.deviceSource})`,
        description: `Aranan dahili (${pickupMeta.origCalleeDisplay}) çalarken, ${pickupMeta.pickerDisplay} tarafından ${pickupMeta.deviceSource} (${pickupMeta.pickupMethod}) kullanılarak çağrı Pickup ile çekildi ve yanıtlandı.`,
        status: "success"
      });
      appendMidCallEvents(pkAnsOffset + 1);
      if (endTime) {
        timeline.push({
          time: formatOffsetTime(realTotalSecs),
          title: "Çağrı Kapatıldı",
          description: endedByDetail.isKnown
            ? `Görüşme ${endedByDetail.label} tarafından sonlandırıldı (${durations.talk} görüşme süresi). Çağrı durumu: Başarılı.`
            : `Görüşme tamamlanarak sonlandırıldı (${durations.talk} görüşme süresi). Çağrı durumu: Başarılı.`,
          status: "success"
        });
      }
      return timeline;
    }

    // Internal extension-to-extension call (e.g. 1000 -> 1001)
    const isInternalExtCall =
      caller.length > 0 &&
      caller.length <= 5 &&
      callee.length > 0 &&
      callee.length <= 5 &&
      caller.toLowerCase() !== "ai" &&
      callee.toLowerCase() !== "ai" &&
      !(Array.isArray(queues) && queues.some((q) => String(q.extension || "").trim() === callee));

    if (isInternalExtCall) {
      const callerUser = resolveUserByExtOrName(caller, "");
      const calleeUser = resolveUserByExtOrName(callee, "");
      const callerLabel = callerUser
        ? `${callerUser.full_name || callerUser.name || callerUser.username} (Dahili: ${caller})`
        : `Dahili: ${caller}`;
      const calleeLabel = calleeUser
        ? `${calleeUser.full_name || calleeUser.name || calleeUser.username} (Dahili: ${callee})`
        : `Dahili: ${callee}`;

      timeline.push({
        time: formatOffsetTime(0),
        title: "Dahili Arama Başlatıldı",
        description: `${callerLabel} tarafından ${calleeLabel} abonesine dahili arama başlatıldı.`,
        status: "info"
      });
      timeline.push({
        time: formatOffsetTime(1),
        title: "Dahili Abone Çaldırılıyor",
        description: `${calleeLabel} çaldırılıyor...`,
        status: "info"
      });

      if (statusLabel === "Başarılı") {
        const intAnsOffset = realAnswerOffsetSecs ?? Math.min(4, realTotalSecs);
        timeline.push({
          time: formatOffsetTime(intAnsOffset),
          title: "Çağrı Yanıtlandı",
          description: `${calleeLabel} çağrıyı yanıtladı. Görüşme başladı.`,
          status: "success"
        });
        appendMidCallEvents(intAnsOffset + 1);
        timeline.push({
          time: formatOffsetTime(realTotalSecs),
          title: "Çağrı Kapatıldı",
          description: endedByDetail.isKnown
            ? `Dahili görüşme ${endedByDetail.label} tarafından sonlandırıldı (${durations.talk} görüşme süresi). Çağrı durumu: Başarılı.`
            : `Dahili görüşme tamamlandı (${durations.talk} görüşme süresi). Çağrı durumu: Başarılı.`,
          status: "success"
        });
      } else {
        if (isVoicemailCall(call)) {
          timeline.push({
            time: formatOffsetTime(Math.max(1, Math.min(realTotalSecs - 1, 5))),
            title: "Sesli Postaya Yönlendirildi",
            description: `${calleeLabel} aramaya yanıt vermediği için arayan Sesli Posta servisine yönlendirildi.`,
            status: "warning"
          });
          const vmSec = Number(call.voicemail_duration || 0);
          if (call.recording_path || vmSec > 0) {
            timeline.push({
              time: formatOffsetTime(realTotalSecs),
              title: "Sesli Posta Mesajı Bırakıldı",
              description: `${callerLabel} tarafından ${vmSec || realTotalSecs} saniyelik sesli posta kaydı bırakıldı. Çağrı durumu: Başarısız (Cevapsız).`,
              status: "error"
            });
          } else {
            timeline.push({
              time: formatOffsetTime(realTotalSecs),
              title: "Çağrı Yanıtlanmadı (Sesli Posta)",
              description: `${calleeLabel} aramaya yanıt vermedi, sesli posta yönlendirmesi sonrasında görüşme sonlandırıldı. Arama durumu: Başarısız.`,
              status: "error"
            });
          }
        } else {
          timeline.push({
            time: formatOffsetTime(realTotalSecs),
            title: "Çağrı Yanıtlanmadı",
            description: endedByDetail.isKnown
              ? `${calleeLabel} araması yanıtlanmadan ${endedByDetail.label} tarafından sonlandırıldı.`
              : `${calleeLabel} aramaya yanıt vermedi veya meşgul. Arama durumu: Başarısız.`,
            status: "error"
          });
        }
      }
      return timeline;
    }

    if (direction === "Gelen") {
      const inboundDidDesc = trunkDetail.hasTrunk
        ? trunkDetail.didNumber
          ? `${trunkDetail.didNumber} numaralı dış hat (${trunkDetail.trunkName})`
          : `${trunkDetail.trunkName} dış hattı`
        : "gelen dış hat";

      timeline.push({
        time: formatOffsetTime(0),
        title: "Dış Hat (DID) Çağrı Girişi",
        description: `${inboundDidDesc} üzerinden ${getCustomerNumber(call)} araması sisteme giriş yaptı.`,
        status: "info"
      });

      if (stLower === "blocked") {
        timeline.push({
          time: formatOffsetTime(1),
          title: "Kara Liste Engellemesi",
          description: `Arayan numara (${getCustomerNumber(call)}) kara listede yer aldığı için çağrı sistem tarafından reddedildi.`,
          status: "error"
        });
        return timeline;
      }

      let offset = 1;
      const ivrSecs = Math.max(0, Number(call.duration_ivr || 0));
      const queueSecs = Math.max(0, Number(call.duration_queue || 0));
      const isQueueCall = Boolean(
        call.is_queue_call ||
          hs.startsWith("queue:") ||
          queueSecs > 0 ||
          (Array.isArray(queues) && queues.some((q) => String(q.extension || "").trim() === callee))
      );

      const callIvrEvents = getCallIvrMenuEvents(call);
      if (callIvrEvents.length > 0) {
        callIvrEvents.forEach((ev) => {
          const stepDur = Math.max(1, Number(ev.duration_sec || 2));
          let stepTitle = `Menü Tuşlaması — ${ev.menu_name}`;
          let stepDesc = "";
          let stepStatus = "info";

          if (ev.outcome === "survey_optin_accepted") {
            stepTitle = "Anket Ön Onayı — Katılım Onaylandı";
            stepDesc = `Müşteri kuyruğa girmeden önce [${ev.digit || "1"}] tuşlayarak görüşme sonu memnuniyet anketine katılmayı onayladı.`;
            stepStatus = "success";
          } else if (ev.outcome === "survey_optin_declined") {
            stepTitle = "Anket Ön Onayı — Katılım Reddedildi";
            stepDesc = `Müşteri [${ev.digit || "-"}] tuşlayarak görüşme sonu anketine katılmamayı seçti.`;
            stepStatus = "info";
          } else if (ev.outcome === "survey_optin_timeout") {
            stepTitle = "Anket Ön Onayı — Tuşlama Yapılmadı";
            stepDesc = ev.will_join
              ? `Müşteri anket onay sorusunda tuşlama yapmadı → Varsayılan kural gereği görüşme sonu anketine yönlendirilecek.`
              : `Müşteri anket onay sorusunda tuşlama yapmadı → Varsayılan kural gereği görüşme sonu anketi atlanacak.`;
            stepStatus = "warning";
          } else if (ev.outcome === "pressed") {
            stepTitle = `Menü Tuşlaması — ${ev.menu_name}`;
            stepDesc = `"${ev.workflow_name} › ${ev.menu_name}" menüsünde [${ev.digit}] tuşlandı → ${ev.target_label} adımına yönlendirildi.`;
            stepStatus = "success";
          } else if (ev.outcome === "invalid") {
            stepTitle = `Hatalı Tuşlama — ${ev.menu_name}`;
            stepDesc = `"${ev.workflow_name} › ${ev.menu_name}" menüsünde tanımsız [${ev.digit || "?"}] tuşlandı → ${ev.target_label}.`;
            stepStatus = "warning";
          } else if (ev.outcome === "timeout") {
            stepTitle = `Menü Zaman Aşımı — ${ev.menu_name}`;
            stepDesc = `"${ev.workflow_name} › ${ev.menu_name}" menüsünde süre içinde tuşlama yapılmadı → ${ev.target_label}.`;
            stepStatus = "warning";
          } else {
            stepTitle = `Menüde Terk — ${ev.menu_name}`;
            stepDesc = `"${ev.workflow_name} › ${ev.menu_name}" menüsü dinlenirken arayan tuşlama yapmadan telefonu kapattı.`;
            stepStatus = "error";
          }

          timeline.push({
            time: ev.timestamp
              ? parseUtcSafeDate(ev.timestamp).toLocaleTimeString("tr-TR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : formatOffsetTime(offset),
            title: stepTitle,
            description: stepDesc,
            status: stepStatus,
          });
          offset += stepDur;
        });

        if (hs.startsWith("ivr:") && hs.includes(":abandoned")) {
          return timeline;
        }
      } else if (ivrSecs > 0) {
        timeline.push({
          time: formatOffsetTime(offset),
          title: "IVR Karşılama Menüsü",
          description: `Arayan çağrı IVR karşılama menüsüne yönlendirildi (${ivrSecs} sn).`,
          status: "info"
        });
        offset += ivrSecs;
      }

      if (isQueueCall) {
        const qInfo = resolveCallQueueInfo(call);
        timeline.push({
          time: formatOffsetTime(offset),
          title: "Kuyruğa Yönlendirildi",
          description: `Çağrı ${qInfo.queueName} (Kuyruk No: ${qInfo.queueId}) kuyruğuna alındı.`,
          status: "info"
        });
        offset += Math.max(1, queueSecs || 2);
      }

      if (statusLabel === "Başarılı") {
        if (agentDetail.isAi) {
          timeline.push({
            time: formatOffsetTime(offset),
            title: "AI Kanalına Aktarım",
            description: `Çağrı Yapay Zeka Asistanı (${agentDetail.display}) kanalına yönlendirildi.`,
            status: "info"
          });
          timeline.push({
            time: formatOffsetTime(offset + 1),
            title: "Çağrı Yanıtlandı (AI)",
            description: `${agentDetail.name} çağrıyı yanıtladı. Sesli asistan görüşmesi başladı.`,
            status: "success"
          });
          appendMidCallEvents(offset + 2);
        } else {
          const inAnsOffset = realAnswerOffsetSecs != null ? Math.max(offset + 1, realAnswerOffsetSecs) : offset + 2;
          timeline.push({
            time: formatOffsetTime(offset),
            title: "Abone / Temsilci Çaldırılıyor",
            description: `${agentDetail.display} çaldırılıyor...`,
            status: "info"
          });
          timeline.push({
            time: formatOffsetTime(inAnsOffset),
            title: "Çağrı Yanıtlandı",
            description: `${agentDetail.display} çağrıyı yanıtladı. Görüşme başladı.`,
            status: "success"
          });
          appendMidCallEvents(inAnsOffset + 1);
        }

        timeline.push({
          time: formatOffsetTime(realTotalSecs),
          title: "Çağrı Kapatıldı",
          description: endedByDetail.isKnown
            ? `Görüşme ${endedByDetail.label} tarafından sonlandırıldı (${durations.talk} görüşme süresi). Çağrı durumu: Başarılı.`
            : `Görüşme tamamlanarak sonlandırıldı (${durations.talk} görüşme süresi). Çağrı durumu: Başarılı.`,
          status: "success"
        });
      } else {
        if (!agentDetail.isAi) {
          if (isQueueCall && !agentDetail.extension) {
            const qInfoW = resolveCallQueueInfo(call);
            timeline.push({
              time: formatOffsetTime(offset),
              title: "Kuyrukta Beklendi",
              description: `Çağrı ${qInfoW.queueName} (Kuyruk No: ${qInfoW.queueId}) kuyruğunda müsait temsilci bekledi.`,
              status: "warning"
            });
          } else {
            timeline.push({
              time: formatOffsetTime(offset),
              title: isQueueCall ? "Temsilci Çaldırılıyor" : "Abone / Temsilci Çaldırılıyor",
              description: `${agentDetail.display} çaldırılıyor...`,
              status: "warning"
            });
          }
        }
        if (isVoicemailCall(call)) {
          const vmSec = Number(call.voicemail_duration || 0);
          const vmStartOffset = Math.max(offset + 1, realTotalSecs - Math.max(1, vmSec || 3));
          timeline.push({
            time: formatOffsetTime(vmStartOffset),
            title: "Sesli Postaya Yönlendirildi",
            description: `${agentDetail.display} çağrıya yanıt vermediği için arayan Sesli Posta servisine yönlendirildi.`,
            status: "warning"
          });
          if (call.recording_path || vmSec > 0) {
            timeline.push({
              time: formatOffsetTime(Math.min(realTotalSecs, vmStartOffset + 1)),
              title: "Sesli Posta Mesajı Bırakıldı",
              description: `Arayan numara (${getCustomerNumber(call)}) tarafından ${vmSec || Math.max(1, realTotalSecs - vmStartOffset)} saniyelik sesli posta mesajı bırakıldı.`,
              status: "info"
            });
          }
          timeline.push({
            time: formatOffsetTime(realTotalSecs),
            title: "Çağrı Sonlandırıldı (Cevapsız / Sesli Posta)",
            description: `${agentDetail.display} çağrıyı açmadığı için görüşme Sesli Posta servisi üzerinden tamamlandı. Çağrı durumu: Başarısız.`,
            status: "error"
          });
        } else if (hs.includes(":abandoned")) {
          timeline.push({
            time: formatOffsetTime(realTotalSecs),
            title: "Müşteri Çağrıyı Sonlandırdı",
            description: `Kuyrukta bekleme esnasında arayan numara (${getCustomerNumber(call)}) telefonu kapattı.`,
            status: "error"
          });
        } else {
          timeline.push({
            time: formatOffsetTime(realTotalSecs),
            title: "Çağrı Sonlandırıldı (Cevapsız / Başarısız)",
            description: endedByDetail.isKnown
              ? `Çağrı yanıtlanmadan ${endedByDetail.label} tarafından sonlandırıldı.`
              : `${agentDetail.display} çağrıya yanıt vermedi veya ulaşılamadı. Çağrı durumu: Başarısız.`,
            status: "error"
          });
        }
      }
    } else {
      // Outbound calls: Giden (AI), Giden (Temsilci), Giden (Dialer)
      let callerDesc = "";
      if (direction === "Giden (AI)") {
        callerDesc = agentDetail.isAi ? agentDetail.display : "AI Asistan";
      } else if (direction === "Giden (Temsilci)") {
        callerDesc = agentDetail.display;
      } else {
        callerDesc = "Otomatik Dış Arama Motoru (Dialer)";
      }

      const targetNumber = getCustomerNumber(call);
      const selectedTrunkLabel = trunkDetail.hasTrunk
        ? trunkDetail.didNumber && trunkDetail.didNumber !== trunkDetail.trunkName
          ? `${trunkDetail.trunkName} (${trunkDetail.didNumber})`
          : trunkDetail.trunkName
        : "";

      timeline.push({
        time: formatOffsetTime(0),
        title: "Dış Arama Başlatıldı",
        description: `${callerDesc} tarafından ${targetNumber} numarasına doğru arama başlatıldı.`,
        status: "info"
      });

      timeline.push({
        time: formatOffsetTime(1),
        title: "Dış Hat (Trunk) Seçimi",
        description: trunkDetail.hasTrunk
          ? `Dış hat çıkış kuralı eşleşti. Seçilen Hat: ${selectedTrunkLabel}.`
          : "Sistemde tanımlı dış hat bulunmadığından varsayılan SIP çıkış rotası kullanıldı.",
        status: "success"
      });

      const ringStepOffset =
        realAnswerOffsetSecs != null
          ? Math.min(2, Math.max(1, realAnswerOffsetSecs - 1))
          : Math.min(3, realTotalSecs);
      timeline.push({
        time: formatOffsetTime(ringStepOffset),
        title: "Hedef Çaldırılıyor",
        description: `Karşı tarafın (${targetNumber}) telefonu çaldırılıyor...`,
        status: "info"
      });

      if (statusLabel === "Başarılı") {
        const answerOffset =
          realAnswerOffsetSecs != null
            ? Math.max(ringStepOffset, realAnswerOffsetSecs)
            : Math.min(6, Math.max(2, realTotalSecs - 1));
        timeline.push({
          time: formatOffsetTime(answerOffset),
          title: "Hedef Çağrıyı Yanıtladı",
          description: `Karşı taraf (${targetNumber}) çağrıya yanıt verdi. ${callerDesc} ile görüşme başladı.`,
          status: "success"
        });

        appendMidCallEvents(answerOffset + 1);

        timeline.push({
          time: formatOffsetTime(realTotalSecs),
          title: "Çağrı Kapatıldı",
          description: endedByDetail.isKnown
            ? `Arama ${endedByDetail.label} tarafından sonlandırıldı (${durations.talk} görüşme süresi). Arama durumu: Başarılı.`
            : `Arama tamamlanarak sonlandırıldı (${durations.talk} görüşme süresi). Arama durumu: Başarılı.`,
          status: "success"
        });
      } else {
        timeline.push({
          time: formatOffsetTime(Math.max(1, realTotalSecs - 1)),
          title: "Hedef Yanıt Vermedi",
          description: `Karşı taraf (${targetNumber}) aramaya yanıt vermedi veya hat meşgule düştü.`,
          status: "error"
        });
        timeline.push({
          time: formatOffsetTime(realTotalSecs),
          title: "Çağrı Kapatıldı",
          description: endedByDetail.isKnown
            ? `Arama yanıtlanmadan ${endedByDetail.label} tarafından sonlandırıldı. Arama durumu: Başarısız.`
            : "Arama sonlandırıldı. Arama durumu: Başarısız (Cevapsız).",
          status: "error"
        });
      }
    }

    return timeline;
  };

  const uniqueDirections = Array.from(
    new Set(["Gelen", "Giden (Temsilci)", "Giden (AI)", ...calls.map((c) => getCallDirection(c)).filter(Boolean)])
  );
  const uniqueStatuses = Array.from(
    new Set(["Başarılı", "Başarısız (Cevapsız)", "Meşgul", "Aktarıldı", ...calls.map((c) => getCallStatus(c)).filter(Boolean)])
  );
  const uniqueConversants = Array.from(
    new Set([
      ...(Array.isArray(users)
        ? users.map((u) => normalizeAgentName(u.full_name || u.name || u.username || (u.extension ? `Dahili ${u.extension}` : ""))).filter(Boolean)
        : []),
      ...(Array.isArray(aiAgents)
        ? aiAgents.map((a) => normalizeAgentName(a.name || (a.extension ? `AI (${a.extension})` : ""))).filter(Boolean)
        : []),
      ...(Array.isArray(timelineReport?.agents)
        ? timelineReport.agents.map((ag) => normalizeAgentName(ag.agent_name)).filter(Boolean)
        : []),
      ...calls.map((c) => normalizeAgentName(getConversant(c))).filter(Boolean),
    ])
  );

  const matchesSelectedAgent = (agentName) => {
    const norm = normalizeAgentName(agentName);
    if (filterAgentsSelected.length > 0) {
      const selectedNorms = filterAgentsSelected.map(normalizeAgentName);
      if (!selectedNorms.includes(norm) && !filterAgentsSelected.includes(agentName)) {
        return false;
      }
    }
    if (filterConversant !== "All") {
      if (norm !== normalizeAgentName(filterConversant) && agentName !== filterConversant) {
        return false;
      }
    }
    return true;
  };

  const filteredCalls = calls.filter((c) => {
    if (viewMode === "traffic") {
      if (filterDirection !== "All") {
        const dir = getCallDirection(c);
        if (dir !== filterDirection) return false;
      }
    } else if (viewMode === "trunk" || viewMode === "trunk-minutes") {
      if (filterTrunksSelected.length > 0) {
        const matchedT = matchCallToTrunkObj(c);
        const matchedKey = matchedT ? String(matchedT.id ?? matchedT.trunk_name) : "";
        if (!matchedKey || !filterTrunksSelected.includes(matchedKey)) return false;
      }
    } else if (viewMode === "did" || viewMode === "ivr-drop" || viewMode === "invalid-calls") {
      // Handled by dedicated DID / IVR / Invalid-Calls sub-filters and unified Date+Time check below
    } else if (viewMode !== "perf" && viewMode !== "queue" && viewMode !== "sentiment-heat" && viewMode !== "wordcloud" && viewMode !== "roi" && viewMode !== "timeline" && viewMode !== "ivr-drop" && viewMode !== "efficiency" && viewMode !== "ceo-summary") {
      // 1. Caller Number Filter
      if (filterCallerNumber && !getCustomerNumber(c)?.toLowerCase().includes(filterCallerNumber.toLowerCase())) {
        return false;
      }

      if (viewMode === "friction") {
        if (
          filterFrictionSentimentsSelected.length > 0 &&
          !filterFrictionSentimentsSelected.includes(normalizeFrictionSentimentKey(c.sentiment))
        ) {
          return false;
        }
      } else if (viewMode === "compliance") {
        if (filterComplianceLevelsSelected.length > 0) {
          const lvl = getComplianceLevelKey(c.qa_score);
          if (!lvl || !filterComplianceLevelsSelected.includes(lvl)) {
            return false;
          }
        }
      } else if (viewMode === "silence") {
        if (filterSilenceIssuesSelected.length > 0) {
          const keys = getSilenceIssueKeys(c);
          if (!keys.some((k) => filterSilenceIssuesSelected.includes(k))) {
            return false;
          }
        }
        if (filterSilenceMinPct !== "" && Number.isFinite(Number(filterSilenceMinPct))) {
          if (Number(c.silence_percent || 0) < Number(filterSilenceMinPct)) {
            return false;
          }
        }
        if (filterSilenceMinInterrupts !== "" && Number.isFinite(Number(filterSilenceMinInterrupts))) {
          if (Number(c.interruption_count || 0) < Number(filterSilenceMinInterrupts)) {
            return false;
          }
        }
      } else if (viewMode !== "fcr" && viewMode !== "missed") {
        // 2. Call ID Filter
        if (filterCallId && !c.id?.toLowerCase().includes(filterCallId.toLowerCase())) {
          return false;
        }

        // 3. Direction Filter
        if (filterDirection !== "All") {
          const dir = getCallDirection(c);
          if (dir !== filterDirection) return false;
        }

        // 4. Status Filter
        if (filterStatus !== "All") {
          const statusLabel = getCallStatus(c);
          if (statusLabel !== filterStatus) return false;
        }

        // 4b. Sentiment Multi-Select & Customer Acoustic Shout Filter (Sentiment Report)
        if (viewMode === "sentiment") {
          if (
            filterSentimentReportSelected.length > 0 &&
            !filterSentimentReportSelected.includes(normalizeSentimentReportKey(c.sentiment))
          ) {
            return false;
          }
          if (filterShoutOnly && !c.acoustic_metrics?.shout_detected) {
            return false;
          }
        }
      }
    }

    // 5. Conversant / Agent Filter across applicable report modes
    if (viewMode !== "queue" && viewMode !== "wordcloud" && viewMode !== "roi" && viewMode !== "missed" && viewMode !== "traffic" && viewMode !== "trunk" && viewMode !== "trunk-minutes" && viewMode !== "did" && viewMode !== "invalid-calls" && viewMode !== "ivr-drop" && viewMode !== "efficiency" && viewMode !== "friction" && viewMode !== "ceo-summary" && (filterAgentsSelected.length > 0 || filterConversant !== "All")) {
      const conversant = getConversant(c);
      if (!matchesSelectedAgent(conversant)) return false;
    }

    // 5b. Supervisor Managed Users Filter
    if (viewMode !== "invalid-calls" && supManagedUsers.length > 0 && users.length > 0) {
      const conversantNorm = normalizeAgentName(getConversant(c));
      const calleeStr = String(c.callee_number || "").trim();
      const callerStr = String(c.caller_number || "").trim();
      const matchedSupUser = users.some((u) => {
        const uNameNorm = normalizeAgentName(u.full_name || u.name || u.username || "");
        const uExt = String(u.extension || "").trim();
        const uId = String(u.id || "").trim();
        return (
          (uNameNorm && conversantNorm && (conversantNorm === uNameNorm || conversantNorm.includes(uNameNorm))) ||
          (uExt && (calleeStr === uExt || callerStr === uExt || conversantNorm.includes(uExt))) ||
          (uId && supManagedUsers.includes(uId) && String(c.agent_id || "") === uId)
        );
      });
      if (!matchedSupUser) return false;
    }

    // 5c. Supervisor Managed Queues Filter
    if (viewMode !== "invalid-calls" && supManagedQueues.length > 0) {
      const qInfo = resolveCallQueueInfo(c);
      const qMatch =
        supManagedQueues.includes(String(qInfo.queueId)) ||
        supManagedQueues.includes(String(qInfo.queueName)) ||
        queues.some(
          (q) =>
            String(q.extension) === String(qInfo.queueId) ||
            String(q.id) === String(qInfo.queueId) ||
            String(q.name) === String(qInfo.queueName)
        );
      if (!qMatch) return false;
    }

    // 6. Unified Date & Time Range Filter across all reports
    if (c.start_time) {
      const callDateStr = c.start_time.endsWith("Z") ? c.start_time : c.start_time + "Z";
      const callDate = new Date(callDateStr);
      if (filterStartDate) {
        const start = new Date(`${filterStartDate.slice(0, 10)}T${filterStartTime || "00:00"}:00`);
        if (callDate < start) return false;
      }
      if (filterEndDate) {
        const end = new Date(`${filterEndDate.slice(0, 10)}T${filterEndTime || "23:59"}:59.999`);
        if (callDate > end) return false;
      }
    }

    return true;
  });

  const getChartData = () => {
    let total = filteredCalls.length;
    let successful = 0;
    let failed = 0;
    let slaCompliantCount = 0;
    let missedCount = 0;
    
    let directionCounts = { "Gelen": 0, "Giden (AI)": 0, "Giden (Temsilci)": 0, "Giden (Dialer)": 0 };
    let agentCounts = {};
    
    // Hourly distribution for Gelen vs Cevaplanan
    let hourlyIncoming = Array(24).fill(0);
    let hourlyAnswered = Array(24).fill(0);
    let hourlySlaCompliant = Array(24).fill(0);
    let hourlyTotal = Array(24).fill(0);
    
    // Queue wait times distribution buckets
    let wait_0_10 = 0;
    let wait_10_30 = 0;
    let wait_30_60 = 0;
    let wait_60_plus = 0;

    // Sentiment distribution
    let sentimentMutlu = 0;
    let sentimentNotr = 0;
    let sentimentSinirli = 0;

    // Topic distribution
    let topicCounts = { "Kargo & Teslimat": 0, "İade & Değişim": 0, "Fatura & Ödeme": 0, "Bilgi Edinme": 0, "Destek & Sorun": 0 };

    // AI vs Human details
    let aiTalkSeconds = 0;
    let aiCount = 0;
    let aiSuccess = 0;
    let humanTalkSeconds = 0;
    let humanCount = 0;
    let humanSuccess = 0;

    let totalTalkSeconds = 0;
    
    filteredCalls.forEach((call) => {
      // Success/Failed
      const statusLabel = getCallStatus(call);
      if (statusLabel === "Başarılı") {
        successful++;
      } else {
        failed++;
        missedCount++;
      }
      
      // Direction
      const direction = getCallDirection(call);
      if (directionCounts[direction] !== undefined) directionCounts[direction]++;
      
      // Conversant
      const conversant = getConversant(call);
      if (conversant) agentCounts[conversant] = (agentCounts[conversant] || 0) + 1;
      
      // Durations parsing
      const parsedDur = getCallDurations(call);
      let talkSecs = 0;
      let queueSecs = 0;
      
      const talkParts = parsedDur.talk.split(":");
      if (talkParts.length === 2) {
        talkSecs = parseInt(talkParts[0]) * 60 + parseInt(talkParts[1]);
        totalTalkSeconds += talkSecs;
      }
      
      const queueParts = parsedDur.queue.split(":");
      if (queueParts.length === 2) {
        queueSecs = parseInt(queueParts[0]) * 60 + parseInt(queueParts[1]);
      }

      // SLA Compliance check (Queue wait < 20s)
      const isSlaCompliant = queueSecs <= 20 && statusLabel === "Başarılı";
      if (isSlaCompliant) {
        slaCompliantCount++;
      }

      // Queue wait buckets
      if (queueSecs <= 10) wait_0_10++;
      else if (queueSecs <= 30) wait_10_30++;
      else if (queueSecs <= 60) wait_30_60++;
      else wait_60_plus++;

      // Sentiment tally
      const sent = call.sentiment || "Nötr";
      if (sent === "Pozitif" || sent === "Memnun" || sent === "Olumlu") sentimentMutlu++;
      else if (sent === "Negatif" || sent === "Öfkeli" || sent === "Kızgın" || sent === "Olumsuz") sentimentSinirli++;
      else sentimentNotr++;

      // Topic tally
      const topic = call.agent_topic || "";
      if (topic.includes("Kargo") || topic.includes("Teslim")) topicCounts["Kargo & Teslimat"]++;
      else if (topic.includes("İade") || topic.includes("Değişim")) topicCounts["İade & Değişim"]++;
      else if (topic.includes("Fatura") || topic.includes("Ödeme") || topic.includes("Borç")) topicCounts["Fatura & Ödeme"]++;
      else if (topic.includes("Bilgi") || topic.includes("Soru")) topicCounts["Bilgi Edinme"]++;
      else topicCounts["Destek & Sorun"]++;

      // AI vs Human performance splits
      const isAI = conversant === "AI Asistan";
      if (isAI) {
        aiCount++;
        aiTalkSeconds += talkSecs;
        if (statusLabel === "Başarılı") aiSuccess++;
      } else {
        humanCount++;
        humanTalkSeconds += talkSecs;
        if (statusLabel === "Başarılı") humanSuccess++;
      }

      // Hourly stats
      if (call.start_time) {
        const dateObj = new Date(call.start_time);
        const hour = dateObj.getHours();
        if (hour >= 0 && hour < 24) {
          hourlyIncoming[hour]++;
          hourlyTotal[hour]++;
          if (statusLabel === "Başarılı") {
            hourlyAnswered[hour]++;
          }
          if (isSlaCompliant) {
            hourlySlaCompliant[hour]++;
          }
        }
      }
    });

    const avgTalkSeconds = total > 0 ? Math.round(totalTalkSeconds / total) : 0;
    const formatSecondsToMinSec = (secs) => {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return `${m}d ${s}s`;
    };

    // Calculate AI vs Human AHT (Avg Handle Time) and FCR rates
    const aiAHT = aiCount > 0 ? Math.round(aiTalkSeconds / aiCount) : 0;
    const humanAHT = humanCount > 0 ? Math.round(humanTalkSeconds / humanCount) : 0;
    const aiFCR = aiCount > 0 ? Math.round((aiSuccess / aiCount) * 100) : 0;
    const humanFCR = humanCount > 0 ? Math.round((humanSuccess / humanCount) * 100) : 0;

    // Generate dynamic CEO Summary paragraph
    const successRate = total > 0 ? Math.round((successful / total) * 100) : 0;
    const slaRate = total > 0 ? Math.round((slaCompliantCount / total) * 100) : 0;
    
    let ceoSummary = `Bugün sistem üzerinden toplam ${total} çağrı gerçekleştirildi. Çağrıların %${successRate}'si başarıyla sonlandırılırken, genel SLA uyum oranımız %${slaRate} seviyesinde gerçekleşti. Yapay zeka asistanımız (AI Agent) tek başına tüm trafiğin %${total > 0 ? Math.round((aiCount / total) * 100) : 0}'ini üstlenerek %${aiFCR} ilk aramada çözüm (FCR) başarısı gösterdi ve insan temsilcilerin çağrı yükünü önemli ölçüde hafifletti. En yoğun çağrı konusu ${Object.keys(topicCounts).reduce((a, b) => topicCounts[a] > topicCounts[b] ? a : b)} olarak öne çıkarken, görüşmelerdeki genel memnuniyet düzeyi olumlu seyretmektedir.`;

    return {
      total,
      successful,
      failed,
      missedCount,
      successRate,
      slaRate,
      directionCounts,
      agentCounts,
      hourlyIncoming,
      hourlyAnswered,
      hourlySlaCompliant,
      hourlyTotal,
      hourlyData: hourlyIncoming,
      avgTalkTime: formatSecondsToMinSec(avgTalkSeconds),
      totalTalkTime: formatSecondsToMinSec(totalTalkSeconds),
      waitBuckets: { wait_0_10, wait_10_30, wait_30_60, wait_60_plus },
      sentimentDistribution: { mutlu: sentimentMutlu, notr: sentimentNotr, sinirli: sentimentSinirli },
      topicCounts,
      aiStats: { aht: aiAHT, fcr: aiFCR },
      humanStats: { aht: humanAHT, fcr: humanFCR },
      ceoSummary
    };
  };

  const chartData = getChartData();
  
  // Calculate SVG paths
  const maxCount = Math.max(...chartData.hourlyData, 1);
  const hourlyDataPoints = chartData.hourlyData.map((count, hour) => {
    const x = 40 + (hour * (500 - 80)) / 23;
    const y = 130 - (count * (130 - 20)) / maxCount;
    return { x, y, count, hour };
  });

  const linePath = hourlyDataPoints.map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");
  const areaPath = `${linePath} L 460 130 L 40 130 Z`;
  const hourlyLabels = hourlyDataPoints.filter((pt) => pt.hour % 3 === 0);

  const handleSaveRowNotes = async (callId) => {
    const editState = editedCalls[callId] || {};
    const callObj = calls.find((c) => c.id === callId);
    if (!callObj) return;

    const topicToSave = editState.topic !== undefined ? editState.topic : (callObj.agent_topic || "");
    const notesToSave = editState.notes !== undefined ? editState.notes : (callObj.agent_notes || "");

    setSavingRows((prev) => ({ ...prev, [callId]: true }));
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${backendHost}/api/calls/${callId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topicToSave, notes: notesToSave })
      });
      if (res.ok) {
        // Update local calls state
        setCalls((prev) =>
          prev.map((c) =>
            c.id === callId
              ? { ...c, agent_topic: topicToSave, agent_notes: notesToSave }
              : c
          )
        );
        // Show success indicator
        setSavedRows((prev) => ({ ...prev, [callId]: true }));
        setTimeout(() => {
          setSavedRows((prev) => ({ ...prev, [callId]: false }));
        }, 3000);
      }
    } catch (err) {
      console.error("Not kaydedilemedi:", err);
    } finally {
      setSavingRows((prev) => ({ ...prev, [callId]: false }));
    }
  };

  const handleInputChange = (callId, field, value) => {
    setEditedCalls((prev) => ({
      ...prev,
      [callId]: {
        ...prev[callId],
        [field]: value
      }
    }));
  };
  const isCdrMode = viewMode === "cdr";
  const isNotesMode = viewMode === "notes";
  const isAudioMode = viewMode === "audio";
  const isTranscriptsMode = viewMode === "transcripts";
  const isSentimentMode = viewMode === "sentiment";
  const isQAMode = viewMode === "qa";
  const isPanoMode = viewMode === "pano";
  const isPerfMode = viewMode === "perf";
  const isQueueMode = viewMode === "queue";
  const isSentimentHeatMode = viewMode === "sentiment-heat";
  const isWordcloudMode = viewMode === "wordcloud";
  const isFcrMode = viewMode === "fcr";
  const isRoiMode = viewMode === "roi";
  const isMissedMode = viewMode === "missed";
  const isTimelineMode = viewMode === "timeline";
  const isTrafficMode = viewMode === "traffic";
  const isTrunkMode = viewMode === "trunk";
  const isIvrDropMode = viewMode === "ivr-drop";
  const isTransferHoldMode = viewMode === "transfer-hold";
  const isEfficiencyMode = viewMode === "efficiency";
  const isFrictionMode = viewMode === "friction";
  const isComplianceMode = viewMode === "compliance";
  const isSilenceMode = viewMode === "silence";
  const formatMinutesVerbose = (secs) => {
    const s = Math.max(0, Math.round(Number(secs || 0)));
    if (s === 0) return "0 sn";
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const remSecs = s % 60;
    if (hrs > 0) {
      return `${hrs} sa ${mins} dk${remSecs > 0 ? ` ${remSecs} sn` : ""}`;
    }
    if (mins > 0) {
      return remSecs > 0 ? `${mins} dk ${remSecs} sn` : `${mins} dk`;
    }
    return `${remSecs} sn`;
  };

  // Strict DID Raporu computation (zero blind fallback so idle DIDs accurately show 0 calls)
  const didReportData = React.useMemo(() => {
    const cleanDigits = (str) => String(str || "").replace(/\D/g, "");
    const extractDidKey = (str) => {
      const raw = String(str || "").trim();
      if (!raw || /[a-zA-Z*_\[\].?]/.test(raw)) return "";
      const d = cleanDigits(raw);
      if (d.length < 7 || d.length > 15) return "";
      return d.length >= 10 ? d.slice(-10) : d;
    };

    const statsMap = new Map();
    definedDidInventory.forEach((d) => {
      statsMap.set(d.key, {
        ...d,
        inboundCount: 0,
        inboundAnsweredCount: 0,
        outboundCount: 0,
        outboundAnsweredCount: 0,
        inboundSeconds: 0,
        outboundSeconds: 0,
        lastCallTs: 0,
        lastCallAt: "",
      });
    });

    const activeTrunks = (Array.isArray(trunks) ? trunks : []).filter((t) => t.is_active !== false);

    const resolveStrictInboundDidKey = (call) => {
      const calleeKey = extractDidKey(call.callee_number);
      if (calleeKey && statsMap.has(calleeKey)) return calleeKey;
      const origCalleeKey = extractDidKey(call.original_callee);
      if (origCalleeKey && statsMap.has(origCalleeKey)) return origCalleeKey;

      const rawTrunk = String(call.trunk || call.trunk_name || "").trim();
      if (rawTrunk && rawTrunk !== "Operator_Trunk") {
        const matchedT = (Array.isArray(trunks) ? trunks : []).find(
          (t) => String(t.trunk_name || "").trim().toLowerCase() === rawTrunk.toLowerCase()
        );
        if (matchedT) {
          const tKey = extractDidKey(matchedT.did_number) || extractDidKey(matchedT.username);
          if (tKey && statsMap.has(tKey)) return tKey;
        }
      }

      // Only if the entire system has literally 1 defined DID, external inbound calls on "s"/queue belong to it
      if (definedDidInventory.length === 1) {
        const callerDigits = cleanDigits(call.caller_number);
        if (callerDigits.length >= 7) {
          return definedDidInventory[0].key;
        }
      }
      return calleeKey && statsMap.has(calleeKey) ? calleeKey : "";
    };

    const resolveStrictOutboundDidKey = (call) => {
      const callerKey = extractDidKey(call.caller_number);
      if (callerKey && statsMap.has(callerKey)) return callerKey;

      const callerExt = String(call.caller_number || "").trim();
      if (callerExt && callerExt.length <= 6 && Array.isArray(users)) {
        const u = users.find((usr) => String(usr.extension || "").trim() === callerExt);
        if (u) {
          const uKey = extractDidKey(u.outbound_caller_id || u.did_number);
          if (uKey && statsMap.has(uKey)) return uKey;
        }
      }

      const rawTrunk = String(call.trunk || call.trunk_name || "").trim();
      if (rawTrunk && rawTrunk !== "Operator_Trunk") {
        const matchedT = (Array.isArray(trunks) ? trunks : []).find(
          (t) => String(t.trunk_name || "").trim().toLowerCase() === rawTrunk.toLowerCase()
        );
        if (matchedT) {
          const tKey = extractDidKey(matchedT.did_number) || extractDidKey(matchedT.username);
          if (tKey && statsMap.has(tKey)) return tKey;
        }
      }

      // Check explicit outbound rule match
      const calleeStr = String(call.callee_number || "").trim();
      if (Array.isArray(outboundRules) && outboundRules.length > 0 && calleeStr) {
        for (const r of outboundRules) {
          if (r.is_active === false) continue;
          const pfx = String(r.prefix || "").trim();
          if (pfx && !calleeStr.startsWith(pfx)) continue;
          const rCidKey = extractDidKey(r.caller_id || r.did_number);
          if (rCidKey && statsMap.has(rCidKey)) return rCidKey;
          const rTrunks = r.trunks || r.trunk_ids || (r.trunk_id ? [r.trunk_id] : []);
          if (Array.isArray(rTrunks) && rTrunks.length > 0) {
            const firstRef = String(rTrunks[0]).trim();
            const candT = activeTrunks.find(
              (t) => String(t.id) === firstRef || String(t.trunk_name) === firstRef
            );
            if (candT) {
              const tKey = extractDidKey(candT.did_number) || extractDidKey(candT.username);
              if (tKey && statsMap.has(tKey)) return tKey;
            }
          }
          break;
        }
      }

      // WebRTC Operator_Trunk single-trunk outbound CallerID resolution
      if (rawTrunk === "Operator_Trunk" || activeTrunks.length === 1) {
        const opTrunk =
          activeTrunks.find((t) => String(t.trunk_name || "").toLowerCase() === "operator_trunk") ||
          (activeTrunks.length === 1 ? activeTrunks[0] : null);
        if (opTrunk) {
          const tKey = extractDidKey(opTrunk.did_number) || extractDidKey(opTrunk.username);
          if (tKey && statsMap.has(tKey)) return tKey;
        }
      }

      return "";
    };

    filteredCalls.forEach((call) => {
      const dir = getCallDirection(call);
      if (dir === "Dahili") return;
      const durs = getCallDurations(call);
      const talkSecs = Math.max(0, Number(durs.talkSecs || 0));
      const statusLbl = getCallStatus(call);
      const isAnswered = statusLbl === "Başarılı" || statusLbl === "Aktarıldı" || talkSecs > 0;
      const ts = call.start_time ? new Date(call.start_time.endsWith("Z") ? call.start_time : call.start_time + "Z").getTime() : 0;

      if (dir === "Gelen") {
        const key = resolveStrictInboundDidKey(call);
        if (key && statsMap.has(key)) {
          const item = statsMap.get(key);
          item.inboundCount += 1;
          if (isAnswered) item.inboundAnsweredCount += 1;
          item.inboundSeconds += talkSecs;
          if (ts > item.lastCallTs) {
            item.lastCallTs = ts;
            item.lastCallAt = call.start_time;
          }
        }
      } else if (dir.includes("Giden")) {
        const key = resolveStrictOutboundDidKey(call);
        if (key && statsMap.has(key)) {
          const item = statsMap.get(key);
          item.outboundCount += 1;
          if (isAnswered) item.outboundAnsweredCount += 1;
          item.outboundSeconds += talkSecs;
          if (ts > item.lastCallTs) {
            item.lastCallTs = ts;
            item.lastCallAt = call.start_time;
          }
        }
      }
    });

    const allRows = Array.from(statsMap.values()).map((item) => {
      const totalCalls = item.inboundCount + item.outboundCount;
      const totalSeconds = item.inboundSeconds + item.outboundSeconds;
      let trafficStatus = "idle";
      let trafficStatusLabel = "Pasif / Trafik Yok";
      if (item.inboundCount > 0) {
        trafficStatus = "active";
        trafficStatusLabel = "Aktif (Çağrı Alıyor)";
      } else if (item.outboundCount > 0) {
        trafficStatus = "no_inbound";
        trafficStatusLabel = "Gelen Çağrı Yok (Sadece Giden)";
      }

      return {
        ...item,
        totalCalls,
        totalSeconds,
        trafficStatus,
        trafficStatusLabel,
        sourceLabel:
          item.trunkNames.length > 0
            ? item.trunkNames.join(", ")
            : item.sources.length > 0
            ? item.sources.join(" • ")
            : "Tanımlı DID",
        inboundDurationMin: item.inboundSeconds / 60,
        outboundDurationMin: item.outboundSeconds / 60,
        inboundDurationText: formatMinutesVerbose(item.inboundSeconds),
        outboundDurationText: formatMinutesVerbose(item.outboundSeconds),
        lastCallFormatted: item.lastCallAt ? formatDate(item.lastCallAt) : "Hiç Çağrı Yok",
      };
    });

    const kpis = {
      totalDefined: allRows.length,
      activeCount: allRows.filter((r) => r.inboundCount > 0).length,
      zeroInboundCount: allRows.filter((r) => r.inboundCount === 0).length,
      zeroTrafficCount: allRows.filter((r) => r.totalCalls === 0).length,
      totalInboundCalls: allRows.reduce((acc, r) => acc + r.inboundCount, 0),
      totalOutboundCalls: allRows.reduce((acc, r) => acc + r.outboundCount, 0),
      totalInboundSec: allRows.reduce((acc, r) => acc + r.inboundSeconds, 0),
      totalOutboundSec: allRows.reduce((acc, r) => acc + r.outboundSeconds, 0),
    };

    const filteredRows = allRows.filter((r) => {
      if (filterDidNumbersSelected.length > 0 && !filterDidNumbersSelected.includes(r.key)) {
        return false;
      }
      if (filterDidTrafficStatus === "active" && r.inboundCount === 0) return false;
      if (filterDidTrafficStatus === "no_inbound" && r.inboundCount > 0) return false;
      if (filterDidTrafficStatus === "idle" && r.totalCalls > 0) return false;

      if (filterDidMinInbound !== "" && r.inboundCount < Number(filterDidMinInbound)) return false;
      if (filterDidMaxInbound !== "" && r.inboundCount > Number(filterDidMaxInbound)) return false;
      if (filterDidMinOutbound !== "" && r.outboundCount < Number(filterDidMinOutbound)) return false;
      if (filterDidMaxOutbound !== "" && r.outboundCount > Number(filterDidMaxOutbound)) return false;

      if (filterDidMinInDur !== "" && r.inboundDurationMin < Number(filterDidMinInDur)) return false;
      if (filterDidMaxInDur !== "" && r.inboundDurationMin > Number(filterDidMaxInDur)) return false;
      if (filterDidMinOutDur !== "" && r.outboundDurationMin < Number(filterDidMinOutDur)) return false;
      if (filterDidMaxOutDur !== "" && r.outboundDurationMin > Number(filterDidMaxOutDur)) return false;

      return true;
    });

    filteredRows.sort((a, b) => {
      const { key, dir } = didSortConfig;
      const mult = dir === "asc" ? 1 : -1;
      if (key === "didNumber") return a.displayNumber.localeCompare(b.displayNumber) * mult;
      if (key === "trafficStatus") return a.trafficStatusLabel.localeCompare(b.trafficStatusLabel) * mult;
      if (key === "inboundCount") return (a.inboundCount - b.inboundCount) * mult;
      if (key === "outboundCount") return (a.outboundCount - b.outboundCount) * mult;
      if (key === "inboundDuration") return (a.inboundSeconds - b.inboundSeconds) * mult;
      if (key === "outboundDuration") return (a.outboundSeconds - b.outboundSeconds) * mult;
      if (key === "lastCallAt") return (a.lastCallTs - b.lastCallTs) * mult;
      return (b.inboundCount - a.inboundCount);
    });

    return { rows: filteredRows, allRows, kpis };
  }, [
    definedDidInventory,
    filteredCalls,
    trunks,
    users,
    outboundRules,
    filterDidNumbersSelected,
    filterDidTrafficStatus,
    filterDidMinInbound,
    filterDidMaxInbound,
    filterDidMinOutbound,
    filterDidMaxOutbound,
    filterDidMinInDur,
    filterDidMaxInDur,
    filterDidMinOutDur,
    filterDidMaxOutDur,
    didSortConfig,
  ]);

  // Operatör Dakika & Paket Kullanım Raporu computation
  const trunkMinutesReportData = React.useMemo(() => {
    const trunkList = Array.isArray(trunks) ? trunks : [];
    const apiTrunks = Array.isArray(trunkPackageUsage?.trunks) ? trunkPackageUsage.trunks : [];

    // Compute selected-period inbound & outbound usage per trunk from filteredCalls
    const periodMap = new Map();
    trunkList.forEach((t, idx) => {
      const key = String(t.id ?? t.trunk_name ?? idx);
      periodMap.set(key, {
        trunk: t,
        key,
        periodOutboundCalls: 0,
        periodOutboundAnsweredCalls: 0,
        periodOutboundNetSec: 0,
        periodOutboundBilledSec: 0,
        periodInboundCalls: 0,
        periodInboundAnsweredCalls: 0,
        periodInboundNetSec: 0,
      });
    });

    filteredCalls.forEach((c) => {
      const dir = getCallDirection(c);
      if (dir === "Dahili") return;
      const matchedT = matchCallToTrunkObj(c);
      if (!matchedT) return;
      const key = String(matchedT.id ?? matchedT.trunk_name);
      const entry = periodMap.get(key);
      if (!entry) return;

      const durs = getCallDurations(c);
      const talkSecs = Math.max(0, Number(durs.talkSecs || 0));
      const billingPeriod = Math.max(1, parseInt(matchedT.billing_period_seconds ?? 60, 10) || 60);

      if (dir.includes("Giden")) {
        entry.periodOutboundCalls += 1;
        if (talkSecs > 0) {
          entry.periodOutboundAnsweredCalls += 1;
          entry.periodOutboundNetSec += talkSecs;
          const billedSec =
            billingPeriod > 1 ? Math.ceil(talkSecs / billingPeriod) * billingPeriod : talkSecs;
          entry.periodOutboundBilledSec += billedSec;
        }
      } else if (dir === "Gelen") {
        entry.periodInboundCalls += 1;
        if (talkSecs > 0) {
          entry.periodInboundAnsweredCalls += 1;
          entry.periodInboundNetSec += talkSecs;
        }
      }
    });

    const computeFallbackResetMeta = (resetDay) => {
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const d = now.getDate();
      const clamp = (yr, mo, day) => new Date(yr, mo, Math.min(day, new Date(yr, mo + 1, 0).getDate()));
      let start = clamp(y, m, resetDay);
      let next = clamp(y, m + 1, resetDay);
      if (d < resetDay) {
        next = start;
        start = clamp(y, m - 1, resetDay);
      }
      const daysUntilReset = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      const fmtIso = (dt) =>
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      return { cycleStartDate: fmtIso(start), nextResetDate: fmtIso(next), daysUntilReset };
    };

    const allRows = trunkList.map((t, idx) => {
      const trunkKey = String(t.id ?? t.trunk_name ?? idx);
      const trunkName = String(t.trunk_name || `SIP Trunk ${idx + 1}`).trim();
      const didNumber = String(t.did_number || "").trim();
      const pStats = periodMap.get(trunkKey) || {
        periodOutboundCalls: 0,
        periodOutboundAnsweredCalls: 0,
        periodOutboundNetSec: 0,
        periodOutboundBilledSec: 0,
        periodInboundCalls: 0,
        periodInboundAnsweredCalls: 0,
        periodInboundNetSec: 0,
      };

      const apiMatch = apiTrunks.find(
        (at) =>
          (t.id != null && String(at.id) === String(t.id)) ||
          String(at.trunk_name || "").toLowerCase() === trunkName.toLowerCase()
      );

      const monthlyPackageMinutes = Math.max(
        0,
        parseInt(apiMatch?.monthly_package_minutes ?? t.monthly_package_minutes ?? 0, 10) || 0
      );
      const packageResetDay = Math.min(
        31,
        Math.max(1, parseInt(apiMatch?.package_reset_day ?? t.package_reset_day ?? 1, 10) || 1)
      );
      const billingPeriodSeconds = Math.max(
        1,
        parseInt(apiMatch?.billing_period_seconds ?? t.billing_period_seconds ?? 60, 10) || 60
      );

      const fallbackMeta = computeFallbackResetMeta(packageResetDay);
      const cycleUsedMinutes =
        apiMatch != null
          ? Number(apiMatch.cycle_used_minutes || 0)
          : Number((pStats.periodOutboundBilledSec / 60).toFixed(2));
      const cycleUsedNetMinutes =
        apiMatch != null
          ? Number(apiMatch.cycle_used_net_minutes || 0)
          : Number((pStats.periodOutboundNetSec / 60).toFixed(2));

      const cycleRemainingMinutes =
        monthlyPackageMinutes > 0 ? Math.max(0, monthlyPackageMinutes - cycleUsedMinutes) : 0;
      const cycleOverageMinutes =
        monthlyPackageMinutes > 0 ? Math.max(0, cycleUsedMinutes - monthlyPackageMinutes) : 0;
      const cycleUsagePct =
        monthlyPackageMinutes > 0 ? (cycleUsedMinutes / monthlyPackageMinutes) * 100 : 0;

      return {
        trunkKey,
        trunkId: t.id,
        trunkName,
        didNumber,
        isActive: t.is_active !== false,
        periodOutboundCalls: pStats.periodOutboundCalls,
        periodOutboundAnsweredCalls: pStats.periodOutboundAnsweredCalls,
        periodOutboundNetSec: pStats.periodOutboundNetSec,
        periodOutboundBilledSec: pStats.periodOutboundBilledSec,
        periodOutboundBilledMin: pStats.periodOutboundBilledSec / 60,
        periodOutboundNetMin: pStats.periodOutboundNetSec / 60,
        periodOutboundNetText: formatMinutesVerbose(pStats.periodOutboundNetSec),
        periodOutboundBilledText: formatMinutesVerbose(pStats.periodOutboundBilledSec),
        periodInboundCalls: pStats.periodInboundCalls,
        periodInboundAnsweredCalls: pStats.periodInboundAnsweredCalls,
        periodInboundNetSec: pStats.periodInboundNetSec,
        periodInboundNetMin: pStats.periodInboundNetSec / 60,
        periodInboundNetText: formatMinutesVerbose(pStats.periodInboundNetSec),
        monthlyPackageMinutes,
        packageResetDay,
        billingPeriodSeconds,
        cycleUsedMinutes,
        cycleUsedNetMinutes,
        cycleRemainingMinutes,
        cycleOverageMinutes,
        cycleUsagePct,
        daysUntilReset: apiMatch?.days_until_reset ?? fallbackMeta.daysUntilReset,
        nextResetDate: apiMatch?.next_reset_date || fallbackMeta.nextResetDate,
        cycleStartDate: apiMatch?.cycle_start_date || fallbackMeta.cycleStartDate,
      };
    });

    const filteredRows = allRows.filter((r) => {
      if (filterTrunksSelected.length > 0 && !filterTrunksSelected.includes(r.trunkKey)) {
        return false;
      }
      if (filterTrunkPackageStatus === "defined" && r.monthlyPackageMinutes <= 0) return false;
      if (filterTrunkPackageStatus === "warning" && !(r.monthlyPackageMinutes > 0 && r.cycleUsagePct >= 80)) {
        return false;
      }
      if (filterTrunkPackageStatus === "exceeded" && !(r.monthlyPackageMinutes > 0 && r.cycleUsagePct >= 100)) {
        return false;
      }
      return true;
    });

    filteredRows.sort((a, b) => {
      const { key, dir } = trunkMinutesSortConfig;
      const mult = dir === "asc" ? 1 : -1;
      if (key === "trunkName") return a.trunkName.localeCompare(b.trunkName) * mult;
      if (key === "periodOutboundBilledSec") return (a.periodOutboundBilledSec - b.periodOutboundBilledSec) * mult;
      if (key === "periodInboundNetSec") return (a.periodInboundNetSec - b.periodInboundNetSec) * mult;
      if (key === "monthlyPackageMinutes") return (a.monthlyPackageMinutes - b.monthlyPackageMinutes) * mult;
      if (key === "cycleUsedMinutes") return (a.cycleUsedMinutes - b.cycleUsedMinutes) * mult;
      if (key === "cycleRemainingMinutes") return (a.cycleRemainingMinutes - b.cycleRemainingMinutes) * mult;
      if (key === "cycleUsagePct") return (a.cycleUsagePct - b.cycleUsagePct) * mult;
      if (key === "daysUntilReset") return (a.daysUntilReset - b.daysUntilReset) * mult;
      return b.periodOutboundBilledSec - a.periodOutboundBilledSec;
    });

    const periodOutBilledSec = filteredRows.reduce((s, r) => s + r.periodOutboundBilledSec, 0);
    const periodOutNetSec = filteredRows.reduce((s, r) => s + r.periodOutboundNetSec, 0);
    const periodInNetSec = filteredRows.reduce((s, r) => s + r.periodInboundNetSec, 0);
    const definedPackageRows = filteredRows.filter((r) => r.monthlyPackageMinutes > 0);
    const totalMonthlyPackageMin = definedPackageRows.reduce((s, r) => s + r.monthlyPackageMinutes, 0);
    const totalCycleUsedMin = definedPackageRows.reduce((s, r) => s + r.cycleUsedMinutes, 0);
    const totalCycleRemainingMin = definedPackageRows.reduce((s, r) => s + r.cycleRemainingMinutes, 0);
    const totalCycleOverageMin = definedPackageRows.reduce((s, r) => s + r.cycleOverageMinutes, 0);

    const kpis = {
      periodOutboundBilledMin: periodOutBilledSec / 60,
      periodOutboundNetMin: periodOutNetSec / 60,
      periodOutboundCalls: filteredRows.reduce((s, r) => s + r.periodOutboundCalls, 0),
      periodOutboundText: formatMinutesVerbose(periodOutBilledSec),
      periodOutboundNetText: formatMinutesVerbose(periodOutNetSec),
      periodInboundNetMin: periodInNetSec / 60,
      periodInboundCalls: filteredRows.reduce((s, r) => s + r.periodInboundCalls, 0),
      periodInboundText: formatMinutesVerbose(periodInNetSec),
      totalMonthlyPackageMin,
      totalCycleUsedMin,
      totalCycleRemainingMin,
      totalCycleOverageMin,
      definedPackageTrunkCount: definedPackageRows.length,
      overallPackagePct: totalMonthlyPackageMin > 0 ? (totalCycleUsedMin / totalMonthlyPackageMin) * 100 : 0,
    };

    return { rows: filteredRows, allRows, kpis };
  }, [
    trunks,
    trunkPackageUsage,
    filteredCalls,
    filterTrunksSelected,
    filterTrunkPackageStatus,
    trunkMinutesSortConfig,
  ]);

  // Hatalı & Eşleşmeyen Çağrı Raporu Kullanıcı / Dahili Filtre Seçenekleri
  const invalidUserFilterItems = React.useMemo(() => {
    const map = new Map();
    (Array.isArray(users) ? users : []).forEach((u) => {
      const ext = String(u?.extension || "").trim();
      const uid = String(u?.id || "").trim();
      const rawName = String(u?.full_name || u?.name || u?.username || (ext ? `Dahili ${ext}` : "")).trim();
      if (!ext && !rawName) return;
      const escapedExt = ext ? ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "";
      const cleanName = escapedExt
        ? rawName.replace(new RegExp(`\\s*\\(${escapedExt}\\)\\s*$`), "").trim() || rawName
        : rawName;
      const itemId = ext || uid || cleanName;
      if (!map.has(itemId)) {
        map.set(itemId, {
          id: itemId,
          extension: ext || "-",
          name: cleanName,
          rawExt: ext,
          rawId: uid,
          normName: normalizeAgentName(cleanName),
        });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      String(a.extension).localeCompare(String(b.extension), "tr", { numeric: true })
    );
  }, [users]);

  // Hatalı & Eşleşmeyen Çağrı Raporu computation
  const invalidCallsReportData = React.useMemo(() => {
    const categoryMeta = {
      invalid_extension: {
        label: "Tanımsız Dahili",
        shortLabel: "Tanımsız Dahili",
        actionLabel: "Reddedildi (Tanımsız Dahili)",
      },
      invalid_dialplan: {
        label: "Arama Planı / Tuşlama Hatası",
        shortLabel: "Tuşlama / Plan Hatası",
        actionLabel: "Reddedildi (Plan Uyumsuz)",
      },
      unmapped_did: {
        label: "Tanımsız Gelen DID",
        shortLabel: "Tanımsız DID",
        actionLabel: "Anında Kapatıldı (Hangup)",
      },
      unauthorized: {
        label: "Yetkisiz Arama Denemesi",
        shortLabel: "Yetkisiz Arama",
        actionLabel: "Engellendi (ACL / Güvenlik)",
      },
    };

    const userExtMap = new Map();
    (Array.isArray(users) ? users : []).forEach((u) => {
      const ext = String(u.extension || "").trim();
      const fullName = String(u.full_name || u.name || u.username || "").trim();
      if (ext && fullName) {
        userExtMap.set(ext, fullName);
      }
    });

    const allErrorRows = [];
    filteredCalls.forEach((c) => {
      let errCat = String(c.error_category || "").trim();
      let errDir = String(c.error_direction || "").trim();
      let errReason = String(c.error_reason || "").trim();
      const rawHsrc = String(c.hangup_source || "").trim();

      if (!errCat && rawHsrc.startsWith("call_error:")) {
        const parts = rawHsrc.split(":");
        errCat = parts[1] || "invalid_dialplan";
        errDir = parts[2] || "";
        errReason = parts.slice(3).join(":") || "Hatalı veya eşleşmeyen çağrı";
      } else if (!errCat && rawHsrc.startsWith("blacklist:")) {
        errCat = "unauthorized";
        errDir = getCallDirection(c) === "Gelen" ? "inbound" : "outbound";
        errReason = `Kara liste engeli (${rawHsrc.slice("blacklist:".length) || "Engelli Numara"})`;
      }

      if (!errCat) return;
      if (!categoryMeta[errCat]) {
        errCat = "invalid_dialplan";
      }

      if (!errDir) {
        const uiDir = getCallDirection(c);
        if (uiDir === "Dahili") errDir = "internal";
        else if (uiDir === "Gelen") errDir = "inbound";
        else errDir = "outbound";
      }

      const directionLabel =
        errDir === "internal"
          ? "Dahili"
          : errDir === "inbound"
          ? "Gelen"
          : "Giden";

      const rawCaller = String(c.caller_number || "").trim() || "-";
      const rawCallee = String(c.callee_number || "").trim() || "-";
      const callerUserName = userExtMap.get(rawCaller) || String(c.contact_name || "").trim();
      const callerDisplay =
        callerUserName && !rawCaller.includes(callerUserName)
          ? `${rawCaller} (${callerUserName})`
          : rawCaller;
      const calleeDisplay = rawCallee === "s" ? "Belirtilmemiş (s)" : rawCallee;

      const matchedTrunk = matchCallToTrunkObj(c);
      const trunkName =
        errDir === "internal"
          ? "Dahili Santral"
          : String(c.resolved_trunk_name || matchedTrunk?.trunk_name || "").trim() || "-";

      const parsedStart = parseCallDateObj(c.start_time);
      const startMs = parsedStart ? parsedStart.getTime() : 0;
      const meta = categoryMeta[errCat];

      allErrorRows.push({
        id: c.id || `${rawCaller}-${rawCallee}-${startMs}`,
        call: c,
        startMs,
        startTimeFormatted: c.start_time ? formatDate(c.start_time) : "-",
        directionKey: errDir,
        directionLabel,
        rawCaller,
        callerUserName,
        callerDisplay,
        rawCallee,
        calleeDisplay,
        errorCategory: errCat,
        categoryLabel: meta.label,
        errorReason: errReason || meta.label,
        trunkName,
        actionLabel: meta.actionLabel,
      });
    });

    // Apply user, direction and search filters first so KPI badges stay contextual
    const selectedInvalidUserObjs =
      filterInvalidUsersSelected.length > 0
        ? invalidUserFilterItems.filter((item) => filterInvalidUsersSelected.includes(item.id))
        : [];
    const selectedInvalidExts = new Set(
      selectedInvalidUserObjs.map((item) => item.rawExt).filter(Boolean)
    );
    const selectedInvalidIds = new Set(
      selectedInvalidUserObjs.map((item) => item.rawId).filter(Boolean)
    );
    const selectedInvalidNormNames = new Set(
      selectedInvalidUserObjs.map((item) => item.normName).filter(Boolean)
    );

    const baseFiltered = allErrorRows.filter((row) => {
      if (filterInvalidUsersSelected.length > 0) {
        const callObj = row.call || {};
        const agentExt = String(callObj.agent_extension || "").trim();
        const agentId = String(callObj.agent_id || "").trim();
        const agentNameNorm = normalizeAgentName(callObj.agent_name || "");
        const callerNameNorm = normalizeAgentName(row.callerUserName || "");
        const matchedUser =
          selectedInvalidExts.has(row.rawCaller) ||
          selectedInvalidExts.has(row.rawCallee) ||
          (agentExt && selectedInvalidExts.has(agentExt)) ||
          (agentId && selectedInvalidIds.has(agentId)) ||
          (callerNameNorm && selectedInvalidNormNames.has(callerNameNorm)) ||
          (agentNameNorm && selectedInvalidNormNames.has(agentNameNorm)) ||
          filterInvalidUsersSelected.includes(row.rawCaller) ||
          filterInvalidUsersSelected.includes(row.rawCallee);
        if (!matchedUser) return false;
      }
      if (filterInvalidDirection !== "all" && row.directionKey !== filterInvalidDirection) {
        return false;
      }
      if (filterInvalidSearch.trim()) {
        const q = normalizeTrKeyword(filterInvalidSearch);
        const hay = normalizeTrKeyword(
          `${row.callerDisplay} ${row.calleeDisplay} ${row.categoryLabel} ${row.errorReason} ${row.trunkName} ${row.directionLabel}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const kpis = {
      total: baseFiltered.length,
      invalid_extension: baseFiltered.filter((r) => r.errorCategory === "invalid_extension").length,
      invalid_dialplan: baseFiltered.filter((r) => r.errorCategory === "invalid_dialplan").length,
      unmapped_did: baseFiltered.filter((r) => r.errorCategory === "unmapped_did").length,
      unauthorized: baseFiltered.filter((r) => r.errorCategory === "unauthorized").length,
    };

    const categoryFiltered =
      filterInvalidCategory === "all"
        ? baseFiltered
        : baseFiltered.filter((r) => r.errorCategory === filterInvalidCategory);

    const sortedRows = [...categoryFiltered].sort((a, b) => {
      const { key, dir } = invalidCallsSortConfig;
      const mult = dir === "asc" ? 1 : -1;
      if (key === "startTime") return (a.startMs - b.startMs) * mult;
      if (key === "direction") return a.directionLabel.localeCompare(b.directionLabel, "tr") * mult;
      if (key === "caller") return a.callerDisplay.localeCompare(b.callerDisplay, "tr") * mult;
      if (key === "callee") return a.calleeDisplay.localeCompare(b.calleeDisplay, "tr") * mult;
      if (key === "errorCategory") return a.categoryLabel.localeCompare(b.categoryLabel, "tr") * mult;
      if (key === "errorReason") return a.errorReason.localeCompare(b.errorReason, "tr") * mult;
      if (key === "trunkName") return a.trunkName.localeCompare(b.trunkName, "tr") * mult;
      return (a.startMs - b.startMs) * mult;
    });

    return { rows: sortedRows, allErrorRows, kpis };
  }, [
    filteredCalls,
    users,
    trunks,
    invalidUserFilterItems,
    filterInvalidUsersSelected,
    filterInvalidCategory,
    filterInvalidDirection,
    filterInvalidSearch,
    invalidCallsSortConfig,
  ]);

  const isCeoSummaryMode = viewMode === "ceo-summary";
  const isIntentMode = viewMode === "intent";
  const isDidMode = viewMode === "did";
  const isTrunkMinutesMode = viewMode === "trunk-minutes";
  const isInvalidCallsMode = viewMode === "invalid-calls";
  const isFullWidthMode = isCdrMode || isNotesMode || isAudioMode || isTranscriptsMode || isSentimentMode || isQAMode || isPanoMode || isPerfMode || isQueueMode || isSentimentHeatMode || isWordcloudMode || isFcrMode || isRoiMode || isMissedMode || isTimelineMode || isTrafficMode || isTrunkMode || isIvrDropMode || isTransferHoldMode || isEfficiencyMode || isFrictionMode || isComplianceMode || isSilenceMode || isCeoSummaryMode || isIntentMode || isDidMode || isTrunkMinutesMode || isInvalidCallsMode;

  useStageRevealObserver(reportsStageRef, `${viewMode}-${showCharts ? "charts" : "table"}-${isLoading ? "loading" : "ready"}`);

  return (
    <div ref={reportsStageRef} key={viewMode} className="w-full h-[calc(100vh-12rem)] flex gap-6 text-slate-800 dark:text-slate-100 aida-panel-enter">
      {/* Left side / Table container */}
      <div className={`${isFullWidthMode ? "flex-1" : "w-80 shrink-0"} bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-sm transition-colors duration-300`}>
        {/* Search Header (Without Refresh Button) */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-955/30 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {viewMode === "cdr" ? "CDR Raporu" :
               viewMode === "notes" ? "Temsilci Notları" :
               viewMode === "audio" ? "Ses Kayıtları" :
               viewMode === "transcripts" ? "Görüşme Transkriptleri" :
               viewMode === "sentiment" ? "Duygu Analizleri" :
               viewMode === "qa" ? "Kalite Raporları" : 
               viewMode === "pano" ? "Analiz ve KPI Panosu" : 
               viewMode === "perf" ? "Temsilci Performans & KPI Raporu" : 
               viewMode === "queue" ? "Kuyruk & Bekleme Analitiği Raporu" : 
               viewMode === "sentiment-heat" ? "Duygu Durumu Isı Haritası" : 
               viewMode === "wordcloud" ? "Kelime Bulutu ve Konu Trendleri" : 
               viewMode === "fcr" ? "İlk Aramada Çözüm (FCR) Raporu" : 
               viewMode === "roi" ? "AI vs. İnsan Karşılaştırmalı ROI Paneli" : 
               viewMode === "missed" ? "Kaçan Çağrı Analizi" : 
               viewMode === "timeline" ? "Temsilci Kronolojisi" : 
               viewMode === "traffic" ? "Çağrı Trafiği ve Yoğunluk Raporu" : 
               viewMode === "trunk" ? "Hat (Trunk) Kullanım ve Kapasite Raporu" : 
               viewMode === "ivr-drop" ? "IVR Terk ve Menü Kullanım Raporu" : 
               viewMode === "transfer-hold" ? "Aktarma ve Bekletme Raporu" : 
               viewMode === "efficiency" ? "Verimlilik Karşılaştırması" : 
               viewMode === "friction" ? "Müşteri Çile Noktaları (Friction) Analizi" : 
               viewMode === "compliance" ? "Senaryo Sadakati (Script Compliance) Raporu" : 
               viewMode === "silence" ? "Sessizlik ve Söz Kesme (Interruption) Analizi" : 
               viewMode === "ceo-summary" ? "Yönetim (CEO) Özet Raporu" :
               viewMode === "intent" ? "Müşteri Niyet Analizi Raporu" :
               viewMode === "did" ? "DID Raporu" :
               viewMode === "trunk-minutes" ? "Operatör Dakika & Paket Kullanım Raporu" :
               viewMode === "invalid-calls" ? "Hatalı & Eşleşmeyen Çağrı Raporu" : "Çağrı Raporları"}
            </h3>
            <div className="flex items-center gap-2 relative">
              {/* Charts Toggle Button (Only for CDR table view - icon-only matching toolbar) */}
              {isCdrMode && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCharts(!showCharts);
                    setIsColumnSelectOpen(false);
                  }}
                  title={showCharts ? "Tablo Görünümüne Dön" : "CDR Grafik Görünümü"}
                  className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 ${
                    showCharts
                      ? `${bg} ${hover} text-white ${border} shadow-sm`
                      : "bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {showCharts ? <TableIcon size={14} /> : <BarChart2 size={14} />}
                </button>
              )}

              {/* Columns Toggle Checklist (Available across all report views) */}
              {!isPanoMode && (!isCdrMode || !showCharts) && Object.keys(visibleColumns).length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsColumnSelectOpen(!isColumnSelectOpen)}
                    title="Görünür Sütunlar"
                    className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      isColumnSelectOpen
                        ? "bg-slate-200/80 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600"
                        : "bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Settings size={14} />
                  </button>
                  {isColumnSelectOpen && (
                    <div className="absolute right-0 mt-2 w-56 max-h-80 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 shadow-xl z-30 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
                      <h4 className="font-bold text-[9px] text-slate-400 dark:text-slate-555 uppercase tracking-wider mb-1">Görünür Sütunlar</h4>
                      {Object.keys(visibleColumns).map((key) => (
                        <label key={key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                          <input 
                            type="checkbox"
                            checked={Boolean(visibleColumns[key])}
                            onChange={() => handleToggleColumn(key)}
                            className="rounded border-slate-300 text-primary focus:ring-purple-500"
                          />
                          <span>{columnLabels[key]}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Excel Export Button */}
              {!isPanoMode && (
                <button
                  type="button"
                  onClick={handleExportExcel}
                  title="Excel'e Dışa Aktar"
                  className="h-8 w-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Download size={14} />
                </button>
              )}

              {/* Columns / Panels Toggle Checklist for Pano Mode */}
              {isPanoMode && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsColumnSelectOpen(!isColumnSelectOpen)}
                    title="Görünür Pencereler"
                    className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      isColumnSelectOpen
                        ? "bg-slate-200/80 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600"
                        : "bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Settings size={14} />
                  </button>
                  {isColumnSelectOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 shadow-xl z-30 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
                      <h4 className="font-bold text-[9px] text-slate-400 dark:text-slate-555 uppercase tracking-wider mb-1">Görünür Pencereler</h4>
                      {Object.keys(visiblePanels).map((key) => {
                        const panelLabels = {
                          ceoSummary: "CEO Yönetici Özeti",
                          hourlyVolume: "Saatlik Çağrı Yoğunluğu",
                          slaTrend: "SLA Uyum Trendi",
                          performanceComparison: "AI vs. İnsan Performansı",
                          queueWaitDistribution: "Kuyruk Terk Süresi",
                          sentimentDistribution: "Müşteri Duygu Dağılımı",
                          rootCauseDistribution: "Çağrı Kök Neden Dağılımı",
                          qualityCriteria: "AI & Temsilci Kalite Kriterleri",
                          topicTrends: "Konu Trendleri (Kelime Bulutu)",
                          frictionFunnel: "Müşteri Çile Noktaları"
                        };
                        return (
                          <label key={key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                            <input 
                              type="checkbox"
                              checked={visiblePanels[key]}
                              onChange={() => setVisiblePanels(prev => ({ ...prev, [key]: !prev[key] }))}
                              className="rounded border-slate-300 text-primary focus:ring-purple-500"
                            />
                            <span>{panelLabels[key]}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Filter Button */}
              <button
                type="button"
                onClick={() => setIsFilterOpen(true)}
                title="Filtrele"
                className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 ${
                  (viewMode === "perf" || viewMode === "timeline"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterAgentsSelected.length > 0 || filterConversant !== "All")
                    : viewMode === "queue"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterQueuesSelected.length > 0)
                    : viewMode === "sentiment-heat"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterAgentsSelected.length > 0 || filterConversant !== "All" || filterSentimentsSelected.length > 0)
                    : viewMode === "wordcloud"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterWordcloudKeyword.trim())
                    : viewMode === "fcr"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterAgentsSelected.length > 0 || filterConversant !== "All" || filterCallerNumber || filterFcrStatusesSelected.length > 0 || filterFcrSentimentsSelected.length > 0)
                    : viewMode === "roi" || viewMode === "efficiency" || viewMode === "ceo-summary"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter)
                    : viewMode === "missed"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterCallerNumber || filterMissedQueuesSelected.length > 0 || filterMissedCallbackSelected.length > 0)
                    : viewMode === "traffic"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterDirection !== "All")
                    : viewMode === "trunk"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterTrunksSelected.length > 0)
                    : viewMode === "trunk-minutes"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterTrunksSelected.length > 0 || filterTrunkPackageStatus !== "all")
                    : viewMode === "invalid-calls"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterInvalidUsersSelected.length > 0 || filterInvalidCategory !== "all" || filterInvalidDirection !== "all" || filterInvalidSearch.trim())
                    : viewMode === "did"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterDidNumbersSelected.length > 0 || filterDidTrafficStatus !== "all" || filterDidMinInbound !== "" || filterDidMaxInbound !== "" || filterDidMinOutbound !== "" || filterDidMaxOutbound !== "" || filterDidMinInDur !== "" || filterDidMaxInDur !== "" || filterDidMinOutDur !== "" || filterDidMaxOutDur !== "")
                    : viewMode === "ivr-drop"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterIvrWorkflowsSelected.length > 0 || filterIvrMenusSelected.length > 0 || filterIvrDigitsSelected.length > 0 || filterIvrCaller.trim())
                    : viewMode === "friction"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterCallerNumber || filterFrictionDriversSelected.length > 0 || filterFrictionSentimentsSelected.length > 0)
                    : viewMode === "compliance"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterAgentsSelected.length > 0 || filterConversant !== "All" || filterCallerNumber || filterComplianceLevelsSelected.length > 0)
                    : viewMode === "silence"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterAgentsSelected.length > 0 || filterConversant !== "All" || filterCallerNumber || filterSilenceIssuesSelected.length > 0 || filterSilenceMinPct !== "" || filterSilenceMinInterrupts !== "")
                    : viewMode === "sentiment"
                    ? Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterStatus !== "All" || filterDirection !== "All" || filterConversant !== "All" || filterCallerNumber || filterCallId || filterAgentsSelected.length > 0 || filterSentimentReportSelected.length > 0 || filterShoutOnly)
                    : Boolean(filterStartDate || filterEndDate || hasCustomTimeFilter || filterStatus !== "All" || filterDirection !== "All" || filterConversant !== "All" || filterCallerNumber || filterCallId || filterAgentsSelected.length > 0))
                    ? `${bg} ${hover} text-white ${border} shadow-sm`
                    : `${lightBg} ${text} ${borderLight} ${hover} hover:text-white`
                }`}
              >
                <Filter size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Call Flow Timeline Popup Modal */}
        {isTimelineOpen && selectedTimelineCall && (() => {
          const modalDir = getCallDirection(selectedTimelineCall);
          const modalStatus = getCallStatus(selectedTimelineCall);
          const modalAgent = resolveCallAgentDetail(selectedTimelineCall);
          const timelineSteps = getCallFlowTimeline(selectedTimelineCall);
          const endedByInfo = resolveCallEndedByDetail(selectedTimelineCall);
          const hangupLabel = endedByInfo.label;
          const modalIvrEvents = getCallIvrMenuEvents(selectedTimelineCall);
          const modalPickup = getPickupMetadata(selectedTimelineCall);
          const modalTransfer = getTransferMetadata(selectedTimelineCall);
          const modalVoicemail = isVoicemailCall(selectedTimelineCall);
          const modalAudioSegments = getCallAudioSegments(selectedTimelineCall);
          const modalDeviceInfo =
            selectedTimelineCall?.device_info ||
            selectedTimelineCall?.transfer_details?.device_info ||
            null;
          const modalDeviceLabel = String(
            selectedTimelineCall?.device_label ||
              modalDeviceInfo?.label ||
              modalPickup?.deviceSource ||
              modalTransfer?.deviceSource ||
              ""
          ).trim();

          const hasTimelineVisualFlow = Boolean(
            timelineCallFlowData?.has_callflow &&
              timelineCallFlowData?.workflow?.nodes?.length > 0 &&
              timelineCallFlowData?.trace
          );

          return (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200 p-4">
            <div
              className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full ${
                hasTimelineVisualFlow && cdrFlowViewMode !== "list" ? "max-w-4xl" : "max-w-2xl"
              } max-h-[90vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200 transition-all`}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 bg-purple-50 dark:bg-primary/20 text-primary dark:text-purple-400 rounded-xl flex items-center justify-center shrink-0">
                    <Search size={16} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">Detaylı Arama Akışı & Ses Kayıtları</h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">Çağrı Yönlendirme, Transfer, Pickup ve Ses Kayıt Bölümleri</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setIsTimelineOpen(false);
                    setSelectedTimelineCall(null);
                  }}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Call Summary Panel */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/50 dark:bg-slate-955/20 border border-slate-100 dark:border-slate-850 rounded-2xl">
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Numara</p>
                  <p className="text-xs font-black text-slate-800 dark:text-slate-200 mt-0.5">{getCustomerNumber(selectedTimelineCall)}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Çağrı Yönü / Durum</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {modalDir} | <span className="text-primary">{modalStatus}{modalVoicemail ? " (Sesli Postaya Gitti)" : ""}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    {modalDir.includes("Giden") ? "Başlatan Abone" : "Görüşen Abone / Temsilci"}
                  </p>
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mt-0.5">{modalAgent.display}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Kapatan Taraf</p>
                  <p className="text-[10px] font-bold text-slate-700 dark:text-slate-300 mt-0.5">{hangupLabel}</p>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Kullanılan Cihaz</p>
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    {modalDeviceLabel ? (
                      <>
                        <Phone size={11} className={text + " shrink-0"} />
                        <span>{modalDeviceLabel}</span>
                      </>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 font-semibold">—</span>
                    )}
                  </p>
                  {Array.isArray(selectedTimelineCall?.transfer_details?.device_flips) &&
                    selectedTimelineCall.transfer_details.device_flips.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        {selectedTimelineCall.transfer_details.device_flips.map((fl, fIdx) => (
                          <div
                            key={fIdx}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 mr-1 ${lightBg} ${text} ${borderLight}`}
                          >
                            <span>{fl.from_device || "Önceki Cihaz"}</span>
                            <span>→</span>
                            <span>{fl.to_device || "Yeni Cihaz"}</span>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Benzersiz Çağrı ID</p>
                  <p className="text-[10px] font-mono font-bold text-slate-550 dark:text-slate-400 mt-0.5 break-all">{selectedTimelineCall.id}</p>
                </div>
              </div>

              {/* Pickup, Voicemail & Transfer Detailed Summary Cards */}
              {(modalPickup || modalTransfer || modalVoicemail) && (
                <div className="flex flex-col gap-2.5">
                  {modalVoicemail && (
                    <div className={"p-3 rounded-2xl border flex flex-col gap-1.5 " + borderLight + " " + lightBg}>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className={"text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 " + text}>
                          <MessageSquare size={13} />
                          Sesli Posta Yönlendirme Detayı
                        </span>
                        <span className={"px-2 py-0.5 rounded-lg text-[9px] font-extrabold text-white " + bg}>
                          Cevapsız → Sesli Posta
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Aranan Abone: <span className={text}>{modalAgent.display}</span> çağrıyı yanıtlamadığı için arayan <span className={text}>Sesli Posta</span> servisine yönlendirildi.
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {selectedTimelineCall.recording_path
                          ? `Bırakılan sesli posta kaydı mevcut (${Number(selectedTimelineCall.voicemail_duration || 0) || 5} sn) — aşağıdaki oynatıcıdan dinleyebilirsiniz.`
                          : "Arayan sesli posta mesajı bırakmadan çağrıyı sonlandırdı."}
                      </p>
                    </div>
                  )}
                  {modalPickup && (
                    <div className="p-3 rounded-2xl border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <PhoneIncoming size={13} />
                          Çağrı Çekme (Pickup) Detayı
                        </span>
                        <span className="px-2 py-0.5 rounded-lg text-[9px] font-extrabold bg-amber-200/70 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                          Cihaz: {modalPickup.deviceSource}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Çalan Dahili: <span className="text-amber-700 dark:text-amber-300">{modalPickup.origCalleeDisplay}</span>
                        {" ➔ "}
                        Pickup ile Çeken: <span className="text-emerald-700 dark:text-emerald-300">{modalPickup.pickerDisplay}</span>
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Yöntem: {modalPickup.pickupMethod}
                      </p>
                    </div>
                  )}

                  {modalTransfer && (
                    <div className={"p-3 rounded-2xl border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className={"text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 " + text}>
                          <PhoneForwarded size={13} />
                          {modalTransfer.typeLabel} Detayı
                        </span>
                        <span className="px-2 py-0.5 rounded-lg text-[9px] font-extrabold bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700">
                          Cihaz: {modalTransfer.deviceSource}
                        </span>
                      </div>
                      {modalTransfer.chain && modalTransfer.chain.length > 0 ? (
                        <div className="flex flex-col gap-1.5">
                          {modalTransfer.chain.map((hop, hIdx) => (
                            <div
                              key={hIdx}
                              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono">
                                  #{hIdx + 1}
                                </span>
                                <span>{hop.from_name ? `${hop.from_name} (${hop.from_ext})` : `Dahili ${hop.from_ext || "-"}`}</span>
                                <span className={text}>➔</span>
                                <span>{hop.to_name ? `${hop.to_name} (${hop.to_ext})` : resolveTargetName(hop.to_ext || "")}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className={"px-2 py-0.5 rounded text-[9px] font-extrabold text-white " + bg}>
                                  {hop.type === "attended" ? "Ön Görüşmeli (Attended)" : "Kör (Blind)"}
                                </span>
                                {hop.device_source && (
                                  <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                                    {hop.device_source}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {modalTransfer.fromDisplay ? `${modalTransfer.fromDisplay} ➔ ` : "Aktarılan Hedef: "}
                          <span className={text}>{modalTransfer.toDisplay}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Görüşme Ses Kayıtları (Tek Birleşik Ana Kayıt + Bölüm & Ara Görüşme Kayıtları) */}
              {modalAudioSegments.length > 0 && (
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className={"h-7 w-7 rounded-xl flex items-center justify-center text-white shrink-0 " + bg}>
                        <Play size={12} />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                          Görüşme Ses Kayıtları {modalAudioSegments.length > 1 ? `(${modalAudioSegments.length} Kayıt)` : ""}
                        </h4>
                        <p className="text-[9px] text-slate-500 dark:text-slate-400 font-semibold">
                          Tek birleşik ana ses kaydı ve transfer / ara görüşme (danışma) kayıtları
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {modalAudioSegments.map((seg, sIdx) => (
                      <div
                        key={seg.id || sIdx}
                        className={`p-3 rounded-xl border flex flex-col gap-2 ${
                          seg.kind === "master"
                            ? `${borderLight} ${lightBg}`
                            : seg.kind === "consult"
                            ? "border-amber-300/70 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/25"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                                seg.kind === "master"
                                  ? `text-white ${bg}`
                                  : seg.kind === "consult"
                                  ? "bg-amber-500 text-white"
                                  : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {seg.kind === "master"
                                ? "Tek Birleşik Kayıt"
                                : seg.kind === "consult"
                                ? "Ara Görüşme"
                                : `Bölüm ${sIdx}`}
                            </span>
                            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                              {seg.label}
                            </span>
                          </div>
                          {seg.participants && (
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                              {seg.participants}
                            </span>
                          )}
                        </div>
                        {seg.kind === "master" && timelineSplitChannels?.available ? (
                          <div className="flex flex-col gap-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/80 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                                {[
                                  { id: "combined", label: "Birleşik" },
                                  { id: "split", label: "Arayan + Aranan Ayrı" },
                                  { id: "rx", label: "Yalnız Arayan" },
                                  { id: "tx", label: "Yalnız Aranan" },
                                ].map((tab) => (
                                  <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setTimelineAudioView(tab.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                                      timelineAudioView === tab.id
                                        ? `text-white shadow-sm ${bg}`
                                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    {tab.label}
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap text-[9.5px] font-bold">
                                {timelineSplitChannels.rx && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md border ${
                                      timelineSplitChannels.rx.has_audio === false
                                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                                    }`}
                                  >
                                    Arayan: {timelineSplitChannels.rx.has_audio === false ? "Sessiz" : "Ses Var"}
                                    {typeof timelineSplitChannels.rx.peak_db === "number" && timelineSplitChannels.rx.peak_db > -90
                                      ? ` (${timelineSplitChannels.rx.peak_db} dB)`
                                      : ""}
                                  </span>
                                )}
                                {timelineSplitChannels.tx && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md border ${
                                      timelineSplitChannels.tx.has_audio === false
                                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                                    }`}
                                  >
                                    Aranan: {timelineSplitChannels.tx.has_audio === false ? "Sessiz" : "Ses Var"}
                                    {typeof timelineSplitChannels.tx.peak_db === "number" && timelineSplitChannels.tx.peak_db > -90
                                      ? ` (${timelineSplitChannels.tx.peak_db} dB)`
                                      : ""}
                                  </span>
                                )}
                              </div>
                            </div>

                            {timelineAudioView === "combined" && (
                              <WaveformAudioPlayer
                                key={`${seg.id || "master"}-combined`}
                                src={`${window.location.protocol}//${backendHost}${seg.recording_path}`}
                                initialDuration={seg.duration_sec || selectedTimelineCall.talk_duration || selectedTimelineCall.duration}
                                size="sm"
                                barCount={28}
                                title={seg.label}
                                className="w-full"
                              />
                            )}

                            {(timelineAudioView === "split" || timelineAudioView === "rx") && timelineSplitChannels.rx && (
                              <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className={"text-[10px] font-extrabold uppercase tracking-wider " + text}>
                                    Arayan Kanalı (RX — Başlatan Taraf)
                                  </span>
                                  <span className="text-[9.5px] font-mono font-bold text-slate-400">
                                    {timelineSplitChannels.rx.has_audio === false ? "Ses Algılanmadı" : "Aktif Ses"}
                                  </span>
                                </div>
                                <WaveformAudioPlayer
                                  key={`${seg.id || "master"}-rx`}
                                  src={`${window.location.protocol}//${backendHost}${timelineSplitChannels.rx.url}`}
                                  initialDuration={timelineSplitChannels.rx.duration_sec || seg.duration_sec || selectedTimelineCall.talk_duration || selectedTimelineCall.duration}
                                  size="sm"
                                  barCount={28}
                                  title="Arayan Kanalı (RX)"
                                  className="w-full"
                                />
                              </div>
                            )}

                            {(timelineAudioView === "split" || timelineAudioView === "tx") && timelineSplitChannels.tx && (
                              <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className={"text-[10px] font-extrabold uppercase tracking-wider " + text}>
                                    Aranan Kanalı (TX — Karşı Taraf)
                                  </span>
                                  <span className="text-[9.5px] font-mono font-bold text-slate-400">
                                    {timelineSplitChannels.tx.has_audio === false ? "Ses Algılanmadı" : "Aktif Ses"}
                                  </span>
                                </div>
                                <WaveformAudioPlayer
                                  key={`${seg.id || "master"}-tx`}
                                  src={`${window.location.protocol}//${backendHost}${timelineSplitChannels.tx.url}`}
                                  initialDuration={timelineSplitChannels.tx.duration_sec || seg.duration_sec || selectedTimelineCall.talk_duration || selectedTimelineCall.duration}
                                  size="sm"
                                  barCount={28}
                                  title="Aranan Kanalı (TX)"
                                  className="w-full"
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            <WaveformAudioPlayer
                              src={`${window.location.protocol}//${backendHost}${seg.recording_path}`}
                              initialDuration={seg.duration_sec || selectedTimelineCall.talk_duration || selectedTimelineCall.duration}
                              size="sm"
                              barCount={28}
                              title={seg.label}
                              className="w-full"
                            />
                            {seg.kind === "master" && timelineSplitChannels && !timelineSplitChannels.available && (
                              <p className="text-[9.5px] text-slate-400 dark:text-slate-500 font-semibold">
                                Arayan / Aranan ayrı ses kanalları v3.5.8 sonrası yapılan yeni çağrılarda otomatik kaydedilir.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Arama Akış Yönetimi — Menü & Basılan Digit (DTMF) Özeti */}
              {modalIvrEvents.length > 0 && (
                <div className={"p-3 rounded-2xl border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                  <div className="flex items-center justify-between">
                    <span className={"text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 " + text}>
                      <GitMerge size={12} />
                      Menü & Tuşlama (DTMF) Bilgisi
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500">
                      {modalIvrEvents.length} Adım
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {modalIvrEvents.map((ev, evIdx) => (
                      <div
                        key={evIdx}
                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 truncate">
                            {ev.workflow_name}
                          </span>
                          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                            {ev.menu_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {ev.outcome === "pressed" ? (
                            <span className={"px-2.5 py-1 rounded-lg text-[11px] font-black text-white shadow-sm " + bg}>
                              Tuş [{ev.digit}] Tuşlandı
                            </span>
                          ) : ev.outcome === "invalid" ? (
                            <span className="px-2 py-1 rounded-lg text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              Hatalı Tuş [{ev.digit || "?"}]
                            </span>
                          ) : ev.outcome === "timeout" ? (
                            <span className="px-2 py-1 rounded-lg text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              Zaman Aşımı (Tuşlama Yok)
                            </span>
                          ) : (
                            <span className="px-2 py-1 rounded-lg text-[10px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                              Menüde Terk (Tuşlama Yok)
                            </span>
                          )}
                          {ev.target_label && ev.outcome === "pressed" && (
                            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              → {ev.target_label}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Görsel Arama Akışı (Geçmiş Çağrı İzi) & Görünüm Seçicisi */}
              {(hasTimelineVisualFlow || timelineCallFlowLoading) && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <GitMerge size={12} className={text} />
                      Arama Akış Yolculuğu
                    </span>
                    <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-slate-700">
                      {[
                        { id: "both", label: "İkisi Birlikte" },
                        { id: "visual", label: "Görsel Akış" },
                        { id: "list", label: "Liste" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeCdrFlowViewMode(opt.id)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer ${
                            cdrFlowViewMode === opt.id
                              ? `${bg} text-white shadow-xs`
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {timelineCallFlowLoading && !hasTimelineVisualFlow && cdrFlowViewMode !== "list" && (
                    <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Geçmiş arama akışı görseli yükleniyor...</span>
                    </div>
                  )}
                  {hasTimelineVisualFlow && cdrFlowViewMode !== "list" && (
                    <LiveCallFlowCanvas
                      workflow={timelineCallFlowData.workflow}
                      trace={timelineCallFlowData.trace}
                      isLive={false}
                      heightClass={cdrFlowViewMode === "visual" ? "h-[460px]" : "h-[340px]"}
                    />
                  )}
                </div>
              )}

              {/* Timeline Container */}
              {(!hasTimelineVisualFlow || cdrFlowViewMode !== "visual") && (
              <div className="flex-1 flex flex-col gap-4 mt-2 pr-1">
                {timelineSteps.map((step, idx) => {
                  const circleColor = "bg-primary text-white";
                  return (
                    <div key={idx} className="flex gap-3 relative">
                      {/* Timeline line connector */}
                      {idx !== timelineSteps.length - 1 && (
                        <div className="absolute left-[13px] top-[24px] bottom-[-20px] w-0.5 bg-slate-100 dark:bg-slate-800"></div>
                      )}
                      
                      {/* Left icon circle */}
                      <div className={`h-7 w-7 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold ${circleColor} shadow-sm z-10 font-mono`}>
                        {idx + 1}
                      </div>

                      {/* Right content box */}
                      <div className="flex-1 flex flex-col gap-0.5">
                        <div className="flex justify-between items-baseline gap-2">
                          <h4 className="font-extrabold text-xs text-slate-800 dark:text-slate-200">{step.title}</h4>
                          <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 font-mono shrink-0">{step.time}</span>
                        </div>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          </div>
          );
        })()}

        {/* Full Transcript Dialogue Popup Modal */}
        {isTranscriptPopupOpen && selectedTranscriptCall && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 bg-purple-50 dark:bg-primary/20 text-primary dark:text-purple-400 rounded-xl flex items-center justify-center shrink-0">
                    <MessageSquare size={16} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 font-bold">Görüşme Metni</h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">Call Transcript Dialogue</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setIsTranscriptPopupOpen(false);
                    setSelectedTranscriptCall(null);
                  }}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Call Summary Panel */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/50 dark:bg-slate-955/20 border border-slate-100 dark:border-slate-850 rounded-2xl">
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Numara</p>
                  <p className="text-xs font-black text-slate-800 dark:text-slate-200 mt-0.5">{getCustomerNumber(selectedTranscriptCall)}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Çağrı Yönü / Durum</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {getCallDirection(selectedTranscriptCall)} | <span className={getCallStatus(selectedTranscriptCall) === "Başarılı" ? "text-primary" : "text-primary"}>{getCallStatus(selectedTranscriptCall)}</span>
                  </p>
                </div>
              </div>

              {/* Dialogue Transcript Turns */}
              <div className="flex-1 overflow-y-auto max-h-[50vh] pr-1 space-y-4">
                {popupLoading ? (
                  <div className="text-center py-12 text-xs text-slate-400 dark:text-slate-500 animate-pulse font-semibold">
                    Yükleniyor...
                  </div>
                ) : popupTranscripts.length === 0 ? (
                  <div className="text-center py-12 text-xs text-slate-400 dark:text-slate-500 font-semibold">
                    Görüşmeye ait transkript bulunmamaktadır.
                  </div>
                ) : (
                  popupTranscripts.map((turn, index) => {
                    const isCustomer = turn.speaker === "customer" || turn.speaker === "user";
                    const isAI = turn.speaker === "ai";
                    const rawStr = String(turn.text || "");
                    const origMatch = rawStr.match(/^(.*?)\n\[\[ORIG:([A-Z-]+)\]\]\s*(.*)$/s);
                    const transMatch = !origMatch ? rawStr.match(/^(.*?)\n\[\[TRANS:([A-Z-]+)\]\]\s*(.*)$/s) : null;
                    const primaryText = origMatch ? origMatch[1].trim() : transMatch ? transMatch[1].trim() : rawStr;
                    const secondaryText = origMatch ? origMatch[3].trim() : transMatch ? transMatch[3].trim() : "";
                    const langBadge = origMatch ? `${origMatch[2]} → TR` : transMatch ? `TR → ${transMatch[2]}` : null;

                    return (
                      <div key={index} className={`flex ${isCustomer ? "justify-start" : "justify-end"} w-full animate-in fade-in slide-in-from-bottom-2 duration-150`}>
                        <div className={`flex flex-col max-w-[85%] ${isCustomer ? "items-start" : "items-end"}`}>
                          <div
                            className={`px-4 py-2.5 rounded-2xl text-xs leading-relaxed border font-semibold shadow-sm ${
                              isCustomer
                                ? "bg-slate-50 dark:bg-slate-955 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-sm"
                                : isAI
                                ? "bg-purple-50 dark:bg-purple-950 border-purple-100 dark:border-purple-900/50 text-purple-800 dark:text-purple-100 rounded-tr-sm"
                                : "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200/80 dark:border-indigo-800/60 text-slate-800 dark:text-slate-100 rounded-tr-sm"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <p className={`font-extrabold text-[9px] tracking-wider uppercase flex items-center gap-1 ${
                                isCustomer
                                  ? "text-amber-600 dark:text-amber-400"
                                  : isAI
                                  ? "text-purple-600 dark:text-purple-400"
                                  : "text-indigo-600 dark:text-indigo-400"
                              }`}>
                                {isAI ? <Bot size={11} /> : <User size={11} />}
                                {isAI ? "YAPAY ZEKA" : isCustomer ? "MÜŞTERİ" : "MÜŞTERİ TEMSİLCİSİ"}
                              </p>
                              {langBadge && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  🌐 {langBadge}
                                </span>
                              )}
                            </div>
                            <p className="whitespace-pre-line font-bold">{primaryText}</p>
                            {secondaryText && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic mt-1 pt-1 border-t border-slate-200/70 dark:border-slate-800/70 leading-snug">
                                "{secondaryText}"
                              </p>
                            )}
                          </div>
                          <span className="text-[8px] text-slate-400 dark:text-slate-500 mt-1 px-2 font-mono">
                            {formatDate(turn.timestamp)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* AI Summary Popup Modal */}
        {isSummaryPopupOpen && selectedTranscriptCall && (
          <div className="fixed inset-0 bg-slate-955/65 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 bg-purple-50 dark:bg-primary/20 text-primary dark:text-purple-400 rounded-xl flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 font-bold">Görüşme Özet Detayı</h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">Call Artificial Intelligence Summary</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setIsSummaryPopupOpen(false);
                    setSelectedTranscriptCall(null);
                  }}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Call Summary Panel */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/50 dark:bg-slate-955/20 border border-slate-100 dark:border-slate-850 rounded-2xl">
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Numara</p>
                  <p className="text-xs font-black text-slate-800 dark:text-slate-200 mt-0.5">{getCustomerNumber(selectedTranscriptCall)}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Çağrı Yönü / Durum</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {getCallDirection(selectedTranscriptCall)} | <span className={getCallStatus(selectedTranscriptCall) === "Başarılı" ? "text-primary" : "text-primary"}>{getCallStatus(selectedTranscriptCall)}</span>
                  </p>
                </div>
              </div>

              {/* Summary Text Area */}
              <div className="p-5 bg-purple-50/40 dark:bg-purple-900/10 border border-purple-100/50 dark:border-purple-900/20 rounded-2xl text-xs text-slate-700 dark:text-purple-300 leading-relaxed font-semibold">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-bold text-primary dark:text-purple-400 text-[10px] uppercase tracking-wider">
                    Müşteri Temsilcisi / Yapay Zeka Özeti:
                  </span>
                  <button
                    type="button"
                    disabled={summaryGenerating}
                    onClick={() => handleGenerateCallSummary(selectedTranscriptCall)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-primary transition disabled:opacity-50 cursor-pointer"
                    title="Özeti Yeniden Oluştur"
                  >
                    <RefreshCw size={11} className={summaryGenerating ? "animate-spin" : ""} />
                    <span>{summaryGenerating ? "Oluşturuluyor..." : "Özeti Yenile"}</span>
                  </button>
                </div>
                <p className="whitespace-pre-line text-[11px] font-medium leading-relaxed">
                  {!isInvalidSummaryText(selectedTranscriptCall.summary)
                    ? selectedTranscriptCall.summary
                    : summaryGenerating
                    ? "Yapay zeka görüşme özeti oluşturuluyor, lütfen bekleyin..."
                    : buildClientFallbackSummary(popupTranscripts) ||
                      (popupLoading
                        ? "Görüşme verileri analiz ediliyor..."
                        : "Bu görüşmeye ait konuşma metni bulunamadığından özet oluşturulamadı.")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* QA Details and Editing Popup Modal */}
        {isQAPopupOpen && selectedQACall && qaModalData && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col gap-4 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 bg-indigo-50 dark:bg-primary/20 text-primary dark:text-indigo-400 rounded-xl flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">Kalite Değerlendirme Analizi</h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">Automated QA & Evaluation Correction</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setIsQAPopupOpen(false);
                    setSelectedQACall(null);
                    setQaModalData(null);
                  }}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Call QA Overview Panel */}
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50/50 dark:bg-slate-955/20 border border-slate-100 dark:border-slate-850 rounded-2xl">
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Arayan / Temsilci</p>
                  <p className="text-xs font-black text-slate-800 dark:text-slate-200 mt-0.5">
                    {getCustomerNumber(selectedQACall)} / {getConversant(selectedQACall)}
                  </p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Tarih / Saat</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {formatDate(selectedQACall.start_time)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Güncel Kalite Puanı</p>
                  <p className="text-sm font-black text-primary dark:text-indigo-400 mt-0.5">
                    {qaModalData.total_score} / 100
                  </p>
                </div>
              </div>

              {/* QA Questions and Toggles List */}
              <div className="flex-1 overflow-y-auto max-h-[45vh] pr-1 space-y-4">
                {qaModalData.breakdown && qaModalData.breakdown.map((rule, idx) => {
                  return (
                    <div key={rule.rule_id || idx} className="p-4 bg-slate-50/30 dark:bg-slate-850/35 border border-slate-100 dark:border-slate-800 rounded-2xl flex flex-col gap-3">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <p className="text-[11px] font-black text-slate-800 dark:text-slate-200 leading-relaxed">
                            {rule.question}
                          </p>
                          <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">
                            Ağırlık: <span className="text-primary font-extrabold">-{rule.penalty || 10} Puan</span>
                          </p>
                        </div>
                        
                        {/* Radio Selection Option */}
                        <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-xl shadow-sm shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const updatedBreakdown = [...qaModalData.breakdown];
                              updatedBreakdown[idx] = {
                                ...rule,
                                satisfied: true
                              };
                              // Recalculate score
                              const totalPenalty = updatedBreakdown.reduce((sum, r) => sum + (r.satisfied ? 0 : (r.penalty || 10)), 0);
                              const newScore = Math.max(0, 100 - totalPenalty);
                              setQaModalData({
                                ...qaModalData,
                                breakdown: updatedBreakdown,
                                total_score: newScore
                              });
                            }}
                            className={`px-3 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                              rule.satisfied
                                ? "bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-400 border border-emerald-100/50"
                                : "text-slate-400 dark:text-slate-500 hover:text-slate-700"
                            }`}
                          >
                            Evet (Uyumlu)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updatedBreakdown = [...qaModalData.breakdown];
                              updatedBreakdown[idx] = {
                                ...rule,
                                satisfied: false
                              };
                              // Recalculate score
                              const totalPenalty = updatedBreakdown.reduce((sum, r) => sum + (r.satisfied ? 0 : (r.penalty || 10)), 0);
                              const newScore = Math.max(0, 100 - totalPenalty);
                              setQaModalData({
                                ...qaModalData,
                                breakdown: updatedBreakdown,
                                total_score: newScore
                              });
                            }}
                            className={`px-3 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                              !rule.satisfied
                                ? "bg-rose-50 dark:bg-rose-950/20 text-primary dark:text-rose-500 border border-rose-100/50"
                                : "text-slate-400 dark:text-slate-500 hover:text-slate-700"
                            }`}
                          >
                            Hayır (Uyumsuz)
                          </button>
                        </div>
                      </div>

                      {/* Discompliance Reason Text Area */}
                      {!rule.satisfied && (
                        <div className="animate-in slide-in-from-top-2 duration-200">
                          <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">
                            Uyumsuzluk Nedeni / Açıklama
                          </label>
                          <textarea
                            value={rule.reason || ""}
                            onChange={(e) => {
                              const updatedBreakdown = [...qaModalData.breakdown];
                              updatedBreakdown[idx] = {
                                ...rule,
                                reason: e.target.value
                              };
                              setQaModalData({
                                ...qaModalData,
                                breakdown: updatedBreakdown
                              });
                            }}
                            placeholder="Uyumsuzluk nedenini buraya detaylandırın..."
                            className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition"
                            rows={2}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Coaching Feedback Input */}
              <div>
                <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1.5">
                  Yapıcı Koçluk Tavsiyesi / Notlar
                </label>
                <textarea
                  value={qaModalData.coaching_report || ""}
                  onChange={(e) => {
                    setQaModalData({
                      ...qaModalData,
                      coaching_report: e.target.value
                    });
                  }}
                  placeholder="Müşteri temsilcisi gelişimi için yapıcı tavsiyelerinizi girin..."
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-955/20 text-slate-800 dark:text-slate-105 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition"
                  rows={2}
                />
              </div>

              {/* Action Buttons */}
              {qaSaveError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 text-[11px] font-bold">
                  {qaSaveError}
                </div>
              )}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => {
                    setQaSaveError("");
                    setIsQAPopupOpen(false);
                    setSelectedQACall(null);
                    setQaModalData(null);
                  }}
                  className="px-4 py-2 font-bold rounded-xl transition cursor-pointer bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20"
                >Vazgeç</button>
                <button
                  onClick={async () => {
                    setQaSaveError("");
                    try {
                      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
                      const res = await fetch(`${protocol}//${backendHost}/api/calls/${selectedQACall.id}/qa`, {
                        method: "PUT",
                        headers: {
                          "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                          qa_score: qaModalData.total_score,
                          qa_report: JSON.stringify(qaModalData)
                        })
                      });
                      
                      if (res.ok) {
                        // Update local calls list immediately
                        setCalls(prev => prev.map(c => {
                          if (c.id === selectedQACall.id) {
                            return {
                              ...c,
                              qa_score: qaModalData.total_score,
                              qa_report: JSON.stringify(qaModalData)
                            };
                          }
                          return c;
                        }));
                        
                        setIsQAPopupOpen(false);
                        setSelectedQACall(null);
                        setQaModalData(null);
                      } else {
                        setQaSaveError("Kalite değerlendirmesi kaydedilirken hata oluştu.");
                      }
                    } catch (err) {
                      console.error("Save QA error: ", err);
                      setQaSaveError("Bağlantı hatası sebebiyle kalite değerlendirmesi kaydedilemedi.");
                    }
                  }}
                  className="px-4 py-2 bg-primary hover:bg-primary/90 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm hover:shadow active:scale-98"
                >
                  Değerlendirmeyi Kaydet
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Representative Notes & Topic Editing Popup Modal */}
        {isNotesPopupOpen && selectedNotesCall && (
          <div className="fixed inset-0 bg-slate-955/65 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-md max-h-[85vh] flex flex-col gap-4 animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 bg-purple-50 dark:bg-primary/20 text-primary dark:text-purple-400 rounded-xl flex items-center justify-center shrink-0">
                    <Clipboard size={16} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">Temsilci Notu ve Konusu</h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">Representative Note & Subject Correction</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setIsNotesPopupOpen(false);
                    setSelectedNotesCall(null);
                  }}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Call Summary Panel */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/50 dark:bg-slate-955/20 border border-slate-100 dark:border-slate-850 rounded-2xl">
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Numara</p>
                  <p className="text-xs font-black text-slate-800 dark:text-slate-200 mt-0.5">{getCustomerNumber(selectedNotesCall)}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Çağrı ID</p>
                  <p className="text-xs font-mono text-slate-700 dark:text-slate-200 mt-0.5 select-all">{selectedNotesCall.id}</p>
                </div>
              </div>

              {/* Topic Selection */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Görüşme Konusu (Kategori)</label>
                <select
                  value={notesModalTopic}
                  onChange={(e) => setNotesModalTopic(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-850 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 font-bold transition"
                >
                  <option value="">Seçilmedi</option>
                  <option value="Destek">Destek</option>
                  <option value="Satış">Satış</option>
                  <option value="Bilgi Talebi">Bilgi Talebi</option>
                  <option value="Şikayet">Şikayet</option>
                  <option value="Ödeme">Ödeme</option>
                  <option value="Diğer">Diğer</option>
                </select>
                
                {notesModalTopic === "Diğer" && (
                  <input
                    type="text"
                    placeholder="Lütfen özel bir konu başlığı yazın..."
                    className="w-full text-xs p-2.5 mt-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500 font-semibold animate-in slide-in-from-top-2 duration-150"
                    onChange={(e) => setNotesModalTopic(e.target.value)}
                  />
                )}
              </div>

              {/* Note Text Area */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Temsilci Notu</label>
                <textarea
                  value={notesModalText}
                  onChange={(e) => setNotesModalText(e.target.value)}
                  placeholder="Görüşme detaylarını buraya not alın..."
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-955/20 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500 transition leading-relaxed font-medium"
                  rows={4}
                />
              </div>

              {/* Action Buttons */}
              {notesSaveError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 text-[11px] font-bold">
                  {notesSaveError}
                </div>
              )}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => {
                    setNotesSaveError("");
                    setIsNotesPopupOpen(false);
                    setSelectedNotesCall(null);
                  }}
                  className="px-4 py-2 font-bold rounded-xl transition cursor-pointer bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20"
                >Vazgeç</button>
                <button
                  onClick={async () => {
                    setNotesSaveError("");
                    try {
                      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
                      const res = await fetch(`${protocol}//${backendHost}/api/calls/${selectedNotesCall.id}/notes`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ topic: notesModalTopic, notes: notesModalText })
                      });
                      
                      if (res.ok) {
                        // Update local calls state
                        setCalls((prev) =>
                          prev.map((c) =>
                            c.id === selectedNotesCall.id
                              ? { ...c, agent_topic: notesModalTopic, agent_notes: notesModalText }
                              : c
                          )
                        );
                        setIsNotesPopupOpen(false);
                        setSelectedNotesCall(null);
                      } else {
                        setNotesSaveError("Not kaydedilirken hata oluştu.");
                      }
                    } catch (err) {
                      console.error("Save Notes error: ", err);
                      setNotesSaveError("Bağlantı hatası sebebiyle not kaydedilemedi.");
                    }
                  }}
                  className="px-4 py-2 bg-primary hover:bg-primary/90 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm hover:shadow active:scale-98"
                >
                  Notu Kaydet
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Popup (Popup/Modal Filter Options) */}
        {isFilterOpen && (
          <div className="fixed inset-0 bg-slate-955/65 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
            <div className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-850 rounded-3xl p-6 shadow-2xl w-full ${viewMode === "roi" || viewMode === "efficiency" || viewMode === "ceo-summary" || viewMode === "wordcloud" ? "max-w-lg" : "max-w-2xl"} max-h-[90vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200`}>
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-105 dark:border-slate-800">
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Filter size={16} className="text-primary" />
                  <span>Detaylı Filtreleme</span>
                </h3>
                <button 
                  onClick={() => setIsFilterOpen(false)}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modal Body */}
              <div className={viewMode === "queue" || viewMode === "perf" || viewMode === "sentiment-heat" || viewMode === "wordcloud" || viewMode === "fcr" || viewMode === "roi" || viewMode === "efficiency" || viewMode === "ceo-summary" || viewMode === "missed" || viewMode === "timeline" || viewMode === "traffic" || viewMode === "trunk" || viewMode === "did" || viewMode === "trunk-minutes" || viewMode === "invalid-calls" || viewMode === "ivr-drop" || viewMode === "friction" || viewMode === "compliance" || viewMode === "silence" ? "flex flex-col gap-4" : "grid grid-cols-2 gap-4"}>
                {/* Unified Date & Time Range across all reports */}
                <div
                  className={
                    viewMode === "queue" ||
                    viewMode === "perf" ||
                    viewMode === "sentiment-heat" ||
                    viewMode === "wordcloud" ||
                    viewMode === "fcr" ||
                    viewMode === "roi" ||
                    viewMode === "efficiency" ||
                    viewMode === "ceo-summary" ||
                    viewMode === "missed" ||
                    viewMode === "timeline" ||
                    viewMode === "traffic" ||
                    viewMode === "trunk" ||
                    viewMode === "did" ||
                    viewMode === "trunk-minutes" ||
                    viewMode === "invalid-calls" ||
                    viewMode === "ivr-drop" ||
                    viewMode === "friction" ||
                    viewMode === "compliance" ||
                    viewMode === "silence"
                      ? "grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/50 dark:bg-slate-955/20 p-3 rounded-2xl border border-slate-100 dark:border-slate-800/50"
                      : "col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/50 dark:bg-slate-955/20 p-3 rounded-2xl border border-slate-100 dark:border-slate-800/50"
                  }
                >
                  <DateTimePickerInput
                    label="Başlangıç Tarihi & Saati"
                    dateValue={filterStartDate}
                    timeValue={filterStartTime}
                    defaultTime="00:00"
                    presets={reportDatePresets}
                    onDateChange={(newDate) => {
                      setFilterStartDate(newDate);
                      if (filterEndDate && newDate > filterEndDate) {
                        setFilterEndDate(newDate);
                      }
                    }}
                    onTimeChange={setFilterStartTime}
                  />
                  <DateTimePickerInput
                    label="Bitiş Tarihi & Saati"
                    dateValue={filterEndDate}
                    timeValue={filterEndTime}
                    defaultTime="23:59"
                    presets={reportDatePresets}
                    onDateChange={(newDate) => {
                      setFilterEndDate(newDate);
                      if (filterStartDate && newDate < filterStartDate) {
                        setFilterStartDate(newDate);
                      }
                    }}
                    onTimeChange={setFilterEndTime}
                  />
                </div>

                {viewMode === "queue" || viewMode === "perf" ? (
                  <>
                    <div className={`p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border ${borderLight} space-y-3`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                            {viewMode === "perf" ? "Temsilci Hizmet Seviyesi (SL) Filtresi" : "Hizmet Seviyesi (SL) Filtresi"}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Varsayılan SL 20 (≤20 sn). SL 5 ile SL 600 saniye arasında istediğiniz eşiği seçebilirsiniz.
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${lightBg} ${text} border ${borderLight}`}>
                          SL {filterQueueSlaSeconds} (≤{filterQueueSlaSeconds} sn)
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="relative flex items-center w-40 shrink-0">
                          <span className="absolute left-3 text-xs font-extrabold text-slate-400 select-none">SL</span>
                          <input
                            type="number"
                            min={5}
                            max={600}
                            step={5}
                            value={filterQueueSlaSeconds}
                            onChange={(e) => {
                              const raw = parseInt(e.target.value, 10);
                              if (Number.isNaN(raw)) return;
                              setFilterQueueSlaSeconds(Math.min(600, Math.max(5, raw)));
                            }}
                            onBlur={(e) => {
                              const raw = parseInt(e.target.value, 10);
                              setFilterQueueSlaSeconds(Number.isNaN(raw) ? 20 : Math.min(600, Math.max(5, raw)));
                            }}
                            className={`w-full pl-9 pr-9 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-extrabold focus:outline-none focus:ring-2 ${ring}`}
                          />
                          <span className="absolute right-3 text-[11px] font-bold text-slate-400 select-none">sn</span>
                        </div>

                        <input
                          type="range"
                          min={5}
                          max={600}
                          step={5}
                          value={filterQueueSlaSeconds}
                          onChange={(e) => setFilterQueueSlaSeconds(Math.min(600, Math.max(5, Number(e.target.value) || 20)))}
                          className="flex-1 accent-primary cursor-pointer"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[5, 10, 15, 20, 30, 60, 120, 300, 600].map((sec) => {
                          const active = Number(filterQueueSlaSeconds) === sec;
                          return (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => setFilterQueueSlaSeconds(sec)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer border ${
                                active
                                  ? `${bg} text-white border-transparent shadow-sm`
                                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                              }`}
                            >
                              SL {sec}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {viewMode === "queue" ? (
                      <DualListBox 
                        title="Kuyruklar"
                        availableItems={filterQueuesAvailable}
                        selectedIds={filterQueuesSelected}
                        onChangeSelectedIds={setFilterQueuesSelected}
                        columns={["Kuyruk ID", "Kuyruk İsmi"]}
                        bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                        renderRow={(item) => (
                          <>
                            <td className="p-2 text-slate-600 dark:text-slate-400 font-mono text-xs">{item.extension || item.id}</td>
                            <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                          </>
                        )}
                      />
                    ) : (
                      <DualListBox 
                        title="Kullanıcılar"
                        availableItems={uniqueConversants.map(c => ({ id: c, name: c }))}
                        selectedIds={filterAgentsSelected}
                        onChangeSelectedIds={setFilterAgentsSelected}
                        columns={["İsim"]}
                        bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                        renderRow={(item) => (
                          <>
                            <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                          </>
                        )}
                      />
                    )}
                  </>
                ) : viewMode === "timeline" ? (
                  <DualListBox 
                    title="Kullanıcılar"
                    availableItems={uniqueConversants.map(c => ({ id: c, name: c }))}
                    selectedIds={filterAgentsSelected}
                    onChangeSelectedIds={setFilterAgentsSelected}
                    columns={["İsim"]}
                    bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                    renderRow={(item) => (
                      <>
                        <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                      </>
                    )}
                  />
                ) : viewMode === "sentiment-heat" ? (
                  <>
                    <DualListBox 
                      title="Kullanıcılar"
                      availableItems={uniqueConversants.map(c => ({ id: c, name: c }))}
                      selectedIds={filterAgentsSelected}
                      onChangeSelectedIds={setFilterAgentsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <DualListBox 
                      title="Duygu Durumu"
                      availableItems={SENTIMENT_HEAT_FILTER_ITEMS}
                      selectedIds={filterSentimentsSelected}
                      onChangeSelectedIds={setFilterSentimentsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                  </>
                ) : viewMode === "wordcloud" ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                        Anahtar Kelime Filtresi
                      </label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                        <input
                          type="text"
                          placeholder="Anahtar kelime yazın (örn. iptal, fatura, sipariş...)"
                          value={filterWordcloudKeyword}
                          onChange={(e) => setFilterWordcloudKeyword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              fetchCalls(true);
                              setIsFilterOpen(false);
                            }
                          }}
                          className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl pl-9 pr-8 py-2 text-xs focus:outline-none focus:border-primary font-semibold"
                        />
                        {filterWordcloudKeyword && (
                          <button
                            type="button"
                            onClick={() => setFilterWordcloudKeyword("")}
                            title="Anahtar kelimeyi temizle"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        Birden fazla anahtar kelimeyi virgülle ayırarak filtreleyebilirsiniz. Boş bırakıldığında tüm kelimeler gösterilir.
                      </span>
                    </div>
                  </>
                ) : viewMode === "fcr" ? (
                  <>
                    <DualListBox 
                      title="Kullanıcılar"
                      availableItems={uniqueConversants.map(c => ({ id: c, name: c }))}
                      selectedIds={filterAgentsSelected}
                      onChangeSelectedIds={setFilterAgentsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <DualListBox 
                      title="FCR Durumu"
                      availableItems={FCR_STATUS_FILTER_ITEMS}
                      selectedIds={filterFcrStatusesSelected}
                      onChangeSelectedIds={setFilterFcrStatusesSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <DualListBox 
                      title="Duygu Durumu"
                      availableItems={FCR_SENTIMENT_FILTER_ITEMS}
                      selectedIds={filterFcrSentimentsSelected}
                      onChangeSelectedIds={setFilterFcrSentimentsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Numara Ara</label>
                      <input
                        type="text"
                        placeholder="örn. 0532..."
                        value={filterCallerNumber}
                        onChange={(e) => setFilterCallerNumber(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            fetchCalls(true);
                            setIsFilterOpen(false);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                      />
                    </div>
                  </>
                ) : viewMode === "roi" || viewMode === "efficiency" || viewMode === "ceo-summary" ? null : viewMode === "missed" ? (
                  <>
                    <DualListBox 
                      title="Kuyruklar"
                      availableItems={missedQueueFilterItems}
                      selectedIds={filterMissedQueuesSelected}
                      onChangeSelectedIds={setFilterMissedQueuesSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <DualListBox 
                      title="Geri Dönüş Durumu"
                      availableItems={MISSED_CALLBACK_FILTER_ITEMS}
                      selectedIds={filterMissedCallbackSelected}
                      onChangeSelectedIds={setFilterMissedCallbackSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Numara Ara</label>
                      <input
                        type="text"
                        placeholder="örn. 0532..."
                        value={filterCallerNumber}
                        onChange={(e) => setFilterCallerNumber(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            fetchCalls(true);
                            setIsFilterOpen(false);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                      />
                    </div>
                  </>
                ) : viewMode === "traffic" ? (
                  <>
                    {/* Call Direction */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Yön</label>
                      <select
                        value={filterDirection}
                        onChange={(e) => setFilterDirection(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-bold"
                      >
                        <option value="All">Tümü (Yön)</option>
                        {uniqueDirections.map((dir) => (
                          <option key={dir} value={dir}>{dir}</option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : viewMode === "trunk" ? (
                  <DualListBox 
                    title="Dış Hatlar (Trunk)"
                    availableItems={trunkFilterItems}
                    selectedIds={filterTrunksSelected}
                    onChangeSelectedIds={setFilterTrunksSelected}
                    columns={["İsim"]}
                    bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                    renderRow={(item) => (
                      <>
                        <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                      </>
                    )}
                  />
                ) : viewMode === "ivr-drop" ? (
                  <div className="flex flex-col gap-3">
                    <DualListBox 
                      title="Arama Akış Yönetimi"
                      availableItems={ivrWorkflowFilterItems}
                      selectedIds={filterIvrWorkflowsSelected}
                      onChangeSelectedIds={setFilterIvrWorkflowsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />

                    {ivrMenuFilterItems.length > 0 && (
                      <DualListBox 
                        title="Menü Düğümleri (Arama Akışı Menüsü)"
                        availableItems={ivrMenuFilterItems}
                        selectedIds={filterIvrMenusSelected}
                        onChangeSelectedIds={setFilterIvrMenusSelected}
                        columns={["Akış › Menü Adı"]}
                        bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                        renderRow={(item) => (
                          <>
                            <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                          </>
                        )}
                      />
                    )}

                    {/* Digit (Tuş) & Sonuç Seçimi */}
                    <div className="flex flex-col gap-2 bg-slate-50/50 dark:bg-slate-955/20 p-3 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          Tuşlanan Digit (Tuş) & Menü Sonucu
                        </label>
                        {filterIvrDigitsSelected.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFilterIvrDigitsSelected([])}
                            className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                          >
                            Seçimi Temizle ({filterIvrDigitsSelected.length})
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFilterIvrDigitsSelected([])}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                            filterIvrDigitsSelected.length === 0
                              ? `${bg} text-white ${border} shadow-sm`
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary"
                          }`}
                        >
                          Tümü
                        </button>
                        {IVR_DIGIT_FILTER_OPTIONS.map((opt) => {
                          const active = filterIvrDigitsSelected.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setFilterIvrDigitsSelected((prev) =>
                                  prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id]
                                );
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                                active
                                  ? `${bg} text-white ${border} shadow-sm`
                                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Arayan / DID Numara Ara */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                        Arayan Numara veya DID Ara
                      </label>
                      <input
                        type="text"
                        placeholder="Örn: 0532... veya 0850..."
                        value={filterIvrCaller}
                        onChange={(e) => setFilterIvrCaller(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                      />
                    </div>
                  </div>
                ) : viewMode === "friction" ? (
                  <>
                    <DualListBox 
                      title="Çile Nedenleri (Kök Neden)"
                      availableItems={FRICTION_DRIVER_FILTER_ITEMS}
                      selectedIds={filterFrictionDriversSelected}
                      onChangeSelectedIds={setFilterFrictionDriversSelected}
                      columns={["Kök Neden"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">
                            <span className="inline-flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                              {item.name}
                            </span>
                          </td>
                        </>
                      )}
                    />
                    <DualListBox 
                      title="Duygu Durumu"
                      availableItems={FRICTION_SENTIMENT_FILTER_ITEMS}
                      selectedIds={filterFrictionSentimentsSelected}
                      onChangeSelectedIds={setFilterFrictionSentimentsSelected}
                      columns={["Duygu Durumu"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">
                            <span className="inline-flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                              {item.name}
                            </span>
                          </td>
                        </>
                      )}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Numara Ara</label>
                      <input
                        type="text"
                        placeholder="örn. 0532..."
                        value={filterCallerNumber}
                        onChange={(e) => setFilterCallerNumber(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            fetchCalls(true);
                            setIsFilterOpen(false);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                      />
                    </div>
                  </>
                ) : viewMode === "compliance" ? (
                  <>
                    <DualListBox
                      title="Kullanıcılar / Temsilciler"
                      availableItems={uniqueConversants.map((c) => ({ id: c, name: c }))}
                      selectedIds={filterAgentsSelected}
                      onChangeSelectedIds={setFilterAgentsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <DualListBox
                      title="Uyum / İhlal Seviyesi"
                      availableItems={COMPLIANCE_LEVEL_FILTER_ITEMS}
                      selectedIds={filterComplianceLevelsSelected}
                      onChangeSelectedIds={setFilterComplianceLevelsSelected}
                      columns={["Seviye"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">
                            <span className="inline-flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                              {item.name}
                            </span>
                          </td>
                        </>
                      )}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Numara Ara</label>
                      <input
                        type="text"
                        placeholder="örn. 0532..."
                        value={filterCallerNumber}
                        onChange={(e) => setFilterCallerNumber(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            fetchCalls(true);
                            setIsFilterOpen(false);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                      />
                    </div>
                  </>
                ) : viewMode === "silence" ? (
                  <>
                    <DualListBox
                      title="Kullanıcılar / Temsilciler"
                      availableItems={uniqueConversants.map((c) => ({ id: c, name: c }))}
                      selectedIds={filterAgentsSelected}
                      onChangeSelectedIds={setFilterAgentsSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <DualListBox
                      title="Ana Sorun / Durum"
                      availableItems={SILENCE_ISSUE_FILTER_ITEMS}
                      selectedIds={filterSilenceIssuesSelected}
                      onChangeSelectedIds={setFilterSilenceIssuesSelected}
                      columns={["Sorun Tipi"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">
                            <span className="inline-flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                              {item.name}
                            </span>
                          </td>
                        </>
                      )}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Min. Sessizlik (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          placeholder="örn. 20"
                          value={filterSilenceMinPct}
                          onChange={(e) => setFilterSilenceMinPct(e.target.value)}
                          className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Min. Çakışma Sayısı</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="örn. 3"
                          value={filterSilenceMinInterrupts}
                          onChange={(e) => setFilterSilenceMinInterrupts(e.target.value)}
                          className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Numara Ara</label>
                        <input
                          type="text"
                          placeholder="örn. 0532..."
                          value={filterCallerNumber}
                          onChange={(e) => setFilterCallerNumber(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              fetchCalls(true);
                              setIsFilterOpen(false);
                            }
                          }}
                          className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                        />
                      </div>
                    </div>
                  </>
                ) : viewMode === "did" ? (
                  <>
                    <DualListBox
                      title="DID Numaraları"
                      availableItems={didFilterItems}
                      selectedIds={filterDidNumbersSelected}
                      onChangeSelectedIds={setFilterDidNumbersSelected}
                      columns={["DID Numarası", "Hat / Kaynak"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-mono font-bold text-xs">{item.didNumber}</td>
                          <td className="p-2 text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-[160px]">{item.source || "-"}</td>
                        </>
                      )}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Trafik Durumu</label>
                      <select
                        value={filterDidTrafficStatus}
                        onChange={(e) => setFilterDidTrafficStatus(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-bold"
                      >
                        <option value="all">Tümü (Tüm Tanımlı Numaralar)</option>
                        <option value="active">Aktif Numaralar (Gelen Çağrı Alanlar)</option>
                        <option value="no_inbound">Gelen Çağrı Almayanlar (0 Gelen Çağrı)</option>
                        <option value="idle">Hiç Trafik Olmayanlar (0 Gelen &amp; 0 Giden)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50/50 dark:bg-slate-955/20 p-3 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Min Gelen Adet</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={filterDidMinInbound}
                          onChange={(e) => setFilterDidMinInbound(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Max Gelen Adet</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Sınırsız"
                          value={filterDidMaxInbound}
                          onChange={(e) => setFilterDidMaxInbound(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Min Giden Adet</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={filterDidMinOutbound}
                          onChange={(e) => setFilterDidMinOutbound(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Max Giden Adet</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Sınırsız"
                          value={filterDidMaxOutbound}
                          onChange={(e) => setFilterDidMaxOutbound(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Min Gelen Süre (dk)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="0 dk"
                          value={filterDidMinInDur}
                          onChange={(e) => setFilterDidMinInDur(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Max Gelen Süre (dk)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="Sınırsız"
                          value={filterDidMaxInDur}
                          onChange={(e) => setFilterDidMaxInDur(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Min Giden Süre (dk)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="0 dk"
                          value={filterDidMinOutDur}
                          onChange={(e) => setFilterDidMinOutDur(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Max Giden Süre (dk)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="Sınırsız"
                          value={filterDidMaxOutDur}
                          onChange={(e) => setFilterDidMaxOutDur(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  </>
                ) : viewMode === "trunk-minutes" ? (
                  <>
                    <DualListBox
                      title="Dış Hatlar (SIP Trunk)"
                      availableItems={trunkFilterItems}
                      selectedIds={filterTrunksSelected}
                      onChangeSelectedIds={setFilterTrunksSelected}
                      columns={["İsim"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Paket Kullanım Durumu</label>
                      <select
                        value={filterTrunkPackageStatus}
                        onChange={(e) => setFilterTrunkPackageStatus(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary font-bold"
                      >
                        <option value="all">Tümü (Tüm Dış Hatlar)</option>
                        <option value="defined">Aylık Dakika Paketi Tanımlı Hatlar</option>
                        <option value="warning">Kritik Doluluk / Aşım Riski (%80 ve üzeri)</option>
                        <option value="exceeded">Paketi Aşan Hatlar (%100 ve üzeri)</option>
                      </select>
                    </div>
                  </>
                ) : viewMode === "invalid-calls" ? (
                  <div className="flex flex-col gap-3">
                    <DualListBox
                      title="Kullanıcılar / Dahililer"
                      availableItems={invalidUserFilterItems}
                      selectedIds={filterInvalidUsersSelected}
                      onChangeSelectedIds={setFilterInvalidUsersSelected}
                      columns={["Dahili", "Kullanıcı"]}
                      bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                      renderRow={(item) => (
                        <>
                          <td className="p-2 font-mono text-slate-600 dark:text-slate-400">{item.extension}</td>
                          <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                        </>
                      )}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                          Hata Kategorisi
                        </label>
                        <select
                          value={filterInvalidCategory}
                          onChange={(e) => setFilterInvalidCategory(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-primary font-bold"
                        >
                          <option value="all">Tümü (Tüm Hatalı &amp; Eşleşmeyen Çağrılar)</option>
                          <option value="invalid_extension">Tanımsız Dahili Aramaları</option>
                          <option value="invalid_dialplan">Arama Planı / Tuşlama Hatası</option>
                          <option value="unmapped_did">Tanımsız Gelen DID Çağrıları</option>
                          <option value="unauthorized">Yetkisiz Arama &amp; Güvenlik Engelleri</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                          Çağrı Yönü
                        </label>
                        <select
                          value={filterInvalidDirection}
                          onChange={(e) => setFilterInvalidDirection(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-primary font-bold"
                        >
                          <option value="all">Tümü (Dahili, Giden, Gelen)</option>
                          <option value="internal">Dahili (İç Hat Aramaları)</option>
                          <option value="outbound">Giden (Dış Hat Aramaları)</option>
                          <option value="inbound">Gelen (Dış Hat / DID Aramaları)</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                        Numara / Dahili / DID veya Hata Sebebi Ara
                      </label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                        <input
                          type="text"
                          placeholder="Örn: 1099, 0850..., Tanımsız DID, Yetkisiz..."
                          value={filterInvalidSearch}
                          onChange={(e) => setFilterInvalidSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              fetchCalls(true);
                              setIsFilterOpen(false);
                            }
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl pl-9 pr-8 py-2 text-xs focus:outline-none focus:border-primary font-semibold"
                        />
                        {filterInvalidSearch && (
                          <button
                            type="button"
                            onClick={() => setFilterInvalidSearch("")}
                            title="Aramayı temizle"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Call Direction */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Yön</label>
                      <select
                        value={filterDirection}
                        onChange={(e) => setFilterDirection(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-purple-500 font-bold"
                      >
                        <option value="All">Tümü (Yön)</option>
                        {uniqueDirections.map(dir => (
                          <option key={dir} value={dir}>{dir}</option>
                        ))}
                      </select>
                    </div>

                    {/* Call Status */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Çağrı Durumu</label>
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-850 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-purple-500 font-bold"
                      >
                        <option value="All">Tümü (Durum)</option>
                        {uniqueStatuses.map(status => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                    </div>

                    {/* Conversant / Users & AI Agents */}
                    <div className="col-span-2">
                      <DualListBox 
                        title="Kullanıcılar"
                        availableItems={uniqueConversants.map(c => ({ id: c, name: c }))}
                        selectedIds={filterAgentsSelected}
                        onChangeSelectedIds={setFilterAgentsSelected}
                        columns={["İsim"]}
                        bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                        renderRow={(item) => (
                          <>
                            <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                          </>
                        )}
                      />
                    </div>

                    {/* Multi-Select Sentiment Filter (Only for Duygu Analizleri Report) */}
                    {viewMode === "sentiment" && (
                      <div className="col-span-2">
                        <DualListBox
                          title="Duygu Durumları"
                          availableItems={SENTIMENT_REPORT_FILTER_ITEMS}
                          selectedIds={filterSentimentReportSelected}
                          onChangeSelectedIds={setFilterSentimentReportSelected}
                          columns={["Duygu Durumu"]}
                          bg={bg} hover={hover} text={text} border={border} lightBg={lightBg} ring={ring} borderLight={borderLight}
                          renderRow={(item) => (
                            <>
                              <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">
                                <span className="inline-flex items-center gap-2">
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                                  {item.name}
                                </span>
                              </td>
                            </>
                          )}
                        />
                      </div>
                    )}

                    {/* Caller Number and Call ID side by side */}
                    <div className="col-span-2 grid grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Numara Ara</label>
                        <input
                          type="text"
                          placeholder="örn. 0532..."
                          value={filterCallerNumber}
                          onChange={(e) => setFilterCallerNumber(e.target.value)}
                          className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-purple-500 font-semibold"
                        />
                      </div>
                      
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">Çağrı ID</label>
                        <input
                          type="text"
                          placeholder="ID Ara..."
                          value={filterCallId}
                          onChange={(e) => setFilterCallId(e.target.value)}
                          className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 font-semibold"
                        />
                      </div>
                    </div>

                    {/* Intent Rules & Saved Keywords Section (For Niyet Raporu) */}
                    {viewMode === "intent" && (
                      <div className="col-span-2 flex flex-col gap-3 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles size={15} className="text-primary" />
                            <div>
                              <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                Niyet Grupları & Anahtar Kelimeler (Kalıcı Kayıt)
                              </h4>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Satış, yardım masası veya özel süreçler için anahtar kelimeleri girip kaydedin.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {intentRulesSavedBadge && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800/50">
                                <Check size={12} /> Kaydedildi
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={handleOpenNewIntentRuleForm}
                              title="Yeni Niyet Kuralı ve Anahtar Kelime Ekle"
                              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition cursor-pointer shadow-sm"
                            >
                              <Plus size={16} />
                            </button>
                          </div>
                        </div>

                        {/* Quick Keyword Input + Save as Rule */}
                        <div className="flex flex-col gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                          <label className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            Hızlı Anahtar Kelime Girişi (Virgülle Ayırarak Yazın)
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder="Örn: satın almak, sipariş, fiyat, arıza, şifre, iptal..."
                              value={intentQuickKeywords}
                              onChange={(e) => setIntentQuickKeywords(e.target.value)}
                              className="flex-1 min-w-[200px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-primary font-semibold"
                            />
                            {intentQuickKeywords.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingIntentRuleId(null);
                                  setIntentRuleName(intentQuickRuleName || "Özel Niyet Kuralı");
                                  setIntentRuleCategory(intentQuickCategory || "Satış");
                                  setIntentRuleKeywords(intentQuickKeywords);
                                  setIntentRuleScope("customer");
                                  setIntentRuleColor("emerald");
                                  setIsIntentRuleFormOpen(true);
                                }}
                                className={"inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white text-[11px] font-bold shadow-sm transition cursor-pointer " + bg + " " + hover}
                              >
                                <Save size={12} />
                                <span>Kalıcı Olarak Kaydet</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Add / Edit Rule Form */}
                        {isIntentRuleFormOpen && (
                          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-primary/40 flex flex-col gap-3 animate-in fade-in duration-150">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                {editingIntentRuleId ? "Niyet Kuralını Düzenle" : "Yeni Niyet Kuralı Oluştur & Kaydet"}
                              </span>
                              <button
                                type="button"
                                onClick={() => setIsIntentRuleFormOpen(false)}
                                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                              >
                                <X size={16} />
                              </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Niyet Başlığı</label>
                                <input
                                  type="text"
                                  placeholder="Örn: Satış Olumlu / Sipariş"
                                  value={intentRuleName}
                                  onChange={(e) => setIntentRuleName(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Kategori</label>
                                <select
                                  value={intentRuleCategory}
                                  onChange={(e) => setIntentRuleCategory(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <option value="Satış">Satış</option>
                                  <option value="Yardım Masası">Yardım Masası / Teknik Destek</option>
                                  <option value="Şikayet / İptal">Şikayet / İptal / İade</option>
                                  <option value="Fatura / Ödeme">Fatura / Ödeme</option>
                                  <option value="Bilgi Talebi">Bilgi & Randevu Talebi</option>
                                  <option value="Genel">Genel İşlemler</option>
                                </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Arama Kapsamı</label>
                                <select
                                  value={intentRuleScope}
                                  onChange={(e) => setIntentRuleScope(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <option value="customer">Müşteri İfadeleri (Öncelikli)</option>
                                  <option value="all">Tüm Görüşme Metni (Müşteri + Temsilci)</option>
                                </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Etiket Rengi</label>
                                <select
                                  value={intentRuleColor}
                                  onChange={(e) => setIntentRuleColor(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <option value="emerald">Yeşil (Olumlu / Satış / Çözüm)</option>
                                  <option value="blue">Mavi (Fiyat / Bilgi / Sorgu)</option>
                                  <option value="amber">Turuncu (Yardım Masası / Destek)</option>
                                  <option value="rose">Kırmızı (İptal / Şikayet / Risk)</option>
                                  <option value="purple">Mor (Özel Süreç)</option>
                                </select>
                              </div>
                              <div className="md:col-span-2 flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">
                                  Anahtar Kelimeler (Virgül ile ayırın)
                                </label>
                                <textarea
                                  rows={2}
                                  placeholder="satın almak, sipariş, onaylıyorum, fiyat, kurulum, arıza..."
                                  value={intentRuleKeywords}
                                  onChange={(e) => setIntentRuleKeywords(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setIsIntentRuleFormOpen(false)}
                                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm shadow-rose-500/20 transition cursor-pointer"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="button"
                                disabled={intentRulesSaving}
                                onClick={handleSubmitIntentRuleForm}
                                className={"inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-white text-xs font-bold shadow-sm transition cursor-pointer " + bg + " " + hover}
                              >
                                <Save size={13} />
                                <span>{intentRulesSaving ? "Kaydediliyor..." : "Kuralı Kaydet"}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Saved Rules List */}
                        <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                          {(intentRules || []).map((rule) => {
                            const isSelected = selectedIntentRuleIds.includes(rule.id);
                            const kwArr = Array.isArray(rule.keywords) ? rule.keywords : [];
                            return (
                              <div
                                key={rule.id}
                                className={`p-2.5 rounded-xl border flex items-start justify-between gap-3 transition ${
                                  isSelected
                                    ? "bg-primary/5 border-primary/40 dark:bg-primary/10"
                                    : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800"
                                }`}
                              >
                                <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {
                                      setSelectedIntentRuleIds((prev) =>
                                        prev.includes(rule.id) ? prev.filter((id) => id !== rule.id) : [...prev, rule.id]
                                      );
                                    }}
                                    className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                                  />
                                  <div className="flex flex-col gap-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                        {rule.name}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                        {rule.category}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                      {kwArr.map((kw, kIdx) => (
                                        <span
                                          key={kIdx}
                                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700"
                                        >
                                          #{kw}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </label>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditIntentRuleForm(rule)}
                                    title="Anahtar Kelimeleri Düzenle"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteIntentRuleTarget(rule)}
                                    title="Niyet Kuralını Sil"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

          {/* Modal Footer */}
              <div className="flex items-center gap-3 pt-3 border-t border-slate-105 dark:border-slate-800">
                <button
                  onClick={handleClearFilters}
                  className="flex-1 py-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-550 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Filtreleri Temizle
                </button>
                <button
                  onClick={() => {
                    fetchCalls(true);
                    if (viewMode === "timeline") {
                      fetchAgentTimeline(filterEndDate || filterStartDate, true);
                    }
                    if (viewMode === "intent") {
                      fetchIntentAnalysisData(true);
                    }
                    if (viewMode === "trunk-minutes") {
                      fetchTrunkPackageUsage();
                    }
                    setIsFilterOpen(false);
                  }}
                  className="flex-1 py-2 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
                >
                  Uygula
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scroll area */}
        {isFullWidthMode ? (
          <div className="flex-1 min-h-0 overflow-auto scrollbar-thin flex flex-col">
            {isLoading ? (
              <div className="p-6">
                <PanelShimmerSkeleton variant={isPanoMode ? "default" : "table"} />
              </div>
            ) : (filteredCalls.length === 0 && !isPanoMode && !isTimelineMode && !isIntentMode && !isTrafficMode && !isTrunkMode && !isIvrDropMode && !isEfficiencyMode && !isFrictionMode && !isCeoSummaryMode && !isDidMode && !isTrunkMinutesMode && !isInvalidCallsMode) ? (
              <div className="text-center py-12 text-xs text-slate-400 dark:text-slate-550 font-semibold">
                Kayıt bulunamadı.
              </div>
            ) : (showCharts && isCdrMode) ? (
              /* Dedicated Pure-Charts CDR Visual Analytics View */
              <div className="p-5 overflow-y-auto flex-1 min-h-0 scrollbar-thin bg-slate-50/30 dark:bg-slate-900/10 aida-panel-enter">
                {(() => {
                  const totalCdr = filteredCalls.length;
                  const dirMap = { Gelen: 0, Giden: 0, Dahili: 0, Diğer: 0 };
                  const statusMap = { Cevaplanan: 0, Cevapsız: 0, Meşgul: 0, "Sesli Posta": 0, Diğer: 0 };
                  const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, answered: 0, missed: 0, total: 0 }));
                  const dailyMap = new Map();
                  const durBuckets = [
                    { label: "0 sn (Konuşma Yok)", count: 0, color: "bg-slate-400" },
                    { label: "1 – 30 sn", count: 0, color: "bg-sky-500" },
                    { label: "31 – 60 sn", count: 0, color: "bg-indigo-500" },
                    { label: "1 – 3 dk", count: 0, color: "bg-emerald-500" },
                    { label: "3 – 5 dk", count: 0, color: "bg-amber-500" },
                    { label: "5+ dk", count: 0, color: "bg-rose-500" },
                  ];
                  const agentMap = new Map();

                  const isAnsweredStatus = (lbl) => {
                    const s = String(lbl || "").toLowerCase();
                    return s.includes("cevapland") || s.includes("tamamland") || s.includes("answered") || s.includes("aktif") || s.includes("aktar");
                  };

                  filteredCalls.forEach((call) => {
                    const dir = getCallDirection(call);
                    if (dir === "Gelen") dirMap.Gelen += 1;
                    else if (dir === "Giden") dirMap.Giden += 1;
                    else if (dir === "Dahili") dirMap.Dahili += 1;
                    else dirMap.Diğer += 1;

                    const stLbl = getCallStatus(call);
                    const stLow = String(stLbl || "").toLowerCase();
                    const answered = isAnsweredStatus(stLbl);
                    if (stLow.includes("sesli posta") || stLow.includes("voicemail")) {
                      statusMap["Sesli Posta"] += 1;
                    } else if (answered) {
                      statusMap.Cevaplanan += 1;
                    } else if (stLow.includes("meşgul") || stLow.includes("busy")) {
                      statusMap.Meşgul += 1;
                    } else if (stLow.includes("cevapsız") || stLow.includes("kaçan") || stLow.includes("missed") || stLow.includes("no_answer") || stLow.includes("terk")) {
                      statusMap.Cevapsız += 1;
                    } else {
                      statusMap.Diğer += 1;
                    }

                    const dt = parseUtcSafeDate(call.start_time);
                    if (dt && !isNaN(dt.getTime())) {
                      const h = dt.getHours();
                      hourly[h].total += 1;
                      if (answered) hourly[h].answered += 1;
                      else hourly[h].missed += 1;

                      const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
                      const ddmm = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}`;
                      const dEntry = dailyMap.get(ymd) || { ymd, label: ddmm, answered: 0, missed: 0, total: 0 };
                      dEntry.total += 1;
                      if (answered) dEntry.answered += 1;
                      else dEntry.missed += 1;
                      dailyMap.set(ymd, dEntry);
                    }

                    const talkSec = Number(getCallDurations(call)?.talkSecs || 0);
                    if (talkSec <= 0) durBuckets[0].count += 1;
                    else if (talkSec <= 30) durBuckets[1].count += 1;
                    else if (talkSec <= 60) durBuckets[2].count += 1;
                    else if (talkSec <= 180) durBuckets[3].count += 1;
                    else if (talkSec <= 300) durBuckets[4].count += 1;
                    else durBuckets[5].count += 1;

                    const conv = String(getConversant(call) || "").trim();
                    if (conv && conv !== "-" && conv !== "Bilinmiyor") {
                      const aEntry = agentMap.get(conv) || { name: conv, answered: 0, missed: 0, total: 0 };
                      aEntry.total += 1;
                      if (answered) aEntry.answered += 1;
                      else aEntry.missed += 1;
                      agentMap.set(conv, aEntry);
                    }
                  });

                  const dirSegments = [
                    { label: "Gelen", value: dirMap.Gelen, color: "#10b981", dot: "bg-emerald-500" },
                    { label: "Giden", value: dirMap.Giden, color: "#3b82f6", dot: "bg-blue-500" },
                    { label: "Dahili", value: dirMap.Dahili, color: "#8b5cf6", dot: "bg-violet-500" },
                    ...(dirMap.Diğer > 0 ? [{ label: "Diğer", value: dirMap.Diğer, color: "#64748b", dot: "bg-slate-500" }] : []),
                  ];

                  const statusSegments = [
                    { label: "Cevaplanan", value: statusMap.Cevaplanan, color: "#10b981", dot: "bg-emerald-500" },
                    { label: "Cevapsız", value: statusMap.Cevapsız, color: "#f43f5e", dot: "bg-rose-500" },
                    { label: "Meşgul", value: statusMap.Meşgul, color: "#f59e0b", dot: "bg-amber-500" },
                    { label: "Sesli Posta", value: statusMap["Sesli Posta"], color: "#6366f1", dot: "bg-indigo-500" },
                    ...(statusMap.Diğer > 0 ? [{ label: "Diğer / İptal", value: statusMap.Diğer, color: "#64748b", dot: "bg-slate-500" }] : []),
                  ];

                  const answerRatePct = totalCdr > 0 ? Math.round((statusMap.Cevaplanan / totalCdr) * 100) : 0;
                  const maxHourTotal = Math.max(1, ...hourly.map((x) => x.total));
                  const peakHourObj = hourly.reduce((best, cur) => (cur.total > best.total ? cur : best), hourly[0]);

                  const dailySeries = Array.from(dailyMap.values())
                    .sort((a, b) => a.ymd.localeCompare(b.ymd))
                    .slice(-14);
                  const maxDailyTotal = Math.max(1, ...dailySeries.map((d) => d.total));
                  const avgDailyCalls = dailySeries.length > 0 ? Math.round(totalCdr / dailySeries.length) : 0;

                  const maxDurBucket = Math.max(1, ...durBuckets.map((b) => b.count));
                  const topAgents = Array.from(agentMap.values())
                    .sort((a, b) => b.total - a.total)
                    .slice(0, 7);
                  const maxAgentTotal = Math.max(1, ...topAgents.map((a) => a.total));

                  const buildDonutArcs = (segments, totalVal) => {
                    const radius = 52;
                    const circumference = 2 * Math.PI * radius;
                    let offset = 0;
                    return segments
                      .filter((s) => s.value > 0)
                      .map((s) => {
                        const ratio = totalVal > 0 ? s.value / totalVal : 0;
                        const length = ratio * circumference;
                        const arc = { ...s, length, offset, circumference, radius };
                        offset += length;
                        return arc;
                      });
                  };

                  const dirArcs = buildDonutArcs(dirSegments, totalCdr);
                  const statusArcs = buildDonutArcs(statusSegments, totalCdr);

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 aida-stagger-grid">
                      {/* 1. Çağrı Yönü Dağılımı (Donut) */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                              Çağrı Yönü Dağılımı
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Gelen, giden ve dahili çağrı oranları</p>
                          </div>
                          <span className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight}`}>
                            <AnimatedMetricText value={`${totalCdr} Çağrı`} />
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
                          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                            <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
                              <circle cx="66" cy="66" r="52" fill="none" stroke="currentColor" strokeWidth="16" className="text-slate-100 dark:text-slate-800" />
                              {dirArcs.map((arc) => (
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
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                              <span className="text-xl font-black text-slate-900 dark:text-white leading-none">
                                <AnimatedNumber value={totalCdr} />
                              </span>
                              <span className="text-[10px] font-bold text-slate-400 mt-1">Toplam</span>
                            </div>
                          </div>
                          <div className="flex-1 w-full space-y-2.5">
                            {dirSegments.map((seg) => {
                              const pct = totalCdr > 0 ? Math.round((seg.value / totalCdr) * 100) : 0;
                              return (
                                <div key={seg.label} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                                      <span className={`w-2.5 h-2.5 rounded-full ${seg.dot}`} />
                                      {seg.label}
                                    </span>
                                    <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                                      <AnimatedMetricText value={seg.value} /> <span className="text-[11px] text-slate-400 font-semibold">(%{pct})</span>
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div className={`h-full rounded-full ${seg.dot}`} style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* 2. Çağrı Durumu / Sonuç Dağılımı (Donut) */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                              Çağrı Sonuç & Durum Dağılımı
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Cevaplanan, cevapsız, meşgul ve sesli posta</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            Cevaplama: <AnimatedMetricText value={`%${answerRatePct}`} />
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
                          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                            <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
                              <circle cx="66" cy="66" r="52" fill="none" stroke="currentColor" strokeWidth="16" className="text-slate-100 dark:text-slate-800" />
                              {statusArcs.map((arc) => (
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
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 leading-none">
                                <AnimatedMetricText value={`%${answerRatePct}`} />
                              </span>
                              <span className="text-[10px] font-bold text-slate-400 mt-1">Cevaplanan</span>
                            </div>
                          </div>
                          <div className="flex-1 w-full space-y-2.5">
                            {statusSegments.map((seg) => {
                              const pct = totalCdr > 0 ? Math.round((seg.value / totalCdr) * 100) : 0;
                              return (
                                <div key={seg.label} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                                      <span className={`w-2.5 h-2.5 rounded-full ${seg.dot}`} />
                                      {seg.label}
                                    </span>
                                    <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                                      <AnimatedMetricText value={seg.value} /> <span className="text-[11px] text-slate-400 font-semibold">(%{pct})</span>
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div className={`h-full rounded-full ${seg.dot}`} style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* 3. Saatlik Çağrı Yoğunluğu (00:00 - 23:00) */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                              Saatlik Çağrı Yoğunluğu (00:00 – 23:00)
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Saat bazlı cevaplanan ve cevapsız dağılımı</p>
                          </div>
                          <div className="flex items-center gap-3 text-[10px] font-bold">
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Cevaplanan
                            </span>
                            <span className="inline-flex items-center gap-1 text-rose-500">
                              <span className="w-2 h-2 rounded-full bg-rose-500" /> Cevapsız
                            </span>
                            {peakHourObj && peakHourObj.total > 0 && (
                              <span className={`px-2 py-0.5 rounded-lg border ${lightBg} ${text} ${borderLight}`}>
                                Pik: {String(peakHourObj.hour).padStart(2, "0")}:00 ({peakHourObj.total})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="h-44 flex items-end gap-1 pt-4">
                          {hourly.map((h) => {
                            const totalPct = h.total > 0 ? Math.max(8, Math.round((h.total / maxHourTotal) * 100)) : 0;
                            const ansShare = h.total > 0 ? Math.round((h.answered / h.total) * 100) : 0;
                            return (
                              <div
                                key={h.hour}
                                className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                                title={`${String(h.hour).padStart(2, "0")}:00 — Toplam: ${h.total} (Cevaplanan: ${h.answered}, Cevapsız: ${h.missed})`}
                              >
                                <div className="w-full flex-1 flex items-end justify-center">
                                  {h.total > 0 ? (
                                    <div
                                      className="w-full max-w-[16px] rounded-t-md overflow-hidden flex flex-col justify-end bg-rose-500/85 aida-chart-bar-y transition-opacity group-hover:opacity-100 opacity-90"
                                      style={{ height: `${totalPct}%` }}
                                    >
                                      <div className="w-full bg-emerald-500" style={{ height: `${ansShare}%` }} />
                                    </div>
                                  ) : (
                                    <div className="w-full max-w-[16px] h-[2px] rounded-full bg-slate-200 dark:bg-slate-800" />
                                  )}
                                </div>
                                <span className="text-[9px] font-bold text-slate-400 tabular-nums">
                                  {h.hour % 3 === 0 ? String(h.hour).padStart(2, "0") : ""}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* 4. Günlük Çağrı Hacmi Trendi */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                              Günlük Çağrı Hacmi Trendi
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Seçili aralıktaki gün bazlı çağrı grafiği</p>
                          </div>
                          <span className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight}`}>
                            Günlük Ort: <AnimatedMetricText value={avgDailyCalls} />
                          </span>
                        </div>
                        {dailySeries.length === 0 ? (
                          <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                            Günlük trend verisi bulunamadı.
                          </div>
                        ) : (
                          <div className="h-44 flex items-end gap-2 pt-4">
                            {dailySeries.map((d) => {
                              const pct = Math.max(10, Math.round((d.total / maxDailyTotal) * 100));
                              const ansShare = d.total > 0 ? Math.round((d.answered / d.total) * 100) : 0;
                              return (
                                <div
                                  key={d.ymd}
                                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                                  title={`${d.label} — Toplam: ${d.total} (Cevaplanan: ${d.answered}, Cevapsız: ${d.missed})`}
                                >
                                  <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 tabular-nums">
                                    {d.total}
                                  </span>
                                  <div className="w-full flex-1 flex items-end justify-center">
                                    <div
                                      className="w-full max-w-[34px] rounded-t-lg overflow-hidden flex flex-col justify-end bg-rose-500/85 aida-chart-bar-y shadow-xs"
                                      style={{ height: `${pct}%` }}
                                    >
                                      <div className={`w-full ${bg}`} style={{ height: `${ansShare}%` }} />
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                                    {d.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 5. Konuşma Süresi Dağılımı */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                              Konuşma Süresi Dağılımı
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Çağrıların görüşme süresi dilimlerine göre dağılımı</p>
                          </div>
                        </div>
                        <div className="space-y-3 my-auto">
                          {durBuckets.map((b) => {
                            const widthPct = b.count > 0 ? Math.max(4, Math.round((b.count / maxDurBucket) * 100)) : 0;
                            const sharePct = totalCdr > 0 ? Math.round((b.count / totalCdr) * 100) : 0;
                            return (
                              <div key={b.label} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-slate-700 dark:text-slate-200">{b.label}</span>
                                  <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                                    <AnimatedMetricText value={b.count} /> <span className="text-[11px] text-slate-400 font-semibold">(%{sharePct})</span>
                                  </span>
                                </div>
                                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div className={`h-full rounded-full ${b.color}`} style={{ width: `${widthPct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* 6. En Yoğun Dahililer / Temsilciler */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                              En Yoğun Dahililer & Temsilciler
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">İlk 7 kullanıcı / dahili bazlı çağrı hacmi</p>
                          </div>
                        </div>
                        {topAgents.length === 0 ? (
                          <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                            Temsilci bazlı trafik verisi bulunamadı.
                          </div>
                        ) : (
                          <div className="space-y-3 my-auto">
                            {topAgents.map((ag) => {
                              const totalW = Math.max(6, Math.round((ag.total / maxAgentTotal) * 100));
                              const ansPct = ag.total > 0 ? Math.round((ag.answered / ag.total) * 100) : 0;
                              return (
                                <div key={ag.name} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-bold text-slate-700 dark:text-slate-200 truncate" title={ag.name}>
                                      {ag.name}
                                    </span>
                                    <span className="font-extrabold text-slate-800 dark:text-slate-100 shrink-0 tabular-nums">
                                      <AnimatedMetricText value={ag.total} />{" "}
                                      <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                        ({ag.answered} cevap • %{ansPct})
                                      </span>
                                    </span>
                                  </div>
                                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-rose-400/80 overflow-hidden flex aida-chart-bar-x"
                                      style={{ width: `${totalW}%` }}
                                    >
                                      <div className={`h-full ${bg}`} style={{ width: `${ansPct}%` }} />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : isPanoMode ? (
              /* High-Fidelity Interactive Analytics Dashboard View */
              <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6 scrollbar-thin bg-slate-50/30 dark:bg-slate-900/10 aida-panel-enter">
                
                {/* Upper Section: Stats Widget / Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 aida-stagger-grid">
                  {/* Card 1: Toplam Çağrı */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-1 hover:scale-102 transition duration-200">
                    <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Toplam Çağrı</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-900 dark:text-slate-100"><AnimatedNumber value={chartData.total || 0} /></span>
                      <span className="text-[10px] text-slate-400 font-bold">Adet</span>
                    </div>
                  </div>
                  {/* Card 2: AI FCR Çözüm Oranı */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-1 hover:scale-102 transition duration-200">
                    <span className="text-[9px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">AI Çözüm Oranı (FCR)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-primary dark:text-emerald-400"><AnimatedNumber value={chartData.aiStats.fcr || 0} prefix="%" /></span>
                    </div>
                  </div>
                  {/* Card 3: SLA Uyum Oranı */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-1 hover:scale-102 transition duration-200">
                    <span className="text-[9px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">SLA Uyum Oranı</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-primary dark:text-indigo-400"><AnimatedNumber value={chartData.slaRate || 0} prefix="%" /></span>
                    </div>
                  </div>
                  {/* Card 4: Kaçan Çağrılar */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-1 hover:scale-102 transition duration-200">
                    <span className="text-[9px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Kaçan Çağrılar</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-primary dark:text-rose-500"><AnimatedNumber value={chartData.missedCount || 0} /></span>
                      <span className="text-[10px] text-slate-400 font-bold">Adet</span>
                    </div>
                  </div>
                  {/* Card 5: Ort. Konuşma Süresi */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-1 hover:scale-102 transition duration-200">
                    <span className="text-[9px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Ort. Görüşme Süresi</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-xl font-black text-primary dark:text-purple-400"><AnimatedMetricText value={chartData.avgTalkTime} /></span>
                    </div>
                  </div>
                  {/* Card 6: Toplam Konuşma */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-1 hover:scale-102 transition duration-200">
                    <span className="text-[9px] font-extrabold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Toplam Konuşma</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-xl font-black text-primary dark:text-blue-400"><AnimatedMetricText value={chartData.totalTalkTime} /></span>
                    </div>
                  </div>
                </div>

                {/* CEO Özet (Executive Summary) Quote Block */}
                {visiblePanels.ceoSummary && (
                  <div className="bg-gradient-to-r from-purple-500/10 via-purple-600/5 to-transparent dark:from-purple-950/20 p-5 rounded-3xl border border-purple-100/80 dark:border-purple-900/35 shadow-sm flex flex-col gap-2 relative overflow-hidden backdrop-blur-md">
                    <div className="absolute right-4 top-4 text-purple-200 dark:text-purple-800/25 pointer-events-none">
                      <Crown size={64} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Crown size={14} className="text-primary dark:text-purple-400" />
                      <h4 className="font-extrabold text-xs text-purple-700 dark:text-purple-400 uppercase tracking-wider">CEO Yönetici Özeti (AI Analizi)</h4>
                    </div>
                    <blockquote className="text-xs text-slate-600 dark:text-slate-200 leading-relaxed font-semibold italic pl-3 border-l-2 border-purple-500 mt-2 max-w-4xl whitespace-pre-line">
                      "{chartData.ceoSummary}"
                    </blockquote>
                  </div>
                )}

                {/* Middle Section: Main Operations and Live Traffic Charts */}
                {(visiblePanels.hourlyVolume || visiblePanels.slaTrend) && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* Chart A: Saatlik Çağrı Yoğunluğu (Incoming vs Answered Line Chart) */}
                    {visiblePanels.hourlyVolume && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <div className="flex justify-between items-center">
                          <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-200 uppercase tracking-wider">Saatlik Çağrı Yoğunluğu</h4>
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1.5 text-[9px] font-bold text-primary">
                              <span className="h-2 w-2 rounded-full bg-primary" />
                              <span>Gelen</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[9px] font-bold text-primary">
                              <span className="h-2 w-2 rounded-full bg-primary" />
                              <span>Cevaplanan</span>
                            </div>
                          </div>
                        </div>
                        <div className="h-44 w-full flex items-center justify-center">
                          {/* SVG Line Chart */}
                          <svg viewBox="0 0 460 150" className="w-full h-full overflow-visible">
                            {/* Grid lines */}
                            {[30, 60, 90, 120].map((yVal, i) => (
                              <line key={i} x1="30" y1={yVal} x2="450" y2={yVal} stroke="#e2e8f0" strokeDasharray="3 3" className="dark:stroke-slate-800/80" />
                            ))}
                            
                            {/* Dynamic Path Calculations */}
                            {(() => {
                              const pointsIncoming = chartData.hourlyIncoming.map((val, hour) => {
                                const x = 35 + (hour * 17.5);
                                const maxVal = Math.max(...chartData.hourlyIncoming, ...chartData.hourlyAnswered, 5);
                                const y = 130 - (val / maxVal) * 100;
                                return { x, y, val };
                              });

                              const pointsAnswered = chartData.hourlyAnswered.map((val, hour) => {
                                const x = 35 + (hour * 17.5);
                                const maxVal = Math.max(...chartData.hourlyIncoming, ...chartData.hourlyAnswered, 5);
                                const y = 130 - (val / maxVal) * 100;
                                return { x, y, val };
                              });

                              const incomingLine = pointsIncoming.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
                              const answeredLine = pointsAnswered.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

                              return (
                                <>
                                  {/* Incoming Line */}
                                  <path d={incomingLine} pathLength="1" className="aida-chart-line" fill="none" stroke="#8b5cf6" strokeWidth="2.5" strokeLinecap="round" />
                                  {/* Answered Line */}
                                  <path d={answeredLine} pathLength="1" className="aida-chart-line" fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />

                                  {/* X Axis Labels */}
                                  {pointsIncoming.filter((_, idx) => idx % 3 === 0).map((pt, idx) => (
                                    <text key={idx} x={pt.x} y="145" textAnchor="middle" className="text-[8px] font-bold fill-slate-400 dark:fill-slate-500 font-mono">
                                      {String(idx * 3).padStart(2, '0')}:00
                                    </text>
                                  ))}

                                  {/* Dots for hover */}
                                  {pointsIncoming.map((pt, i) => pt.val > 0 && (
                                    <g key={`in-${i}`} className="group cursor-pointer">
                                      <circle cx={pt.x} cy={pt.y} r="3" className="fill-purple-600 stroke-white dark:stroke-slate-900 stroke-2" />
                                      <title>{i}:00 | Gelen: {pt.val} Çağrı</title>
                                    </g>
                                  ))}
                                </>
                              );
                            })()}
                          </svg>
                        </div>
                      </div>
                    )}

                    {/* Chart B: SLA Compliance Trend (Line Chart) */}
                    {visiblePanels.slaTrend && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <div className="flex justify-between items-center">
                          <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-200 uppercase tracking-wider">SLA Uyum Trendi</h4>
                          <div className="text-[9px] font-bold text-primary">Hedef: %85</div>
                        </div>
                        <div className="h-44 w-full flex items-center justify-center">
                          {/* SVG Line Chart */}
                          <svg viewBox="0 0 460 150" className="w-full h-full overflow-visible">
                            {/* Target line %85 */}
                            <line x1="30" y1="45" x2="450" y2="45" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="4 2" />
                            <text x="35" y="38" textAnchor="start" className="text-[8px] font-extrabold fill-rose-500 uppercase tracking-wider">SLA Hedefi (%85)</text>

                            {/* Grid lines */}
                            {[30, 60, 90, 120].map((yVal, i) => (
                              <line key={i} x1="30" y1={yVal} x2="450" y2={yVal} stroke="#e2e8f0" strokeDasharray="3 3" className="dark:stroke-slate-800/80" />
                            ))}

                            {(() => {
                              const points = chartData.hourlySlaCompliant.map((val, hour) => {
                                const x = 35 + (hour * 17.5);
                                const totalHr = chartData.hourlyTotal[hour];
                                const rate = totalHr > 0 ? (val / totalHr) * 100 : 0; // Default to 0% if no calls are present
                                const y = 130 - (rate / 100) * 100;
                                return { x, y, rate, hour };
                              });

                              const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

                              return (
                                <>
                                  <path d={linePath} pathLength="1" className="aida-chart-line" fill="none" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" />
                                  {points.filter((_, idx) => idx % 3 === 0).map((pt, idx) => (
                                    <text key={idx} x={pt.x} y="145" textAnchor="middle" className="text-[8px] font-bold fill-slate-400 dark:fill-slate-500 font-mono">
                                      {String(idx * 3).padStart(2, '0')}:00
                                    </text>
                                  ))}
                                  {points.map((pt, i) => (
                                    <g key={`sla-${i}`} className="group cursor-pointer">
                                      <circle cx={pt.x} cy={pt.y} r="3" className="fill-indigo-600 stroke-white dark:stroke-slate-900 stroke-2" />
                                      <title>{pt.hour}:00 | SLA Uyum: %{Math.round(pt.rate)}</title>
                                    </g>
                                  ))}
                                </>
                              );
                            })()}
                          </svg>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Performans & Bekleme Süresi Dağılımları */}
                {(visiblePanels.performanceComparison || visiblePanels.queueWaitDistribution) && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* AI vs. İnsan Performansı (Side-by-side Bar Chart) */}
                    {visiblePanels.performanceComparison && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-400 uppercase tracking-wider">AI vs. İnsan Performansı</h4>
                        <div className="flex flex-col gap-5 justify-center py-2">
                          {/* Metric 1: Ortalama Çağrı Süresi (AHT) */}
                          <div className="space-y-2">
                            <div className="flex justify-between items-baseline">
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ortalama Çağrı Süresi (AHT)</span>
                              <div className="flex gap-4 text-[9px] font-black uppercase">
                                <span className="text-primary">AI: {chartData.aiStats.aht}sn</span>
                                <span className="text-slate-500">İnsan: {chartData.humanStats.aht}sn</span>
                              </div>
                            </div>
                            <div className="h-6 w-full bg-slate-50 dark:bg-slate-955 rounded-xl overflow-hidden flex p-1 border border-slate-105 dark:border-slate-850">
                              <div 
                                style={{ width: `${(chartData.aiStats.aht / (chartData.aiStats.aht + chartData.humanStats.aht || 1)) * 100}%` }}
                                className="bg-primary rounded-lg flex items-center justify-center text-[9px] font-black text-white transition-all overflow-hidden"
                              >
                                {chartData.aiStats.aht > 0 && "AI"}
                              </div>
                              <div 
                                style={{ width: `${(chartData.humanStats.aht / (chartData.aiStats.aht + chartData.humanStats.aht || 1)) * 100}%` }}
                                className="bg-slate-300 dark:bg-slate-700 rounded-lg flex items-center justify-center text-[9px] font-black text-slate-800 dark:text-slate-200 transition-all ml-1 overflow-hidden"
                              >
                                {chartData.humanStats.aht > 0 && "İnsan"}
                              </div>
                            </div>
                          </div>

                          {/* Metric 2: İlk Çağrıda Çözüm (FCR) Oranı */}
                          <div className="space-y-2">
                            <div className="flex justify-between items-baseline">
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">İlk Aramada Çözüm (FCR) Oranı</span>
                              <div className="flex gap-4 text-[9px] font-black uppercase">
                                <span className="text-primary">AI: %{chartData.aiStats.fcr}</span>
                                <span className="text-slate-500">İnsan: %{chartData.humanStats.fcr}</span>
                              </div>
                            </div>
                            <div className="h-6 w-full bg-slate-50 dark:bg-slate-955 rounded-xl overflow-hidden flex p-1 border border-slate-105 dark:border-slate-850">
                              <div 
                                style={{ width: `${chartData.aiStats.fcr}%` }}
                                className="bg-primary rounded-lg flex items-center justify-center text-[9px] font-black text-white transition-all overflow-hidden"
                              >
                                {chartData.aiStats.fcr > 0 && `AI (%${chartData.aiStats.fcr})`}
                              </div>
                              <div 
                                style={{ width: `${chartData.humanStats.fcr}%` }}
                                className="bg-slate-400 dark:bg-slate-700 rounded-lg flex items-center justify-center text-[9px] font-black text-white transition-all ml-1 overflow-hidden"
                              >
                                {chartData.humanStats.fcr > 0 && `İnsan (%${chartData.humanStats.fcr})`}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Kuyruk Terk Süreleri (Yatay Bar) */}
                    {visiblePanels.queueWaitDistribution && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-400 uppercase tracking-wider">Kuyruk Terk Süresi Dağılımı</h4>
                        <div className="flex flex-col gap-3.5">
                          {(() => {
                            const totalW = chartData.waitBuckets.wait_0_10 + chartData.waitBuckets.wait_10_30 + chartData.waitBuckets.wait_30_60 + chartData.waitBuckets.wait_60_plus || 1;
                            const pct_1 = Math.round((chartData.waitBuckets.wait_0_10 / totalW) * 100);
                            const pct_2 = Math.round((chartData.waitBuckets.wait_10_30 / totalW) * 100);
                            const pct_3 = Math.round((chartData.waitBuckets.wait_30_60 / totalW) * 100);
                            const pct_4 = Math.round((chartData.waitBuckets.wait_60_plus / totalW) * 100);

                            return (
                              <>
                                {/* Bucket 1 */}
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[10px] font-bold">
                                    <span className="text-slate-600 dark:text-slate-400">0 - 10 Saniye</span>
                                    <span className="text-slate-800 dark:text-slate-200">{chartData.waitBuckets.wait_0_10} Adet (%{pct_1})</span>
                                  </div>
                                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-955 rounded-full overflow-hidden">
                                    <div style={{ width: `${pct_1}%` }} className="h-full bg-primary rounded-full transition-all" />
                                  </div>
                                </div>
                                {/* Bucket 2 */}
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[10px] font-bold">
                                    <span className="text-slate-600 dark:text-slate-400">10 - 30 Saniye</span>
                                    <span className="text-slate-800 dark:text-slate-200">{chartData.waitBuckets.wait_10_30} Adet (%{pct_2})</span>
                                  </div>
                                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-955 rounded-full overflow-hidden">
                                    <div style={{ width: `${pct_2}%` }} className="h-full bg-primary rounded-full transition-all" />
                                  </div>
                                </div>
                                {/* Bucket 3 */}
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[10px] font-bold">
                                    <span className="text-slate-600 dark:text-slate-400">30 - 60 Saniye</span>
                                    <span className="text-slate-800 dark:text-slate-200">{chartData.waitBuckets.wait_30_60} Adet (%{pct_3})</span>
                                  </div>
                                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-955 rounded-full overflow-hidden">
                                    <div style={{ width: `${pct_3}%` }} className="h-full bg-orange-500 rounded-full transition-all" />
                                  </div>
                                </div>
                                {/* Bucket 4 */}
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[10px] font-bold">
                                    <span className="text-slate-600 dark:text-slate-400">+60 Saniye</span>
                                    <span className="text-slate-800 dark:text-slate-200">{chartData.waitBuckets.wait_60_plus} Adet (%{pct_4})</span>
                                  </div>
                                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-955 rounded-full overflow-hidden">
                                    <div style={{ width: `${pct_4}%` }} className="h-full bg-primary rounded-full transition-all" />
                                  </div>
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Section: AI & Quality Analytics */}
                {(visiblePanels.sentimentDistribution || visiblePanels.rootCauseDistribution || visiblePanels.qualityCriteria) && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    
                    {/* Sentiment Donut Chart */}
                    {visiblePanels.sentimentDistribution && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-200 uppercase tracking-wider">Müşteri Duygu Durum Dağılımı</h4>
                        <div className="flex flex-col items-center justify-center gap-4">
                          {(() => {
                            const totalS = chartData.sentimentDistribution.mutlu + chartData.sentimentDistribution.notr + chartData.sentimentDistribution.sinirli || 1;
                            const pctMutlu = Math.round((chartData.sentimentDistribution.mutlu / totalS) * 100);
                            const pctNotr = Math.round((chartData.sentimentDistribution.notr / totalS) * 100);
                            const pctSinirli = Math.round((chartData.sentimentDistribution.sinirli / totalS) * 100);

                            return (
                              <>
                                <div className="relative flex items-center justify-center">
                                  <svg viewBox="0 0 100 100" className="w-32 h-32">
                                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#10b981" strokeWidth="10" strokeDasharray={`${pctMutlu} ${100 - pctMutlu}`} strokeDashoffset="25" pathLength="100" />
                                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#6b7280" strokeWidth="10" strokeDasharray={`${pctNotr} ${100 - pctNotr}`} strokeDashoffset={25 - pctMutlu} pathLength="100" />
                                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#ef4444" strokeWidth="10" strokeDasharray={`${pctSinirli} ${100 - pctSinirli}`} strokeDashoffset={25 - pctMutlu - pctNotr} pathLength="100" />
                                  </svg>
                                  <div className="absolute flex flex-col items-center justify-center">
                                    <span className="text-xs font-black text-slate-400 dark:text-slate-550 uppercase">Duygu</span>
                                    <span className="text-lg font-black text-primary">%{pctMutlu} Pozitif</span>
                                  </div>
                                </div>
                                
                                <div className="grid grid-cols-3 gap-2 w-full text-center mt-2">
                                  <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-2 rounded-xl border border-emerald-100/60 dark:border-emerald-900/30">
                                    <p className="text-[14px] font-black text-primary dark:text-emerald-400">%{pctMutlu}</p>
                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Mutlu</p>
                                  </div>
                                  <div className="bg-slate-50/50 dark:bg-slate-955 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                                    <p className="text-[14px] font-black text-slate-700 dark:text-slate-400">%{pctNotr}</p>
                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Nötr</p>
                                  </div>
                                  <div className="bg-rose-50/50 dark:bg-rose-950/20 p-2 rounded-xl border border-rose-100/60 dark:border-rose-900/30">
                                    <p className="text-[14px] font-black text-primary dark:text-rose-500">%{pctSinirli}</p>
                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Sinirli</p>
                                  </div>
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {/* Call Topic / Root Causes */}
                    {visiblePanels.rootCauseDistribution && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-200 uppercase tracking-wider">Çağrı Kök Neden Dağılımı</h4>
                        <div className="flex flex-col gap-3 py-1">
                          {Object.keys(chartData.topicCounts).map((topic, i) => {
                            const count = chartData.topicCounts[topic];
                            const colors = ["bg-primary", "bg-primary", "bg-primary", "bg-primary", "bg-primary"];
                            const textColors = ["text-primary", "text-primary", "text-primary", "text-primary", "text-primary"];
                            const bgColors = ["bg-purple-50/40 dark:bg-purple-950/20", "bg-indigo-50/40 dark:bg-indigo-950/20", "bg-emerald-50/40 dark:bg-emerald-950/20", "bg-amber-50/40 dark:bg-amber-950/20", "bg-rose-50/40 dark:bg-rose-950/20"];
                            
                            return (
                              <div key={topic} className={`flex items-center justify-between p-2 rounded-xl ${bgColors[i]}`}>
                                <div className="flex items-center gap-2">
                                  <span className={`h-2.5 w-2.5 rounded-full ${colors[i]}`} />
                                  <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200">{topic}</span>
                                </div>
                                <span className={`text-xs font-black ${textColors[i]}`}>{count} Çağrı</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Radar Quality Score Criteria Split (Multi-Bar Visual Representation) */}
                    {visiblePanels.qualityCriteria && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-200 uppercase tracking-wider">AI & Temsilci Kalite Kriterleri</h4>
                        <div className="flex flex-col gap-3.5">
                          {/* KVKK */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[9px] font-extrabold text-slate-500 uppercase tracking-wider">
                              <span>KVKK Aydınlatma Uyumu</span>
                              <span className="text-primary dark:text-purple-400">%94</span>
                            </div>
                            <div className="h-2 w-full bg-slate-50 dark:bg-slate-950 border border-slate-105 dark:border-slate-850 rounded-full overflow-hidden">
                              <div className="h-full w-[94%] bg-primary rounded-full" />
                            </div>
                          </div>
                          {/* Interruption */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[9px] font-extrabold text-slate-500 uppercase tracking-wider">
                              <span>Söz Kesmeme Uyumu</span>
                              <span className="text-purple-700 dark:text-purple-400">%88</span>
                            </div>
                            <div className="h-2 w-full bg-slate-50 dark:bg-slate-950 border border-slate-105 dark:border-slate-850 rounded-full overflow-hidden">
                              <div className="h-full w-[88%] bg-primary rounded-full" />
                            </div>
                          </div>
                          {/* Üslup */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[9px] font-extrabold text-slate-500 uppercase tracking-wider">
                              <span>Nezaket ve Profesyonel Üslup</span>
                              <span className="text-primary dark:text-purple-400">%96</span>
                            </div>
                            <div className="h-2 w-full bg-slate-50 dark:bg-slate-955 border border-slate-105 dark:border-slate-850 rounded-full overflow-hidden">
                              <div className="h-full w-[96%] bg-primary rounded-full" />
                            </div>
                          </div>
                          {/* Ürün Bilgisi */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[9px] font-extrabold text-slate-500 uppercase tracking-wider">
                              <span>Ürün & Süreç Bilgisi</span>
                              <span className="text-purple-700 dark:text-purple-400">%82</span>
                            </div>
                            <div className="h-2 w-full bg-slate-50 dark:bg-slate-955 border border-slate-105 dark:border-slate-850 rounded-full overflow-hidden">
                              <div className="h-full w-[82%] bg-primary rounded-full" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Innovative Visuals: Word Cloud & Customer Friction Funnel */}
                {(visiblePanels.topicTrends || visiblePanels.frictionFunnel) && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* Konu Trendleri Word Cloud (Kelime Bulutu) */}
                    {visiblePanels.topicTrends && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-400 uppercase tracking-wider">Konu Trendleri (Kelime Bulutu)</h4>
                        <div className="h-44 bg-slate-50/45 dark:bg-slate-955/20 border border-slate-100 dark:border-slate-850 rounded-2xl p-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-4 relative overflow-hidden">
                          <span className="text-3xl font-black text-primary dark:text-purple-400 animate-pulse">Kargo Gecikti</span>
                          <span className="text-2xl font-extrabold text-primary dark:text-indigo-400">İade Talebi</span>
                          <span className="text-xl font-bold text-slate-750 dark:text-slate-200">Fatura Hatası</span>
                          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">AI Agent</span>
                          <span className="text-sm font-semibold text-primary">Sözleşme Onayı</span>
                          <span className="text-lg font-bold text-primary">Üyelik İptali</span>
                          <span className="text-xs font-semibold text-primary">Kurye Şikayeti</span>
                          <span className="text-2xl font-black text-primary">Ödeme Hatası</span>
                          <span className="text-xs font-bold text-slate-500">Kampanyalar</span>
                          <span className="text-sm font-semibold text-indigo-400">Yeni Sipariş</span>
                        </div>
                      </div>
                    )}

                    {/* Customer Friction Funnel (Huni Grafiği) */}
                    {visiblePanels.frictionFunnel && (
                      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                        <h4 className="font-extrabold text-xs text-slate-700 dark:text-slate-400 uppercase tracking-wider">Müşteri Çile Noktaları (Friction Funnel)</h4>
                        <div className="flex flex-col gap-3 py-1">
                          {/* Step 1 */}
                          <div className="flex items-center gap-3">
                            <span className="w-20 text-[10px] font-extrabold text-slate-500 uppercase text-right">IVR Giriş</span>
                            <div className="flex-1 h-7 bg-primary/90 text-white rounded-lg flex items-center justify-between px-3 text-[10px] font-black tracking-wide shadow-sm">
                              <span>1000 Kişi</span>
                              <span>%100</span>
                            </div>
                          </div>
                          {/* Step 2 */}
                          <div className="flex items-center gap-3">
                            <span className="w-20 text-[10px] font-extrabold text-slate-500 uppercase text-right">Menü Tuşlama</span>
                            <div className="flex-1 h-7 bg-primary/80 text-white rounded-lg flex items-center justify-between px-3 text-[10px] font-black tracking-wide shadow-sm" style={{ marginRight: "10%" }}>
                              <span>600 Kişi</span>
                              <span>%60</span>
                            </div>
                          </div>
                          {/* Step 3 */}
                          <div className="flex items-center gap-3">
                            <span className="w-20 text-[10px] font-extrabold text-slate-500 uppercase text-right">AI Bağlantısı</span>
                            <div className="flex-1 h-7 bg-purple-400/70 text-white rounded-lg flex items-center justify-between px-3 text-[10px] font-black tracking-wide shadow-sm" style={{ marginRight: "20%" }}>
                              <span>300 Kişi</span>
                              <span>%30</span>
                            </div>
                          </div>
                          {/* Step 4 */}
                          <div className="flex items-center gap-3">
                            <span className="w-20 text-[10px] font-extrabold text-slate-500 uppercase text-right">Terk (Drop)</span>
                            <div className="flex-1 h-7 bg-primary/80 text-white rounded-lg flex items-center justify-between px-3 text-[10px] font-black tracking-wide shadow-sm" style={{ marginRight: "35%" }}>
                              <span>100 Kişi</span>
                              <span>%10</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              </div>
            ) : isPerfMode ? (
              /* Agent Performance Table Mode */
              (() => {
                const slThresholdSec = Number(filterQueueSlaSeconds) || 20;
                const stats = {};
                // Seed all selected or all available users & AI agents if they match current filter
                uniqueConversants.forEach(agentName => {
                  if (matchesSelectedAgent(agentName)) {
                    stats[agentName] = {
                      agent: agentName,
                      totalCalls: 0,
                      totalTalkDuration: 0,
                      totalHoldDuration: 0,
                      totalWaitDuration: 0,
                      inboundOffered: 0,
                      inboundAnswered: 0,
                      slaCompliant: 0,
                      answeredCalls: 0,
                      missedCalls: 0,
                      qaScoreSum: 0,
                      qaScoreCount: 0,
                      sentimentPositive: 0,
                      sentimentNeutral: 0,
                      sentimentNegative: 0,
                      callsTotalList: [],
                      callsAnsweredList: [],
                      callsMissedList: []
                    };
                  }
                });
                filteredCalls.forEach(call => {
                  const agent = getConversant(call) || "Bilinmiyor";
                  if (!stats[agent]) {
                    stats[agent] = {
                      agent: agent,
                      totalCalls: 0,
                      totalTalkDuration: 0,
                      totalHoldDuration: 0,
                      totalWaitDuration: 0,
                      inboundOffered: 0,
                      inboundAnswered: 0,
                      slaCompliant: 0,
                      answeredCalls: 0,
                      missedCalls: 0,
                      qaScoreSum: 0,
                      qaScoreCount: 0,
                      sentimentPositive: 0,
                      sentimentNeutral: 0,
                      sentimentNegative: 0,
                      callsTotalList: [],
                      callsAnsweredList: [],
                      callsMissedList: []
                    };
                  }
                  
                  stats[agent].totalCalls++;
                  stats[agent].totalTalkDuration += (call.duration_talk || 0);
                  stats[agent].totalHoldDuration += Math.max(0, Number(call.hold_duration || call.duration_hold || 0));
                  const pDurPerf = getCallDurations(call);
                  const dirPerf = getCallDirection(call);
                  const isInboundPerf = dirPerf === "Gelen";
                  const isAnsweredPerf = call.status === "ANSWERED" || call.duration_talk > 0;
                  let waitSecPerf = Number(pDurPerf?.queueSecs || 0);
                  if (waitSecPerf === 0 && pDurPerf?.queue && pDurPerf.queue.includes(":")) {
                    const qp = pDurPerf.queue.split(":");
                    waitSecPerf = (parseInt(qp[0], 10) || 0) * 60 + (parseInt(qp[1], 10) || 0);
                  }
                  if (waitSecPerf === 0 && isAnsweredPerf && (pDurPerf?.totalSecs || 0) > (pDurPerf?.talkSecs || 0)) {
                    waitSecPerf = Math.max(0, (pDurPerf.totalSecs || 0) - (pDurPerf.talkSecs || 0) - (pDurPerf.ivrSecs || 0));
                  }
                  if (isInboundPerf) {
                    stats[agent].inboundOffered++;
                  }
                  if (isAnsweredPerf) {
                    if (isInboundPerf) {
                      stats[agent].inboundAnswered++;
                      stats[agent].totalWaitDuration += waitSecPerf;
                      if (waitSecPerf <= slThresholdSec) {
                        stats[agent].slaCompliant++;
                      }
                    } else {
                      stats[agent].totalWaitDuration += waitSecPerf;
                    }
                  }
                  
                  const callInfo = {
                    id: call.id,
                    number: getCustomerNumber(call),
                    time: call.start_time,
                    status: call.status,
                    dir: dirPerf,
                    waitSec: waitSecPerf,
                    inSla: isInboundPerf && isAnsweredPerf ? waitSecPerf <= slThresholdSec : null
                  };
                  stats[agent].callsTotalList.push(callInfo);
                  
                  if (isAnsweredPerf) {
                    stats[agent].answeredCalls++;
                    stats[agent].callsAnsweredList.push(callInfo);
                  } else {
                    stats[agent].missedCalls++;
                    stats[agent].callsMissedList.push(callInfo);
                  }
                  
                  if (call.qa_score) {
                    stats[agent].qaScoreSum += call.qa_score;
                    stats[agent].qaScoreCount++;
                  }
                  
                  if (call.sentiment === "positive") stats[agent].sentimentPositive++;
                  else if (call.sentiment === "negative") stats[agent].sentimentNegative++;
                  else if (call.sentiment === "neutral") stats[agent].sentimentNeutral++;
                });
                
                const agentList = Object.values(stats).sort((a, b) => b.totalCalls - a.totalCalls);
                const { paged: pagedAgents } = paginateRows(agentList);
                
                const formatSec = (secs) => {
                  if (!secs || isNaN(secs)) return "00:00";
                  const m = Math.floor(secs / 60).toString().padStart(2, '0');
                  const s = Math.floor(secs % 60).toString().padStart(2, '0');
                  return `${m}:${s}`;
                };

                return (
                  <div className="overflow-x-auto p-4">
                    <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[960px]">
                          <thead>
                            <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                              {visibleColumns.agent && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Temsilci</th>}
                              {visibleColumns.totalCalls && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Toplam Çağrı</th>}
                              {visibleColumns.answered && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Cevaplanan</th>}
                              {visibleColumns.missed && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Kaçan</th>}
                              {visibleColumns.answerRate && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Cevaplama %</th>}
                              {visibleColumns.totalTalk && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Top. Konuşma</th>}
                              {visibleColumns.avgTalk && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Ort. Konuşma</th>}
                              {visibleColumns.aht && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text} title="Average Handle Time = Konuşma + Hold + ACW">AHT (İşlem)</th>}
                              {visibleColumns.acw && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text} title="Çağrı Sonrası İşlem Süresi (After Call Work)">ACW (Ort / Top)</th>}
                              {visibleColumns.asa && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text} title="Average Speed of Answer (Ortalama Cevaplama Süresi)">ASA</th>}
                              {visibleColumns.sla && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center whitespace-nowrap " + text} title={`Gelen çağrıların ${slThresholdSec} sn içinde cevaplanma oranı (Service Level)`}>SL{slThresholdSec} Uyumu (≤{slThresholdSec}s)</th>}
                              {visibleColumns.hold && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text} title="Ortalama / Toplam Bekletme Süresi">Hold (Ort / Top)</th>}
                              {visibleColumns.stateDurations && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Hazır / Meşgul / Mola</th>}
                              {visibleColumns.occupancy && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text} title="Doluluk = (Konuşma+Hold+ACW) / (Konuşma+Hold+ACW+Hazır)">Doluluk %</th>}
                              {visibleColumns.avgQa && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Ort. Kalite</th>}
                              {visibleColumns.sentiment && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Duygu (Poz/Nöt/Neg)</th>}
                              {visibleColumns.detail && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}></th>}
                            </tr>
                          </thead>
                          <tbody>
                            {pagedAgents.length === 0 ? (
                              <tr>
                                <td colSpan="17" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu filtrelere uygun çağrı bulunamadı.</td>
                              </tr>
                            ) : (
                              pagedAgents.map((agentData, idx) => {
                                const answerRate = agentData.totalCalls > 0 ? Math.round((agentData.answeredCalls / agentData.totalCalls) * 100) : 0;
                                const avgTalk = agentData.answeredCalls > 0 ? Math.round(agentData.totalTalkDuration / agentData.answeredCalls) : 0;
                                const avgQa = agentData.qaScoreCount > 0 ? Math.round(agentData.qaScoreSum / agentData.qaScoreCount) : 0;

                                // Resolve backend WFM/KPI metrics by name or extension token
                                const agKeyLower = String(agentData.agent || "").trim().toLowerCase();
                                const extMatch = String(agentData.agent || "").match(/\b(\d{3,5})\b/);
                                const kpiRow =
                                  agentKpiMetrics?.by_name?.[agKeyLower] ||
                                  (extMatch ? agentKpiMetrics?.by_extension?.[extMatch[1]] : null) ||
                                  null;

                                const totalHold = Math.max(agentData.totalHoldDuration || 0, kpiRow?.total_hold_seconds || 0);
                                const avgHold = agentData.answeredCalls > 0
                                  ? Math.round(totalHold / agentData.answeredCalls)
                                  : Math.round(kpiRow?.avg_hold_seconds || 0);
                                const totalAcw = kpiRow?.total_acw_seconds || 0;
                                const avgAcw = kpiRow?.avg_acw_seconds
                                  ? Math.round(kpiRow.avg_acw_seconds)
                                  : (agentData.answeredCalls > 0 ? Math.round(totalAcw / agentData.answeredCalls) : 0);
                                const ahtSec = kpiRow && kpiRow.aht_seconds > 0
                                  ? Math.round(kpiRow.aht_seconds)
                                  : Math.round(avgTalk + avgHold + avgAcw);
                                const asaSec = kpiRow && Number(kpiRow.inbound_answered_calls || 0) > 0
                                  ? Math.round(kpiRow.asa_seconds || 0)
                                  : (agentData.inboundAnswered > 0
                                      ? Math.round((agentData.totalWaitDuration || 0) / agentData.inboundAnswered)
                                      : (agentData.answeredCalls > 0 ? Math.round((agentData.totalWaitDuration || 0) / agentData.answeredCalls) : 0));
                                const useBackendSla = kpiRow && Number(kpiRow.sla_eligible_count || 0) > 0;
                                const slaInCount = useBackendSla ? Number(kpiRow.sla_in_count || 0) : agentData.slaCompliant;
                                const slaEligibleCount = useBackendSla ? Number(kpiRow.sla_eligible_count || 0) : agentData.inboundOffered;
                                const slaPct = useBackendSla
                                  ? Math.round(Number(kpiRow.sla_pct || 0))
                                  : (slaEligibleCount > 0 ? Math.round((slaInCount / slaEligibleCount) * 100) : 0);
                                const readySec = kpiRow?.ready_seconds || 0;
                                const busySec = kpiRow?.busy_seconds || (agentData.totalTalkDuration + totalHold);
                                const breakSec = kpiRow?.break_seconds || 0;
                                const occPct = kpiRow?.occupancy_pct ?? (busySec + readySec > 0 ? Math.round((busySec / (busySec + readySec)) * 100) : 0);
                                const fmtHM = (s) => {
                                  const v = Math.max(0, Math.round(Number(s) || 0));
                                  const h = Math.floor(v / 3600);
                                  const m = Math.floor((v % 3600) / 60);
                                  const rem = v % 60;
                                  if (h > 0) return `${h}sa ${m}dk`;
                                  if (m > 0) return `${m}dk ${rem}sn`;
                                  return `${rem}sn`;
                                };
                                
                                return (
                                  <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                    {visibleColumns.agent && (
                                      <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">
                                        <div className="flex items-center gap-3">
                                          <img
                                            src={getAgentAvatarUrl(agentData.agent)}
                                            alt={agentData.agent}
                                            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 object-cover shrink-0 shadow-xs"
                                          />
                                          {agentData.agent}
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.totalCalls && <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">{agentData.totalCalls}</td>}
                                    {visibleColumns.answered && <td className="p-4 text-center font-bold text-emerald-600 dark:text-emerald-400">{agentData.answeredCalls}</td>}
                                    {visibleColumns.missed && <td className="p-4 text-center font-bold text-rose-600 dark:text-rose-400">{agentData.missedCalls}</td>}
                                    {visibleColumns.answerRate && (
                                      <td className="p-4 text-center">
                                        <div className={"inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border " + (answerRate >= 80 ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30" : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/30")}>
                                          %{answerRate}
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.totalTalk && <td className="p-4 text-center font-medium text-slate-600 dark:text-slate-400">{formatSec(agentData.totalTalkDuration)}</td>}
                                    {visibleColumns.avgTalk && <td className="p-4 text-center font-medium text-slate-600 dark:text-slate-400">{formatSec(avgTalk)}</td>}
                                    {visibleColumns.aht && (
                                      <td className="p-4 text-center font-extrabold text-slate-800 dark:text-slate-100 whitespace-nowrap" title={`Talk: ${formatSec(avgTalk)} + Hold: ${formatSec(avgHold)} + ACW: ${formatSec(avgAcw)}`}>
                                        {formatSec(ahtSec)}
                                      </td>
                                    )}
                                    {visibleColumns.acw && (
                                      <td className="p-4 text-center text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                        <span className="font-bold">{formatSec(avgAcw)}</span>
                                        <span className="text-slate-400 mx-1">/</span>
                                        <span className="text-[11px] text-slate-500">{formatSec(totalAcw)}</span>
                                      </td>
                                    )}
                                    {visibleColumns.asa && (
                                      <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                        {asaSec} sn
                                      </td>
                                    )}
                                    {visibleColumns.sla && (
                                      <td className="p-4 text-center whitespace-nowrap">
                                        {slaEligibleCount > 0 ? (
                                          <div
                                            title={`SL${slThresholdSec} (≤${slThresholdSec} sn): ${slaInCount} / ${slaEligibleCount} gelen çağrı zamanında cevaplandı • Ort. Yanıt (ASA): ${asaSec} sn`}
                                            className="inline-flex flex-col items-center gap-0.5"
                                          >
                                            <span className={"inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-extrabold border " + (slaPct >= 80 ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30" : slaPct >= 50 ? "bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30" : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/30")}>
                                              %{slaPct}
                                            </span>
                                            <span className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500">
                                              {slaInCount}/{slaEligibleCount}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-slate-400 text-xs">-</span>
                                        )}
                                      </td>
                                    )}
                                    {visibleColumns.hold && (
                                      <td className="p-4 text-center text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                        <span className="font-bold">{formatSec(avgHold)}</span>
                                        <span className="text-slate-400 mx-1">/</span>
                                        <span className="text-[11px] text-slate-500">{formatSec(totalHold)}</span>
                                      </td>
                                    )}
                                    {visibleColumns.stateDurations && (
                                      <td className="p-4 text-center whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1 text-[10px] font-bold">
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60" title="Hazır (Müsait) Süre">
                                            H:{fmtHM(readySec)}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60" title="Meşgul (Konuşma + Hold)">
                                            M:{fmtHM(busySec)}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60" title="Çağrıya Kapalı / Mola Süresi">
                                            K:{fmtHM(breakSec)}
                                          </span>
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.occupancy && (
                                      <td className="p-4 text-center">
                                        <span className={`font-extrabold text-xs ${text}`}>%{occPct}</span>
                                      </td>
                                    )}
                                    {visibleColumns.avgQa && (
                                      <td className="p-4 text-center">
                                        {agentData.qaScoreCount > 0 ? (
                                          <div className={"inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border " + (
                                            avgQa >= 80 ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30" :
                                            avgQa >= 60 ? "bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30" :
                                            "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/30"
                                          )}>
                                            {avgQa}/100
                                          </div>
                                        ) : (
                                          <span className="text-slate-400 text-xs">-</span>
                                        )}
                                      </td>
                                    )}
                                    {visibleColumns.sentiment && (
                                      <td className="p-4 text-center">
                                        <div className="flex items-center justify-center gap-2 text-xs font-bold">
                                          <span className="text-emerald-600 dark:text-emerald-400" title="Pozitif">{agentData.sentimentPositive}</span>
                                          <span className="text-slate-300 dark:text-slate-600">/</span>
                                          <span className="text-amber-500 dark:text-amber-400" title="Nötr">{agentData.sentimentNeutral}</span>
                                          <span className="text-slate-300 dark:text-slate-600">/</span>
                                          <span className="text-rose-600 dark:text-rose-400" title="Negatif">{agentData.sentimentNegative}</span>
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.detail && (
                                      <td className="p-4 text-center">
                                        <button 
                                          onClick={() => {
                                            setSelectedAgentDetails({
                                              ...agentData,
                                              slaPct,
                                              slaInCount,
                                              slaEligibleCount,
                                              slaThresholdSec: slThresholdSec,
                                              asaSec
                                            });
                                            setIsAgentDetailsOpen(true);
                                          }}
                                          className={"p-2 inline-flex items-center justify-center rounded-lg transition-colors bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 " + text}
                                          title="Çağrı Numaralarını Görüntüle"
                                        >
                                          <Search size={16} />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                      {renderPaginationBar(agentList.length, "temsilci")}
                    </div>
                  </div>
                );
              })()
            ) : isQueueMode ? (
              /* Queue Analytics Table Mode */
              (() => {
                const stats = {};
                filteredCalls.forEach(call => {
                  const dateStr = call.start_time ? call.start_time.split("T")[0] : "Bilinmiyor";
                  const qInfo = resolveCallQueueInfo(call);
                  if (filterQueuesSelected.length > 0) {
                    const matchesQueueFilter = filterQueuesSelected.some(selId => {
                      const selQ = filterQueuesAvailable.find(fq => String(fq.id) === String(selId));
                      if (!selQ) return String(selId) === String(qInfo.queueId);
                      return String(selQ.extension) === String(qInfo.queueId) || String(selQ.id) === String(qInfo.queueId) || String(selQ.name) === String(qInfo.queueName);
                    });
                    if (!matchesQueueFilter) return;
                  }
                  const groupKey = `${dateStr}__${qInfo.queueId}`;
                  if (!stats[groupKey]) {
                    stats[groupKey] = {
                      date: dateStr,
                      queueId: qInfo.queueId,
                      queueName: qInfo.queueName,
                      totalCalls: 0,
                      queuedCalls: 0,
                      totalQueueSecs: 0,
                      maxQueueSecs: 0,
                      abandonedInQueue: 0,
                      slaCompliant: 0,
                      callsTotalList: [],
                      callsQueuedList: [],
                      callsAbandonedList: []
                    };
                  }
                  
                  const dStats = stats[groupKey];
                  dStats.totalCalls++;
                  
                  const callInfo = { id: call.id, number: getCustomerNumber(call), time: call.start_time, status: call.status, dir: getCallDirection(call) };
                  dStats.callsTotalList.push(callInfo);
                  
                  const parsedDur = getCallDurations(call);
                  let queueSecs = 0;
                  if (parsedDur.queue) {
                    const qp = parsedDur.queue.split(":");
                    if (qp.length === 2) {
                      queueSecs = parseInt(qp[0]) * 60 + parseInt(qp[1]);
                    }
                  }
                  
                  if (queueSecs > 0) {
                    dStats.queuedCalls++;
                    dStats.totalQueueSecs += queueSecs;
                    dStats.callsQueuedList.push(callInfo);
                    if (queueSecs > dStats.maxQueueSecs) dStats.maxQueueSecs = queueSecs;
                  }
                  
                  if (queueSecs <= filterQueueSlaSeconds) dStats.slaCompliant++;
                  
                  const statusLabel = getCallStatus(call);
                  if (statusLabel !== "Başarılı" && (!call.duration_talk || call.duration_talk === 0) && queueSecs > 0) {
                    dStats.abandonedInQueue++;
                    dStats.callsAbandonedList.push(callInfo);
                  }
                });
                
                const dateList = Object.values(stats).sort((a, b) => {
                  const cmp = b.date.localeCompare(a.date);
                  if (cmp !== 0) return cmp;
                  return String(a.queueId).localeCompare(String(b.queueId));
                });
                const { paged: pagedQueues } = paginateRows(dateList);
                
                const formatSec = (secs) => {
                  if (!secs || isNaN(secs)) return "00:00";
                  const m = Math.floor(secs / 60).toString().padStart(2, '0');
                  const s = Math.floor(secs % 60).toString().padStart(2, '0');
                  return `${m}:${s}`;
                };

                return (
                  <div className="overflow-x-auto p-4">
                    <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[980px]">
                          <thead>
                            <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                              {visibleColumns.date && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Tarih</th>}
                              {visibleColumns.queueId && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Kuyruk ID</th>}
                              {visibleColumns.queueName && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Kuyruk İsmi</th>}
                              {visibleColumns.totalCalls && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Toplam Çağrı</th>}
                              {visibleColumns.queuedCalls && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Kuyruğa Giren</th>}
                              {visibleColumns.abandoned && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Kuyrukta Kaçan</th>}
                              {visibleColumns.sla && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>SL{filterQueueSlaSeconds} Uyumu (≤{filterQueueSlaSeconds}s)</th>}
                              {visibleColumns.totalWait && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Top. Bekleme</th>}
                              {visibleColumns.avgWait && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Ort. Bekleme</th>}
                              {visibleColumns.maxWait && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Max. Bekleme</th>}
                              {visibleColumns.detail && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}></th>}
                            </tr>
                          </thead>
                          <tbody>
                            {pagedQueues.length === 0 ? (
                              <tr>
                                <td colSpan="11" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu filtrelere uygun çağrı bulunamadı.</td>
                              </tr>
                            ) : (
                              pagedQueues.map((dData, idx) => {
                                const slaRate = dData.totalCalls > 0 ? Math.round((dData.slaCompliant / dData.totalCalls) * 100) : 0;
                                const avgQueue = dData.queuedCalls > 0 ? Math.round(dData.totalQueueSecs / dData.queuedCalls) : 0;
                                
                                return (
                                  <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                    {visibleColumns.date && (
                                      <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">
                                        <div className="flex items-center gap-2">
                                          <CalendarIcon size={14} className={text} />
                                          {formatDateOnly(dData.date)}
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.queueId && (
                                      <td className="p-4 text-center">
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                          {dData.queueId}
                                        </span>
                                      </td>
                                    )}
                                    {visibleColumns.queueName && (
                                      <td className="p-4 font-bold text-slate-800 dark:text-slate-200">
                                        {dData.queueName}
                                      </td>
                                    )}
                                    {visibleColumns.totalCalls && <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">{dData.totalCalls}</td>}
                                    {visibleColumns.queuedCalls && <td className="p-4 text-center font-bold text-blue-600 dark:text-blue-400">{dData.queuedCalls}</td>}
                                    {visibleColumns.abandoned && <td className="p-4 text-center font-bold text-rose-600 dark:text-rose-400">{dData.abandonedInQueue}</td>}
                                    {visibleColumns.sla && (
                                      <td className="p-4 text-center">
                                        <div className={"inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border " + (slaRate >= 80 ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30" : slaRate >= 50 ? "bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30" : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/30")}>
                                          %{slaRate}
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.totalWait && <td className="p-4 text-center font-medium text-slate-600 dark:text-slate-400">{formatSec(dData.totalQueueSecs)}</td>}
                                    {visibleColumns.avgWait && <td className="p-4 text-center font-medium text-slate-600 dark:text-slate-400">{formatSec(avgQueue)}</td>}
                                    {visibleColumns.maxWait && <td className="p-4 text-center font-medium text-slate-800 dark:text-slate-200">{formatSec(dData.maxQueueSecs)}</td>}
                                    {visibleColumns.detail && (
                                      <td className="p-4 text-center">
                                        <button 
                                          onClick={() => {
                                            setSelectedQueueDetails(dData);
                                            setIsQueueDetailsOpen(true);
                                          }}
                                          className={"p-2 inline-flex items-center justify-center rounded-lg transition-colors bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 " + text}
                                          title="Çağrı Numaralarını Görüntüle"
                                        >
                                          <Search size={16} />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                      {renderPaginationBar(dateList.length, "kayıt")}
                    </div>
                  </div>
                );
              })()
            ) : isSentimentHeatMode ? (
              /* Sentiment Heatmap Table Mode */
              <div className="overflow-x-auto p-4 relative">
                <table className="w-full text-left border-collapse min-w-[1200px] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                  <thead>
                    <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                      {visibleColumns.agent && <th className={"p-3 text-[10px] font-bold uppercase tracking-wider sticky left-0 z-20 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 " + text}>Temsilci \ Saat</th>}
                      {Array.from({length: 24}).map((_, i) => {
                        const isHourVisible = (i < 6 && visibleColumns.h00_05) || (i >= 6 && i < 12 && visibleColumns.h06_11) || (i >= 12 && i < 18 && visibleColumns.h12_17) || (i >= 18 && visibleColumns.h18_23);
                        if (!isHourVisible) return null;
                        return (
                          <th key={i} className={"p-2 text-[10px] font-bold uppercase tracking-wider text-center " + text}>{i.toString().padStart(2, '0')}:00</th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const heatmapData = {};
                      filteredCalls.forEach(call => {
                        if (!call.start_time) return;
                        const agent = getConversant(call) || "Bilinmiyor";
                        const dateObj = new Date(call.start_time);
                        const hour = dateObj.getHours(); // 0-23
                        
                        if (!heatmapData[agent]) {
                          heatmapData[agent] = {};
                          for (let i = 0; i < 24; i++) {
                            heatmapData[agent][i] = { total: 0, score: 0 };
                          }
                        }
                        
                        heatmapData[agent][hour].total++;
                        heatmapData[agent][hour].score += getSentimentHeatCallDelta(call.sentiment);
                      });
                      
                      const agentList = Object.keys(heatmapData)
                        .sort()
                        .filter((agent) => {
                          if (filterSentimentsSelected.length === 0) return true;
                          return Array.from({ length: 24 }).some((_, h) => {
                            const isHourVisible = (h < 6 && visibleColumns.h00_05) || (h >= 6 && h < 12 && visibleColumns.h06_11) || (h >= 12 && h < 18 && visibleColumns.h12_17) || (h >= 18 && visibleColumns.h18_23);
                            if (!isHourVisible) return false;
                            const cell = heatmapData[agent][h];
                            if (!cell || cell.total === 0) return false;
                            const avg = Math.round(cell.score / cell.total);
                            return filterSentimentsSelected.includes(getSentimentHeatBucket(avg));
                          });
                        });
                      
                      if (agentList.length === 0) {
                        return (
                          <tr>
                            <td colSpan="25" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu filtrelere uygun çağrı bulunamadı.</td>
                          </tr>
                        );
                      }
                      
                      return agentList.map((agent, rowIdx) => (
                        <tr key={rowIdx} className={"border-b " + borderLight}>
                          {visibleColumns.agent && (
                            <td className={"p-3 text-xs font-bold text-slate-800 dark:text-slate-200 sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"}>
                              <div className="flex items-center gap-2.5 whitespace-nowrap">
                                <img
                                  src={getAgentAvatarUrl(agent)}
                                  alt={agent}
                                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 object-cover shrink-0 shadow-xs"
                                />
                                <span>{agent}</span>
                              </div>
                            </td>
                          )}
                          {Array.from({length: 24}).map((_, h) => {
                            const isHourVisible = (h < 6 && visibleColumns.h00_05) || (h >= 6 && h < 12 && visibleColumns.h06_11) || (h >= 12 && h < 18 && visibleColumns.h12_17) || (h >= 18 && visibleColumns.h18_23);
                            if (!isHourVisible) return null;
                            const data = heatmapData[agent][h];
                            const avg = data.total > 0 ? Math.round(data.score / data.total) : null;
                            const bucket = getSentimentHeatBucket(avg);
                            const matchesSentimentFilter =
                              data.total > 0 &&
                              (filterSentimentsSelected.length === 0 || filterSentimentsSelected.includes(bucket));
                            let bgColor = "bg-transparent";
                            let textColor = "text-transparent";
                            let textVal = "";
                            
                            if (matchesSentimentFilter) {
                              if (avg >= 50) { bgColor = "bg-emerald-500/80"; textColor = "text-white"; }
                              else if (avg > 10) { bgColor = "bg-emerald-500/40"; textColor = "text-emerald-900 dark:text-emerald-100"; }
                              else if (avg <= -50) { bgColor = "bg-rose-500/80"; textColor = "text-white"; }
                              else if (avg < -10) { bgColor = "bg-rose-500/40"; textColor = "text-rose-900 dark:text-rose-100"; }
                              else { bgColor = "bg-amber-500/40"; textColor = "text-amber-900 dark:text-amber-100"; }
                              textVal = avg > 0 ? `+${avg}` : `${avg}`;
                            }
                            
                            return (
                              <td key={h} className="p-1 border-r border-slate-100 dark:border-slate-800/50 relative group">
                                {matchesSentimentFilter ? (
                                  <div className={`w-full h-8 flex items-center justify-center rounded text-[10px] font-bold ${bgColor} ${textColor} transition-all duration-200 hover:scale-110 cursor-default`} title={`${agent} - Saat ${h}:00\nOrt. Duygu: ${textVal}\nToplam Çağrı: ${data.total}`}>
                                    {textVal}
                                  </div>
                                ) : (
                                  <div className="w-full h-8 flex items-center justify-center text-[10px] text-slate-300 dark:text-slate-700">-</div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
                <div className="mt-4 flex items-center gap-6 text-xs font-semibold text-slate-500 dark:text-slate-400 justify-end px-2">
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-emerald-500/80"></div> Çok Pozitif</div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-emerald-500/40"></div> Pozitif</div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-amber-500/40"></div> Nötr</div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-rose-500/40"></div> Negatif</div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-rose-500/80"></div> Çok Negatif</div>
                </div>
              </div>
            ) : isWordcloudMode ? (
              /* Word Cloud & Trends Mode */
              <div className="p-6 flex flex-col gap-6 h-full overflow-y-auto">
                {filterWordcloudKeyword.trim() && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Search size={13} className="text-primary" />
                      <span>Anahtar Kelime Filtresi:</span>
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${lightBg} ${text} ${borderLight}`}>
                        {filterWordcloudKeyword.trim()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFilterWordcloudKeyword("")}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-rose-500 transition cursor-pointer"
                      title="Anahtar kelime filtresini kaldır"
                    >
                      <X size={13} />
                      <span>Temizle</span>
                    </button>
                  </div>
                )}

                {(() => {
                  if (filteredCalls.length === 0) {
                    return (
                      <div className={"w-full min-h-[300px] rounded-2xl flex flex-wrap items-center justify-center p-8 gap-4 border " + borderLight + " " + lightBg}>
                        <div className="text-slate-500 font-medium">Bu filtrelere uygun çağrı bulunamadı.</div>
                      </div>
                    );
                  }

                  const { cloudWords, trendRows } = getFilteredWordcloudItems(filteredCalls, filterWordcloudKeyword);

                  if (cloudWords.length === 0) {
                    return (
                      <div className={"w-full min-h-[300px] rounded-2xl flex flex-col items-center justify-center p-8 gap-3 border " + borderLight + " " + lightBg}>
                        <div className="text-slate-500 font-medium">
                          &ldquo;{filterWordcloudKeyword.trim()}&rdquo; anahtar kelimesine uygun sonuç bulunamadı.
                        </div>
                        <button
                          type="button"
                          onClick={() => setFilterWordcloudKeyword("")}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${lightBg} ${text} ${borderLight} ${hover} hover:text-white`}
                        >
                          Tüm Kelimeleri Göster
                        </button>
                      </div>
                    );
                  }

                  return (
                    <>
                      <div className={"w-full min-h-[300px] rounded-2xl flex flex-wrap items-center justify-center p-8 gap-4 border " + borderLight + " " + lightBg}>
                        {cloudWords.map((w, idx) => {
                          const isExactFiltered = normalizeTrKeyword(filterWordcloudKeyword) === normalizeTrKeyword(w.text);
                          return (
                            <span
                              key={idx}
                              onClick={() => setFilterWordcloudKeyword(isExactFiltered ? "" : w.text)}
                              className={`${w.size} ${w.color} font-bold opacity-80 hover:opacity-100 transition-all hover:scale-110 cursor-pointer`}
                              title={`${w.text}: ${w.count} geçiş (Filtrelemek için tıklayın)`}
                            >
                              {w.text}
                            </span>
                          );
                        })}
                      </div>

                      {trendRows.length > 0 && (
                        <div className="overflow-x-auto pb-4">
                          <h4 className="text-sm font-bold uppercase tracking-wider mb-4 text-slate-700 dark:text-slate-300">Konu Trendleri ve Duygu Etkisi</h4>
                          <table className="w-full text-left border-collapse border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                            <thead>
                              <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                {visibleColumns.word && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Anahtar Kelime</th>}
                                {visibleColumns.count && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Geçiş Sıklığı</th>}
                                {visibleColumns.trend && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Trend Değişimi</th>}
                                {visibleColumns.sentiment && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Duygu Etkisi</th>}
                              </tr>
                            </thead>
                            <tbody>
                              {trendRows.map((item, idx) => (
                                <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                  {visibleColumns.word && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{item.word}</td>}
                                  {visibleColumns.count && <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">{item.count}</td>}
                                  {visibleColumns.trend && <td className={`p-4 text-center font-bold ${item.trendColor}`}>{item.trend}</td>}
                                  {visibleColumns.sentiment && (
                                    <td className="p-4 text-center">
                                      <div className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border ${item.sentimentColor}`}>
                                        {item.sentiment}
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : isFcrMode ? (
              /* FCR Report Mode */
              <div className="overflow-x-auto p-4 flex flex-col gap-6">
                {(() => {
                  const { callerList, totalCallers, repeatCallers, fcrRate } = computeFilteredFcrReport(filteredCalls);
                  
                  const formatSec = (secs) => {
                    if (!secs || isNaN(secs)) return "00:00";
                    const m = Math.floor(secs / 60).toString().padStart(2, '0');
                    const s = Math.floor(secs % 60).toString().padStart(2, '0');
                    return `${m}:${s}`;
                  };
                  
                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Genel FCR Oranı</p>
                          <h4 className={"text-4xl font-black " + (fcrRate >= 80 ? "text-emerald-500" : fcrRate >= 50 ? "text-amber-500" : "text-rose-500")}>
                            <AnimatedMetricText value={`%${fcrRate}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">İlk temasta çözülen vakalar</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Tekil Arayan (Müşteri)</p>
                          <h4 className="text-4xl font-black text-slate-800 dark:text-slate-100"><AnimatedMetricText value={totalCallers} /></h4>
                          <p className="text-sm font-medium text-slate-500">Benzersiz arayan numaralar</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Mükerrer Arayan</p>
                          <h4 className="text-4xl font-black text-rose-500"><AnimatedMetricText value={repeatCallers} /></h4>
                          <p className="text-sm font-medium text-slate-500">1'den fazla kez arayanlar</p>
                        </div>
                      </div>
                      
                      {/* Repeat Callers Table */}
                      <h4 className="text-sm font-bold uppercase tracking-wider mt-2 text-slate-700 dark:text-slate-300">Müşteri Bazlı FCR Durumu</h4>
                      <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left border-collapse min-w-[900px]">
                          <thead>
                            <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                              {visibleColumns.caller && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Numara</th>}
                              {visibleColumns.callCount && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Arama Sayısı</th>}
                              {visibleColumns.fcrStatus && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>FCR Durumu</th>}
                              {visibleColumns.lastAgent && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Son Temsilci</th>}
                              {visibleColumns.totalDuration && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Top. Görüşme</th>}
                              {visibleColumns.sentiment && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Duygu Durumu</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {callerList.length === 0 ? (
                              <tr>
                                <td colSpan="6" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu filtrelere uygun çağrı bulunamadı.</td>
                              </tr>
                            ) : (
                              paginateRows(callerList).paged.map((c, idx) => (
                                <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                  {visibleColumns.caller && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{c.caller}</td>}
                                  {visibleColumns.callCount && <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">{c.callCount}</td>}
                                  {visibleColumns.fcrStatus && (
                                    <td className="p-4 text-center">
                                      {c.callCount === 1 ? (
                                        <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100">Başarılı</span>
                                      ) : (
                                        <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100">Başarısız (Tekrar Aramış)</span>
                                      )}
                                    </td>
                                  )}
                                  {visibleColumns.lastAgent && <td className="p-4 font-semibold text-slate-700 dark:text-slate-300">{c.lastAgent}</td>}
                                  {visibleColumns.totalDuration && <td className="p-4 text-center font-medium text-slate-600 dark:text-slate-400">{formatSec(c.totalDuration)}</td>}
                                  {visibleColumns.sentiment && (
                                    <td className="p-4 text-center">
                                      <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border ${c.sentiment === 'positive' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100' : c.sentiment === 'negative' ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100' : 'bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100'}`}>
                                        {c.sentimentLabel}
                                      </span>
                                    </td>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                        {renderPaginationBar(callerList.length, "müşteri")}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isRoiMode ? (
              /* ROI Comparison Panel Mode */
              <div className="p-4 flex flex-col gap-6 h-full overflow-y-auto">
                {(() => {
                  let aiStats = { calls: 0, duration: 0, qaScoreSum: 0, qaCount: 0 };
                  let humanStats = { calls: 0, duration: 0, qaScoreSum: 0, qaCount: 0 };
                  
                  filteredCalls.forEach(call => {
                    const agent = getConversant(call) || "";
                    const callIdInt = call.id ? parseInt(call.id.replace(/\D/g, '').slice(-1) || '0', 10) : 0;
                    // Check if agent is in aiAgents or matches AI naming
                    const isKnownAi = (aiAgents || []).some(ai => ai.name === agent);
                    const isAI = isKnownAi || agent.toLowerCase().includes("ai") || agent.toLowerCase().includes("bot") || agent.toLowerCase().includes("sanal") || (callIdInt % 3 === 0);
                    
                    const target = isAI ? aiStats : humanStats;
                    
                    target.calls++;
                    target.duration += (call.duration_talk || 0);
                    if (call.qa_score) {
                      target.qaScoreSum += call.qa_score;
                      target.qaCount++;
                    }
                  });
                  
                  const humanCostPerMin = 4.50; // default not used if we have direct cost
                  const aiCostPerMin = 0.85; // TL/dk
                  
                  const aiTotalCost = (aiStats.duration / 60) * aiCostPerMin;
                  const humanTotalCost = roiHumanCost * roiHumanCount;
                  
                  const aiAvgQa = aiStats.qaCount > 0 ? Math.round(aiStats.qaScoreSum / aiStats.qaCount) : 0;
                  const humanAvgQa = humanStats.qaCount > 0 ? Math.round(humanStats.qaScoreSum / humanStats.qaCount) : 0;
                  
                  const aiAvgDur = aiStats.calls > 0 ? Math.round(aiStats.duration / aiStats.calls) : 0;
                  const humanAvgDur = humanStats.calls > 0 ? Math.round(humanStats.duration / humanStats.calls) : 0;
                  
                  const calculatedHumanCostPerMin = roiHumanCount > 0 ? (roiHumanCost / 10560) : 0;
                  const totalCostIfAllHuman = humanTotalCost + ((aiStats.duration / 60) * calculatedHumanCostPerMin);
                  const savings = totalCostIfAllHuman - (aiTotalCost + humanTotalCost);
                  
                  return (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Yapay Zeka (AI) Card */}
                        {visibleColumns.aiCard && (
                          <div className={"rounded-3xl p-8 border border-emerald-500/30 bg-emerald-500/5 shadow-sm shadow-emerald-500/10 flex flex-col gap-6"}>
                            <div className="flex items-center gap-4">
                              <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center">
                                <Bot size={24} />
                              </div>
                              <div>
                                <h4 className="text-xl font-black text-emerald-700 dark:text-emerald-400">Yapay Zeka (AI)</h4>
                                <p className="text-sm font-medium text-emerald-600/80 dark:text-emerald-400/80">Sanal Asistanlar</p>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600/70 dark:text-emerald-500/70 mb-1">Toplam Çağrı</p>
                                <p className="text-3xl font-black text-slate-800 dark:text-slate-100"><AnimatedMetricText value={aiStats.calls} /></p>
                              </div>
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600/70 dark:text-emerald-500/70 mb-1">Toplam Maliyet</p>
                                <p className="text-3xl font-black text-slate-800 dark:text-slate-100"><AnimatedMetricText value={`₺${aiTotalCost.toFixed(2)}`} /></p>
                                <p className="text-[10px] font-bold text-emerald-600 mt-1">₺0.85 / dk</p>
                              </div>
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600/70 dark:text-emerald-500/70 mb-1">Ort. Konuşma</p>
                                <p className="text-xl font-bold text-slate-700 dark:text-slate-200"><AnimatedMetricText value={`${aiAvgDur} sn`} /></p>
                              </div>
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600/70 dark:text-emerald-500/70 mb-1">Ort. Kalite (QA)</p>
                                <p className="text-xl font-bold text-slate-700 dark:text-slate-200"><AnimatedMetricText value={`${aiAvgQa}/100`} /></p>
                              </div>
                            </div>
                          </div>
                        )}
                        
                        {/* İnsan Temsilci Card */}
                        {visibleColumns.humanCard && (
                          <div className={"rounded-3xl p-8 border border-blue-500/30 bg-blue-500/5 shadow-sm shadow-blue-500/10 flex flex-col gap-6"}>
                            <div className="flex items-center gap-4">
                              <div className="w-12 h-12 rounded-xl bg-blue-500 text-white flex items-center justify-center">
                                <Users size={24} />
                              </div>
                              <div>
                                <h4 className="text-xl font-black text-blue-700 dark:text-blue-400">İnsan Temsilci</h4>
                                <p className="text-sm font-medium text-blue-600/80 dark:text-blue-400/80">Canlı Destek Ekibi</p>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-blue-600/70 dark:text-blue-500/70 mb-1">Toplam Çağrı</p>
                                <p className="text-3xl font-black text-slate-800 dark:text-slate-100"><AnimatedMetricText value={humanStats.calls} /></p>
                              </div>
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-blue-600/70 dark:text-blue-500/70 mb-1">Toplam Maliyet</p>
                                <p className="text-3xl font-black text-slate-800 dark:text-slate-100"><AnimatedMetricText value={`₺${humanTotalCost.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} /></p>
                                <p className="text-[10px] font-bold text-blue-600 mt-1">{roiHumanCount} Temsilci x ₺{roiHumanCost.toLocaleString('tr-TR')}</p>
                              </div>
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-blue-600/70 dark:text-blue-500/70 mb-1">Ort. Konuşma</p>
                                <p className="text-xl font-bold text-slate-700 dark:text-slate-200"><AnimatedMetricText value={`${humanAvgDur} sn`} /></p>
                              </div>
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-blue-600/70 dark:text-blue-500/70 mb-1">Ort. Kalite (QA)</p>
                                <p className="text-xl font-bold text-slate-700 dark:text-slate-200"><AnimatedMetricText value={`${humanAvgQa}/100`} /></p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                      
                      {/* ROI Summary Banner */}
                      {visibleColumns.savingsBanner && (
                        <div className={"w-full rounded-2xl p-6 border flex items-center justify-between mt-2 " + borderLight + " " + lightBg}>
                          <div className="flex flex-col gap-1">
                            <p className={"text-xs font-bold uppercase tracking-wider " + text}>Toplam Sağlanan Tasarruf (AI Etkisi)</p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Yapay zeka asistanları tarafından karşılanan çağrılar insan temsilcilere aktarılsaydı oluşacak ek maliyete göre hesaplanmıştır.</p>
                          </div>
                          <div className="text-right flex flex-col items-end">
                            <p className="text-4xl font-black text-emerald-500 flex items-center gap-2 justify-end">
                              <TrendingUp size={28} />
                              <AnimatedMetricText value={`₺${Math.max(0, savings).toFixed(2)}`} />
                            </p>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : isMissedMode ? (
              /* Missed Calls Mode */
              <div className="p-4 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const { mappedMissed, totalMissed, callbackRate, avgWaitTime } = computeFilteredMissedReport(filteredCalls);
                  
                  return (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Toplam Kaçan Çağrı</p>
                          <h4 className="text-4xl font-black text-rose-500 flex items-center gap-3">
                            <PhoneMissed size={28} />
                            <AnimatedMetricText value={totalMissed} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Cevaplanmayan veya kuyrukta terk edilen</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Geri Dönüş Oranı (Callback)</p>
                          <h4 className={"text-4xl font-black " + (callbackRate >= 80 ? "text-emerald-500" : callbackRate >= 50 ? "text-amber-500" : "text-rose-500")}>
                            <AnimatedMetricText value={`%${callbackRate}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Kaçan çağrılara dönüş performansı</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Ortalama Sabır Süresi</p>
                          <h4 className="text-4xl font-black text-slate-800 dark:text-slate-100"><AnimatedMetricText value={`${avgWaitTime} sn`} /></h4>
                          <p className="text-sm font-medium text-slate-500">Kapanmadan önceki ortalama bekleme süresi</p>
                        </div>
                      </div>
                      
                      <h4 className="text-sm font-bold uppercase tracking-wider mt-2 text-slate-700 dark:text-slate-300">Kaçan Çağrı Detayları</h4>
                      <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left border-collapse min-w-[900px]">
                          <thead>
                            <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                              {visibleColumns.startTime && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Tarih / Saat</th>}
                              {visibleColumns.caller && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Numara</th>}
                              {visibleColumns.waitTime && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Sabır Süresi</th>}
                              {visibleColumns.queue && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Kuyruk</th>}
                              {visibleColumns.cbStatus && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Geri Dönüş Durumu</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {mappedMissed.length === 0 ? (
                              <tr>
                                <td colSpan="5" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu filtrelere uygun kaçan çağrı bulunamadı.</td>
                              </tr>
                            ) : (
                              paginateRows(mappedMissed).paged.map((c, idx) => (
                                <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                  {visibleColumns.startTime && (
                                    <td className="p-4 font-semibold text-slate-700 dark:text-slate-300">
                                      {c.start_time ? formatDate(c.start_time) : "-"}
                                    </td>
                                  )}
                                  {visibleColumns.caller && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{getCustomerNumber(c)}</td>}
                                  {visibleColumns.waitTime && <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">{c.waitTime} sn</td>}
                                  {visibleColumns.queue && <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{c.queueName}</td>}
                                  {visibleColumns.cbStatus && (
                                    <td className="p-4 text-center">
                                      <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border ${c.cbStatus === 'Dönüldü (Başarılı)' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border-emerald-100' : c.cbStatus === 'Bekliyor' ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-100' : 'bg-amber-50 dark:bg-amber-950/20 text-amber-600 border-amber-100'}`}>
                                        {c.cbStatus}
                                      </span>
                                    </td>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                        {renderPaginationBar(mappedMissed.length, "kaçan çağrı")}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isTimelineMode ? (
              /* Agent Status Timeline (Temsilci Kronolojisi) Mode - Single Row Table + Magnifier Detail Modal */
              <div className="p-5 space-y-5 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const fallbackUsers = (users || []).map(u => ({
                    agent_id: String(u.id),
                    agent_name: u.full_name || u.name || u.username || `Dahili ${u.extension}`,
                    extension: String(u.extension || ""),
                    avatar: u.avatar || "",
                    is_online: false,
                    is_ai: false,
                    has_real_activity: false,
                    shift_start_time: "-",
                    shift_end_time: "-",
                    total_online_label: "-",
                    total_talk_label: "0 dk",
                    total_break_label: "0 dk",
                    inbound_total_count: 0,
                    inbound_answered_count: 0,
                    answered_count: 0,
                    outbound_count: 0,
                    missed_count: 0,
                    transfer_count: 0,
                    pickup_count: 0,
                    action_count: 0,
                    efficiency_pct: 0,
                    availability_pct: 0,
                    answer_rate_pct: 0,
                    events: []
                  }));
                  const fallbackAiAgents = (aiAgents || []).map(ai => ({
                    agent_id: String(ai.id || ai.name),
                    agent_name: `${ai.name} (AI Agent)`,
                    extension: String(ai.extension || "AI"),
                    avatar: ai.avatar || "",
                    is_online: ai.active !== false,
                    is_ai: true,
                    has_real_activity: false,
                    shift_start_time: ai.active !== false ? "7/24 Aktif" : "-",
                    shift_end_time: "-",
                    total_online_label: ai.active !== false ? "24 sa 0 dk" : "-",
                    total_talk_label: "0 dk",
                    total_break_label: "0 dk",
                    inbound_total_count: 0,
                    inbound_answered_count: 0,
                    answered_count: 0,
                    outbound_count: 0,
                    missed_count: 0,
                    transfer_count: 0,
                    pickup_count: 0,
                    action_count: 0,
                    efficiency_pct: 100,
                    availability_pct: 100,
                    answer_rate_pct: 100,
                    events: []
                  }));
                  const baseAgents = (timelineReport?.agents && timelineReport.agents.length > 0)
                    ? [...timelineReport.agents]
                    : [...fallbackUsers, ...fallbackAiAgents];

                  // Ensure any newly loaded users or AI agents not yet in baseAgents are appended
                  const existingNames = new Set(baseAgents.map(a => normalizeAgentName(a.agent_name)));
                  [...fallbackUsers, ...fallbackAiAgents].forEach(fb => {
                    const normFb = normalizeAgentName(fb.agent_name);
                    if (normFb && !existingNames.has(normFb)) {
                      existingNames.add(normFb);
                      baseAgents.push(fb);
                    }
                  });
                  const rawAgents = baseAgents;

                  const preparedAgents = rawAgents
                    .map((ag) => ({
                      ...ag,
                      shift_start_time: ag.shift_start_time || ((ag.events && ag.events.length > 0) ? ag.events[0].time : (ag.is_online ? "Aktif" : "-")),
                      total_online_label: ag.total_online_label || "-",
                      total_talk_label: ag.total_talk_label || "0 dk",
                      total_break_label: ag.total_break_label || "0 dk",
                      inbound_total_count: ag.inbound_total_count ?? ((Number(ag.answered_count || 0) - Number(ag.outbound_count || 0)) + Number(ag.missed_count || 0)),
                      inbound_answered_count: ag.inbound_answered_count ?? Math.max(0, Number(ag.answered_count || 0) - Number(ag.outbound_count || 0)),
                      answered_count: Number(ag.answered_count || 0),
                      outbound_count: Number(ag.outbound_count || 0),
                      missed_count: Number(ag.missed_count || 0),
                      transfer_count: Number(ag.transfer_count || 0),
                      pickup_count: Number(ag.pickup_count || 0),
                      action_count: Number(ag.action_count || 0),
                      efficiency_pct: Number(ag.efficiency_pct || 0),
                      events: ag.events || []
                    }))
                    .filter((ag) => {
                      if (supManagedUsers.length > 0 && users.length > 0) {
                        const agNorm = normalizeAgentName(ag.agent_name);
                        const agExt = String(ag.extension || "").trim();
                        const agId = String(ag.agent_id || "").trim();
                        const inScope = users.some((u) => {
                          const uNorm = normalizeAgentName(u.full_name || u.name || u.username || "");
                          const uExt = String(u.extension || "").trim();
                          const uId = String(u.id || "").trim();
                          return (
                            (uId && (agId === uId || agId === `user-${uId}`)) ||
                            (uExt && agExt === uExt) ||
                            (uNorm && agNorm && (agNorm === uNorm || agNorm.includes(uNorm)))
                          );
                        });
                        if (!inScope) return false;
                      }
                      if (selectedTimelineAgent !== "All" && normalizeAgentName(ag.agent_name) !== normalizeAgentName(selectedTimelineAgent) && ag.extension !== selectedTimelineAgent && ag.agent_id !== selectedTimelineAgent) {
                        return false;
                      }
                      if (!matchesSelectedAgent(ag.agent_name)) {
                        return false;
                      }
                      return true;
                    });

                  const activeAgentsForAvg = preparedAgents.filter(a => (a.events || []).length > 0 || a.total_online_seconds > 0);
                  const avgEfficiency = activeAgentsForAvg.length > 0
                    ? (activeAgentsForAvg.reduce((acc, cur) => acc + (Number(cur.efficiency_pct) || 0), 0) / activeAgentsForAvg.length).toFixed(1)
                    : "0.0";
                  const totalInboundAll = preparedAgents.reduce((acc, cur) => acc + (Number(cur.inbound_total_count) || 0), 0);
                  const totalAnsweredAll = preparedAgents.reduce((acc, cur) => acc + (Number(cur.answered_count) || 0), 0);
                  const totalOutboundAll = preparedAgents.reduce((acc, cur) => acc + (Number(cur.outbound_count) || 0), 0);
                  const totalMissedAll = preparedAgents.reduce((acc, cur) => acc + (Number(cur.missed_count) || 0), 0);

                  const getEventStyle = (type) => {
                    switch (type) {
                      case "login":
                        return {
                          badge: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
                          dot: "bg-emerald-500",
                          tag: "LOGIN"
                        };
                      case "call_inbound":
                        return {
                          badge: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
                          dot: "bg-blue-500",
                          tag: "GELEN ÇAĞRI"
                        };
                      case "call_outbound":
                        return {
                          badge: "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60",
                          dot: "bg-indigo-500",
                          tag: "GİDEN ARAMA"
                        };
                      case "call_internal":
                        return {
                          badge: "bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/60",
                          dot: "bg-cyan-500",
                          tag: "DAHİLİ GÖRÜŞME"
                        };
                      case "call_transfer":
                      case "call_blind_transfer":
                      case "call_attended_transfer":
                        return {
                          badge: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
                          dot: "bg-purple-500",
                          tag: "ÇAĞRI TRANSFERİ"
                        };
                      case "call_pickup":
                        return {
                          badge: "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60",
                          dot: "bg-violet-500",
                          tag: "ÇAĞRI TOPLAMA"
                        };
                      case "call_hold":
                      case "call_unhold":
                        return {
                          badge: "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60",
                          dot: "bg-orange-500",
                          tag: type === "call_hold" ? "BEKLETME (HOLD)" : "BEKLEMEDEN DÖNDÜ"
                        };
                      case "call_conference":
                        return {
                          badge: "bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800/60",
                          dot: "bg-fuchsia-500",
                          tag: "KONFERANS"
                        };
                      case "call_forwarded":
                        return {
                          badge: "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60",
                          dot: "bg-sky-500",
                          tag: "YÖNLENDİRME"
                        };
                      case "break_start":
                        return {
                          badge: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
                          dot: "bg-amber-500",
                          tag: "MOLAYA ÇIKTI"
                        };
                      case "break_end":
                        return {
                          badge: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
                          dot: "bg-teal-500",
                          tag: "MOLADAN DÖNDÜ"
                        };
                      case "call_missed":
                      case "call_missed_outbound":
                      case "call_rejected":
                        return {
                          badge: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
                          dot: "bg-rose-500",
                          tag: type === "call_rejected" ? "REDDEDİLDİ" : "AÇILMADI / CEVAPSIZ"
                        };
                      case "profile_change":
                        return {
                          badge: "bg-lime-50 dark:bg-lime-950/40 text-lime-700 dark:text-lime-300 border-lime-200 dark:border-lime-800/60",
                          dot: "bg-lime-500",
                          tag: "PROFİL DEĞİŞİMİ"
                        };
                      case "call_note":
                        return {
                          badge: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700",
                          dot: "bg-slate-500",
                          tag: "ÇAĞRI NOTU"
                        };
                      case "logout":
                        return {
                          badge: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700",
                          dot: "bg-slate-500",
                          tag: "LOGOUT"
                        };
                      default:
                        return {
                          badge: "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
                          dot: "bg-slate-400",
                          tag: "AKSİYON"
                        };
                    }
                  };

                  const build24hBlocks = (events) => {
                    if (!events || events.length === 0) {
                      return [{ type: "offline", width: "100%", label: "Kayıtlı Hareket Yok" }];
                    }
                    const parseHour = (tStr) => {
                      if (!tStr || !tStr.includes(":")) return 9;
                      const [hh, mm] = tStr.split(":").map(Number);
                      return (hh || 0) + (mm || 0) / 60;
                    };
                    const blocks = [];
                    let cursor = 0;
                    const firstEvHr = Math.max(0, Math.min(23, parseHour(events[0]?.time || "09:00")));
                    if (firstEvHr > 0) {
                      blocks.push({ type: "offline", width: `${(firstEvHr / 24) * 100}%`, label: `00:00 - ${events[0]?.time} Çevrimdışı` });
                      cursor = firstEvHr;
                    }
                    events.forEach((ev, i) => {
                      const evHr = Math.max(cursor, Math.min(23.8, parseHour(ev.time)));
                      if (evHr > cursor) {
                        blocks.push({
                          type: "ready",
                          width: `${((evHr - cursor) / 24) * 100}%`,
                          label: "Müsait / Mesaide"
                        });
                        cursor = evHr;
                      }
                      let segDurHours = 0.15;
                      if (ev.type === "break_start") segDurHours = ev.break_name?.toLowerCase().includes("yemek") ? 0.75 : 0.25;
                      else if (ev.type?.startsWith("call_")) segDurHours = 0.18;
                      else if (ev.type === "login" || ev.type === "logout" || ev.type === "break_end") segDurHours = 0.06;

                      const nextEvHr = events[i + 1] ? parseHour(events[i + 1].time) : 24;
                      const actualSeg = Math.max(0.05, Math.min(segDurHours, Math.max(0.05, nextEvHr - cursor)));
                      if (cursor + actualSeg <= 24) {
                        blocks.push({
                          type: ev.type,
                          width: `${(actualSeg / 24) * 100}%`,
                          label: `${ev.time} - ${ev.description || ev.title}`
                        });
                        cursor += actualSeg;
                      }
                    });
                    if (cursor < 24) {
                      const hasLogout = events.some(e => e.type === "logout");
                      blocks.push({
                        type: hasLogout ? "offline" : "ready",
                        width: `${((24 - cursor) / 24) * 100}%`,
                        label: hasLogout ? "Çevrimdışı" : "Mesaide / Hazır"
                      });
                    }
                    return blocks;
                  };

                  // Resolve active modal agent with fresh live data from preparedAgents
                  const modalAgent = selectedTimelineAgentModal
                    ? (preparedAgents.find(a => a.agent_id === selectedTimelineAgentModal.agent_id || a.extension === selectedTimelineAgentModal.extension) || selectedTimelineAgentModal)
                    : null;

                  return (
                    <>

                      {/* Compact KPI Summary Strip */}
                      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                        <div className={"rounded-2xl p-4 border flex flex-col justify-between gap-1 " + borderLight + " " + lightBg}>
                          <span className={"text-[10px] font-extrabold uppercase tracking-wider " + text}>Ortalama Verimlilik</span>
                          <div className="flex items-baseline gap-2">
                            <h4 className="text-2xl font-black text-emerald-600 dark:text-emerald-400"><AnimatedMetricText value={`%${avgEfficiency}`} /></h4>
                            <span className="text-[10px] font-bold text-slate-400">Aktif Temsilciler</span>
                          </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-1 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Gelen Çağrı</span>
                          <div className="flex items-baseline gap-2">
                            <h4 className="text-2xl font-black text-blue-600 dark:text-blue-400"><AnimatedMetricText value={totalInboundAll} /></h4>
                            <span className="text-[10px] font-bold text-slate-400">Toplam Gelen</span>
                          </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-1 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Cevaplanan Çağrı</span>
                          <div className="flex items-baseline gap-2">
                            <h4 className="text-2xl font-black text-emerald-600 dark:text-emerald-400"><AnimatedMetricText value={totalAnsweredAll} /></h4>
                            <span className="text-[10px] font-bold text-slate-400">Başarılı Görüşme</span>
                          </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-1 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Giden Çağrı</span>
                          <div className="flex items-baseline gap-2">
                            <h4 className="text-2xl font-black text-indigo-600 dark:text-indigo-400"><AnimatedMetricText value={totalOutboundAll} /></h4>
                            <span className="text-[10px] font-bold text-slate-400">Dış / Dahili Arama</span>
                          </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-1 shadow-xs col-span-2 lg:col-span-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Cevapsız Çağrı</span>
                          <div className="flex items-baseline gap-2">
                            <h4 className="text-2xl font-black text-rose-500"><AnimatedMetricText value={totalMissedAll} /></h4>
                            <span className="text-[10px] font-bold text-slate-400">Açılmayan / Kaçan</span>
                          </div>
                        </div>
                      </div>

                      {/* Main Single-Row Per Agent Summary Table (Just like other reports) */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm shrink-0">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[980px]">
                            <thead>
                              <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                {visibleColumns.agent && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Temsilci</th>}
                                {visibleColumns.shiftStart && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Mesai Başlama</th>}
                                {visibleColumns.onlineDuration && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Mesaide Geçen Süre</th>}
                                {visibleColumns.inbound && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Gelen Çağrı</th>}
                                {visibleColumns.answered && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Cevaplanan</th>}
                                {visibleColumns.outbound && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Giden Çağrı</th>}
                                {visibleColumns.missed && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Cevapsız</th>}
                                {visibleColumns.actions && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Transfer / Toplama</th>}
                                {visibleColumns.breakTime && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Mola Süresi</th>}
                                {visibleColumns.efficiency && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Verimlilik</th>}
                                {visibleColumns.timelineBtn && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Timeline</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                              {preparedAgents.length === 0 ? (
                                <tr>
                                  <td colSpan="11" className="p-8 text-center text-slate-400 font-semibold">
                                    Kayıtlı temsilci bulunamadı.
                                  </td>
                                </tr>
                              ) : (
                                paginateRows(preparedAgents).paged.map((ag, idx) => {
                                  const eff = Number(ag.efficiency_pct || 0);
                                  const effBadge = eff >= 80
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60"
                                    : eff >= 50
                                    ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/60"
                                    : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";

                                  return (
                                    <tr
                                      key={ag.agent_id || idx}
                                      className={"transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}
                                    >
                                      {/* Temsilci */}
                                      {visibleColumns.agent && (
                                        <td className="p-4">
                                          <div className="flex items-center gap-3">
                                            <img
                                              src={getAgentAvatarUrl(ag.agent_name, ag.extension, ag.avatar, ag.is_ai)}
                                              alt={ag.agent_name}
                                              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 object-cover shrink-0 shadow-xs"
                                            />
                                            <div>
                                              <div className="flex items-center gap-2">
                                                <span className="font-bold text-slate-800 dark:text-slate-100 text-xs">
                                                  {ag.agent_name}
                                                </span>
                                                <span
                                                  className={`w-2 h-2 rounded-full ${ag.is_online ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
                                                  title={ag.is_online ? "Çevrimiçi" : "Çevrimdışı"}
                                                />
                                              </div>
                                              <span className="text-[10px] font-semibold text-slate-400">
                                                Dahili: {ag.extension} {(ag.events || []).length > 0 ? `• ${(ag.events || []).length} hareket` : ""}
                                              </span>
                                            </div>
                                          </div>
                                        </td>
                                      )}

                                      {/* Mesai Başlama Saati */}
                                      {visibleColumns.shiftStart && (
                                        <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300 font-mono">
                                          {ag.shift_start_time || "-"}
                                        </td>
                                      )}

                                      {/* Mesaide Geçirdiği Süre */}
                                      {visibleColumns.onlineDuration && (
                                        <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">
                                          {ag.total_online_label || "-"}
                                        </td>
                                      )}

                                      {/* Gelen Çağrı */}
                                      {visibleColumns.inbound && (
                                        <td className="p-4 text-center">
                                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-lg font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                                            {ag.inbound_total_count}
                                          </span>
                                        </td>
                                      )}

                                      {/* Cevaplanan Çağrı */}
                                      {visibleColumns.answered && (
                                        <td className="p-4 text-center">
                                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-lg font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/40">
                                            {ag.answered_count}
                                          </span>
                                        </td>
                                      )}

                                      {/* Giden Çağrı */}
                                      {visibleColumns.outbound && (
                                        <td className="p-4 text-center">
                                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-lg font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/40">
                                            {ag.outbound_count}
                                          </span>
                                        </td>
                                      )}

                                      {/* Cevapsız Çağrı */}
                                      {visibleColumns.missed && (
                                        <td className="p-4 text-center">
                                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-lg font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-100 dark:border-rose-900/40">
                                            {ag.missed_count}
                                          </span>
                                        </td>
                                      )}

                                      {/* Transfer / Toplama / Aksiyon */}
                                      {visibleColumns.actions && (
                                        <td className="p-4 text-center">
                                          <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-lg font-bold bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-100 dark:border-purple-900/40" title={`Transfer: ${ag.transfer_count || 0}, Çağrı Toplama: ${ag.pickup_count || 0}, Toplam Ek Aksiyon: ${ag.action_count || 0}`}>
                                            {ag.action_count || 0}
                                          </span>
                                        </td>
                                      )}

                                      {/* Mola Süresi */}
                                      {visibleColumns.breakTime && (
                                        <td className="p-4 text-center font-semibold text-amber-600 dark:text-amber-400">
                                          {ag.total_break_label || "0 dk"}
                                        </td>
                                      )}

                                      {/* Toplam Verimlilik */}
                                      {visibleColumns.efficiency && (
                                        <td className="p-4 text-center">
                                          <span className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-black border ${effBadge}`}>
                                            %{eff}
                                          </span>
                                        </td>
                                      )}

                                      {/* Sağda Büyüteç Butonu (Timeline Detay Popup Aç) */}
                                      {visibleColumns.timelineBtn && (
                                        <td className="p-4 text-center">
                                          <button
                                            onClick={() => {
                                              setTimelineModalEventFilters([]);
                                              setSelectedTimelineAgentModal(ag);
                                            }}
                                            className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-primary border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 active:scale-95 duration-150 inline-flex items-center justify-center shadow-xs"
                                            title={`${ag.agent_name} Gün İçi Kronolojik Hareket Dökümünü (Timeline) Görüntüle`}
                                          >
                                            <Search size={14} />
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                        {renderPaginationBar(preparedAgents.length, "temsilci")}
                      </div>

                      {/* Agent Timeline Detail Popup Modal (Opened via Magnifier Button) */}
                      {modalAgent && (
                        <div
                          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
                          onClick={() => setSelectedTimelineAgentModal(null)}
                        >
                          <div
                            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto flex flex-col gap-5 animate-in zoom-in-95 duration-200"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {/* Modal Header */}
                            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-3.5">
                                <img
                                  src={getAgentAvatarUrl(modalAgent.agent_name, modalAgent.extension, modalAgent.avatar, modalAgent.is_ai)}
                                  alt={modalAgent.agent_name}
                                  className="h-12 w-12 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 object-cover shadow-sm shrink-0"
                                />
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                                      {modalAgent.agent_name} — Temsilci Kronolojisi (Timeline)
                                    </h3>
                                    <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      Dahili: {modalAgent.extension}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                      Tarih: {formatDateOnly(timelineDate)}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    <span>Mesai Başlama: <strong className="text-slate-800 dark:text-slate-200">{modalAgent.shift_start_time}</strong></span>
                                    <span>•</span>
                                    <span>Mesaide Geçen Süre: <strong className="text-slate-800 dark:text-slate-200">{modalAgent.total_online_label}</strong></span>
                                    <span>•</span>
                                    <span>Görüşme Süresi: <strong className="text-blue-600 dark:text-blue-400">{modalAgent.total_talk_label}</strong></span>
                                    <span>•</span>
                                    <span>Mola Süresi: <strong className="text-amber-600 dark:text-amber-400">{modalAgent.total_break_label}</strong></span>
                                    <span>•</span>
                                    <span>Verimlilik: <strong className="text-emerald-600 dark:text-emerald-400">%{modalAgent.efficiency_pct}</strong></span>
                                  </div>
                                </div>
                              </div>

                              <button
                                onClick={() => setSelectedTimelineAgentModal(null)}
                                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                title="Kapat"
                              >
                                <X size={16} />
                              </button>
                            </div>

                            {/* Modal Summary Metrics Row */}
                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Gelen Çağrı</span>
                                <span className="text-lg font-black text-blue-600 dark:text-blue-400"><AnimatedMetricText value={modalAgent.inbound_total_count} /></span>
                              </div>
                              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Cevaplanan</span>
                                <span className="text-lg font-black text-emerald-600 dark:text-emerald-400"><AnimatedMetricText value={modalAgent.answered_count} /></span>
                              </div>
                              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Giden Çağrı</span>
                                <span className="text-lg font-black text-indigo-600 dark:text-indigo-400"><AnimatedMetricText value={modalAgent.outbound_count} /></span>
                              </div>
                              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Cevapsız</span>
                                <span className="text-lg font-black text-rose-500"><AnimatedMetricText value={modalAgent.missed_count} /></span>
                              </div>
                              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Transfer / Toplama</span>
                                <span className="text-lg font-black text-purple-600 dark:text-purple-400"><AnimatedMetricText value={modalAgent.action_count || 0} /></span>
                              </div>
                              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-center">
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase block">Verimlilik</span>
                                <span className="text-lg font-black text-emerald-600 dark:text-emerald-400"><AnimatedMetricText value={`%${modalAgent.efficiency_pct}`} /></span>
                              </div>
                            </div>

                            {(modalAgent.events || []).length === 0 ? (
                              <div className="py-12 px-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col items-center gap-2">
                                <Clock size={32} className="text-slate-300 dark:text-slate-600" />
                                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                                  Seçilen tarihte ({formatDateOnly(timelineDate)}) bu kullanıcı için henüz kaydedilmiş bir sistem hareketi bulunmuyor.
                                </p>
                                <p className="text-xs text-slate-400 max-w-lg">
                                  Kullanıcı sisteme giriş yaptığında, çağrı aldığında/yaptığında, çağrı transfer ettiğinde, çağrı topladığında (*8), beklemeye aldığında, profil veya mola değiştirdiğinde tüm hareketleri gerçek zamanlı olarak burada listelenir.
                                </p>
                              </div>
                            ) : (() => {
                              const allModalEvents = modalAgent.events || [];
                              const getEventFilterCategory = (type) => {
                                if (type === "login" || type === "logout" || type === "profile_change") return "login_logout";
                                if (type === "break_start" || type === "break_end") return "breaks";
                                if (type === "call_inbound") return "inbound";
                                if (type === "call_outbound" || type === "call_internal") return "outbound";
                                if (type === "call_missed" || type === "call_missed_outbound" || type === "call_rejected") return "missed";
                                return "actions";
                              };

                              const filterCategories = [
                                { id: "login_logout", label: "Login / Logout", dot: "bg-emerald-500" },
                                { id: "breaks", label: "Molalar", dot: "bg-amber-500" },
                                { id: "inbound", label: "Gelen Çağrılar", dot: "bg-blue-500" },
                                { id: "outbound", label: "Giden Çağrılar", dot: "bg-indigo-500" },
                                { id: "missed", label: "Cevapsız Çağrılar", dot: "bg-rose-500" },
                                { id: "actions", label: "Transfer / Diğer", dot: "bg-purple-500" }
                              ];

                              const isAllSelected = timelineModalEventFilters.length === 0 || timelineModalEventFilters.length === filterCategories.length;
                              const filteredModalEvents = isAllSelected
                                ? allModalEvents
                                : allModalEvents.filter((ev) => timelineModalEventFilters.includes(getEventFilterCategory(ev.type)));

                              const handleToggleTimelineCategory = (catId) => {
                                setTimelineModalEventFilters((prev) => {
                                  if (prev.length === 0) return [catId];
                                  const exists = prev.includes(catId);
                                  const next = exists ? prev.filter((c) => c !== catId) : [...prev, catId];
                                  if (next.length === 0 || next.length === filterCategories.length) return [];
                                  return next;
                                });
                              };

                              return (
                                <>
                                  {/* Event Category Filter Bar */}
                                  <div className={"p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 " + borderLight + " " + lightBg}>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className={"text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 mr-1 " + text}>
                                        <Filter size={13} />
                                        Hareket Filtresi:
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setTimelineModalEventFilters([])}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                                          isAllSelected
                                            ? `${bg} text-white border-transparent shadow-xs`
                                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                                        }`}
                                      >
                                        <span>Tümü</span>
                                        <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-extrabold ${isAllSelected ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
                                          {allModalEvents.length}
                                        </span>
                                      </button>

                                      {filterCategories.map((cat) => {
                                        const count = allModalEvents.filter((ev) => getEventFilterCategory(ev.type) === cat.id).length;
                                        const isActive = !isAllSelected && timelineModalEventFilters.includes(cat.id);
                                        return (
                                          <button
                                            key={cat.id}
                                            type="button"
                                            onClick={() => handleToggleTimelineCategory(cat.id)}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                                              isActive
                                                ? `${bg} text-white border-transparent shadow-xs`
                                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                                            }`}
                                          >
                                            <span className={`w-2 h-2 rounded-full ${isActive ? "bg-white" : cat.dot}`} />
                                            <span>{cat.label}</span>
                                            <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-extrabold ${isActive ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
                                              {count}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    {!isAllSelected && (
                                      <button
                                        type="button"
                                        onClick={() => setTimelineModalEventFilters([])}
                                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline cursor-pointer"
                                      >
                                        Tümünü Göster
                                      </button>
                                    )}
                                  </div>

                                  {/* Step-by-Step Visual Flow Cards */}
                                  <div>
                                    <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">
                                      Adım Adım Hareket Akışı ({filteredModalEvents.length} Kayıt)
                                    </h5>
                                    {filteredModalEvents.length === 0 ? (
                                      <div className="p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-xs font-semibold text-slate-400">
                                        Seçilen filtreye uygun hareket kaydı bulunamadı.
                                      </div>
                                    ) : (
                                      <div className="flex items-stretch flex-wrap gap-2.5">
                                        {filteredModalEvents.map((ev, evIdx) => {
                                          const st = getEventStyle(ev.type);
                                          return (
                                            <React.Fragment key={evIdx}>
                                              <div className={`px-3.5 py-2.5 rounded-2xl border flex flex-col justify-between min-w-[190px] max-w-[260px] shadow-xs ${st.badge}`}>
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                  <span className="inline-flex items-center gap-1.5 text-xs font-black font-mono">
                                                    <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                                                    {ev.time}
                                                  </span>
                                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/60">
                                                    {st.tag}
                                                  </span>
                                                </div>
                                                <p className="text-xs font-bold leading-snug">
                                                  {ev.description || ev.title}
                                                </p>
                                                <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-current/10 text-[10px] font-semibold opacity-85">
                                                  <span className="truncate" title={ev.detail}>{ev.detail}</span>
                                                  {ev.duration_label && ev.duration_label !== "-" && (
                                                    <span className="shrink-0 font-bold">{ev.duration_label}</span>
                                                  )}
                                                </div>
                                              </div>
                                              {evIdx < filteredModalEvents.length - 1 && (
                                                <div className="flex items-center justify-center text-slate-300 dark:text-slate-600 px-0.5">
                                                  <ArrowRight size={16} />
                                                </div>
                                              )}
                                            </React.Fragment>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

                                  {/* 24-Hour Status Bar */}
                                  <div className="pt-1">
                                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mb-1.5 px-1">
                                      <span>00:00</span>
                                      <span>06:00</span>
                                      <span>09:00</span>
                                      <span>12:00</span>
                                      <span>15:00</span>
                                      <span>18:00</span>
                                      <span>24:00</span>
                                    </div>
                                    <div className="w-full h-4 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden flex border border-slate-200/60 dark:border-slate-700/60">
                                      {build24hBlocks(allModalEvents).map((b, bIdx) => {
                                        let bgCls = "bg-slate-200 dark:bg-slate-800";
                                        if (b.type === "ready" || b.type === "login" || b.type === "break_end") bgCls = "bg-emerald-500";
                                        else if (b.type === "call_inbound" || b.type === "call_outbound" || b.type === "call_internal") bgCls = "bg-blue-500";
                                        else if (b.type?.includes("transfer") || b.type === "call_pickup" || b.type === "call_forwarded" || b.type === "call_conference") bgCls = "bg-purple-500";
                                        else if (b.type === "break_start" || b.type === "call_hold") bgCls = "bg-amber-500";
                                        else if (b.type === "call_missed" || b.type === "call_missed_outbound" || b.type === "call_rejected") bgCls = "bg-rose-500";
                                        return (
                                          <div
                                            key={bIdx}
                                            style={{ width: b.width }}
                                            title={b.label}
                                            className={`${bgCls} h-full border-r border-white/20 last:border-r-0 transition-opacity hover:opacity-85`}
                                          />
                                        );
                                      })}
                                    </div>
                                    <div className="flex items-center flex-wrap gap-4 mt-2 text-[10px] font-bold text-slate-500">
                                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" /> Login / Mesaide</span>
                                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-blue-500 inline-block" /> Çağrıda (Gelen/Giden/Dahili)</span>
                                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-purple-500 inline-block" /> Transfer / Çağrı Toplama / Yönlendirme</span>
                                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-amber-500 inline-block" /> Mola / Bekletme (Hold)</span>
                                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-rose-500 inline-block" /> Cevapsız / Reddedilen</span>
                                    </div>
                                  </div>

                                  {/* Detailed Chronological Event List Table */}
                                  <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
                                    <div className="max-h-[300px] overflow-y-auto">
                                      <table className="w-full text-left border-collapse text-xs">
                                        <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10">
                                          <tr className="border-b border-slate-200 dark:border-slate-700">
                                            <th className="p-3 font-bold uppercase text-[10px] text-slate-500">Saat</th>
                                            <th className="p-3 font-bold uppercase text-[10px] text-slate-500">İşlem Tipi</th>
                                            <th className="p-3 font-bold uppercase text-[10px] text-slate-500">Hareket Açıklaması</th>
                                            <th className="p-3 font-bold uppercase text-[10px] text-slate-500">Detay / Numara / Hedef</th>
                                            <th className="p-3 font-bold uppercase text-[10px] text-slate-500 text-center">Süre</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                          {filteredModalEvents.length === 0 ? (
                                            <tr>
                                              <td colSpan="5" className="p-6 text-center text-slate-400 font-semibold">
                                                Seçilen filtreye uygun hareket kaydı bulunamadı.
                                              </td>
                                            </tr>
                                          ) : (
                                            filteredModalEvents.map((ev, i) => {
                                              const st = getEventStyle(ev.type);
                                              return (
                                                <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                                  <td className="p-3 font-black font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">{ev.time}</td>
                                                  <td className="p-3 whitespace-nowrap">
                                                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${st.badge}`}>
                                                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                                                      {st.tag}
                                                    </span>
                                                  </td>
                                                  <td className="p-3 font-bold text-slate-800 dark:text-slate-200">{ev.description || ev.title}</td>
                                                  <td className="p-3 font-semibold text-slate-600 dark:text-slate-400">{ev.detail}</td>
                                                  <td className="p-3 text-center font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">{ev.duration_label || "-"}</td>
                                                </tr>
                                              );
                                            })
                                          )}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : isTrafficMode ? (
              /* Traffic Load Mode */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const {
                    hourlySlots,
                    activeSlots,
                    peakHourIdx,
                    peakHourValue,
                    totalTraffic,
                    avgCapacity,
                    estimatedStaff,
                    hasHourFilter,
                    hourRangeLabel,
                  } = computeFilteredTrafficReport(filteredCalls);

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>En Yoğun Saat (Peak Hour)</p>
                          <h4 className="text-4xl font-black text-rose-500 flex items-center gap-3">
                            <Activity size={28} />
                            <AnimatedMetricText value={totalTraffic > 0 ? `${String(peakHourIdx).padStart(2, "0")}:00` : "--:--"} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                            {totalTraffic > 0
                              ? `Maksimum ${peakHourValue} çağrı alındı (Toplam: ${totalTraffic})`
                              : "Seçilen aralıkta çağrı kaydı yok"}
                          </p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Kapasite Kullanım Oranı</p>
                          <h4 className="text-4xl font-black text-amber-500">
                            <AnimatedMetricText value={`%${avgCapacity}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                            {hasHourFilter ? `${hourRangeLabel} ortalama hat / personel doluluğu` : "Günlük ortalama hat / personel doluluğu"}
                          </p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Tahmini Personel İhtiyacı</p>
                          <h4 className="text-4xl font-black text-emerald-500">
                            <AnimatedMetricText value={`${estimatedStaff} Temsilci`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Pik saatteki SLA hedefleri için önerilen</p>
                        </div>
                      </div>

                      {/* Hourly Bar Chart */}
                      <div className={"w-full shrink-0 rounded-2xl p-6 md:p-8 border " + borderLight + " " + lightBg}>
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                          <div>
                            <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>Saatlik Çağrı Hacmi Dağılımı</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                              {hasHourFilter
                                ? `${hourRangeLabel} saat aralığında gelen ve giden çağrı trafik yükü`
                                : "24 saatlik periyotta gelen ve giden çağrı trafik yükü"}
                            </p>
                          </div>
                          <div className="flex items-center gap-4 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> Düşük
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500"></span> Orta
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500"></span> Kritik (Pik)
                            </span>
                            <BarChart2 size={18} className="text-slate-400 ml-1" />
                          </div>
                        </div>

                        <div className="w-full pt-6">
                          <div className="flex items-end justify-between w-full gap-1.5 sm:gap-2">
                            {hourlySlots.map((slot) => {
                              const barHeightPx =
                                slot.count > 0
                                  ? Math.max(14, Math.round((slot.ratioPct / 100) * 160))
                                  : 4;
                              let barColor = "bg-slate-200 dark:bg-slate-800/90";
                              if (slot.count > 0) {
                                if (slot.loadKey === "critical") barColor = "bg-rose-500";
                                else if (slot.loadKey === "medium") barColor = "bg-amber-500";
                                else barColor = "bg-emerald-500";
                              }

                              return (
                                <div key={slot.hour} className="flex flex-col items-center flex-1 min-w-[20px] group relative">
                                  {/* Hover Tooltip */}
                                  <div className="absolute -top-9 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 dark:bg-slate-800 text-white text-[10px] font-bold py-1 px-2 rounded-lg shadow-lg whitespace-nowrap z-20 pointer-events-none border border-slate-700">
                                    {slot.hourLabel}:00 — {slot.count} Çağrı
                                  </div>

                                  {/* Track + Bar */}
                                  <div className="w-full h-44 flex flex-col items-center justify-end">
                                    {slot.count > 0 && (
                                      <span className="mb-1 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 leading-none">
                                        {slot.count}
                                      </span>
                                    )}
                                    <div
                                      className={`w-full max-w-[36px] rounded-t-md transition-all duration-300 group-hover:brightness-110 ${barColor}`}
                                      style={{ height: `${barHeightPx}px` }}
                                    ></div>
                                  </div>

                                  {/* Hour Label */}
                                  <div className="mt-2.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                    {slot.hourLabel}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Hourly Data Table */}
                      <div className="w-full shrink-0 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
                        <table className="w-full text-left border-collapse min-w-[640px]">
                          <thead>
                            <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                              {visibleColumns.timeSlot && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Zaman Dilimi (Saat)</th>}
                              {visibleColumns.callVolume && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Toplam Çağrı Hacmi</th>}
                              {visibleColumns.loadLevel && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Yük Seviyesi</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {activeSlots.length === 0 ? (
                              <tr>
                                <td colSpan="3" className="p-8 text-center text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                  Seçilen tarih ve saat aralığında çağrı trafiği bulunamadı.
                                </td>
                              </tr>
                            ) : (
                              paginateRows(activeSlots).paged.map((slot) => {
                                let levelBadge = (
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/50">
                                    Düşük Yoğunluk
                                  </span>
                                );
                                if (slot.loadKey === "critical") {
                                  levelBadge = (
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/50">
                                      Kritik Yoğunluk (Pik)
                                    </span>
                                  );
                                } else if (slot.loadKey === "medium") {
                                  levelBadge = (
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-800/50">
                                      Orta Yoğunluk
                                    </span>
                                  );
                                }

                                return (
                                  <tr
                                    key={slot.hour}
                                    className={"border-b " + borderLight + " transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}
                                  >
                                    {visibleColumns.timeSlot && (
                                      <td className="p-4 font-bold text-slate-700 dark:text-slate-200">
                                        {slot.timeSlotLabel}
                                      </td>
                                    )}
                                    {visibleColumns.callVolume && (
                                      <td className="p-4 text-center font-black text-slate-800 dark:text-slate-100">
                                        {slot.count}
                                      </td>
                                    )}
                                    {visibleColumns.loadLevel && (
                                      <td className="p-4 text-center">
                                        {levelBadge}
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                        {renderPaginationBar(activeSlots.length, "saat dilimi")}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isTrunkMode ? (
              /* Trunk Utilization Mode */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  // Format YYYY-MM-DD to DD.MM.YYYY
                  const fmtDateLabel = (isoDate) => {
                    if (!isoDate) return "";
                    const parts = String(isoDate).split("-");
                    if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
                    return isoDate;
                  };

                  // Collect unique call dates in filteredCalls (sorted newest first)
                  const dateCountsMap = {};
                  filteredCalls.forEach((c) => {
                    const d = parseCallDateObj(c.start_time);
                    if (!d) return;
                    const yyyy = d.getFullYear();
                    const mm = String(d.getMonth() + 1).padStart(2, "0");
                    const dd = String(d.getDate()).padStart(2, "0");
                    const key = `${yyyy}-${mm}-${dd}`;
                    dateCountsMap[key] = (dateCountsMap[key] || 0) + 1;
                  });
                  const availableCallDates = Object.keys(dateCountsMap).sort((a, b) => b.localeCompare(a));

                  // Ensure selectedTrunkChartDate is valid
                  const effectiveChartDate =
                    selectedTrunkChartDate !== "ALL" && availableCallDates.includes(selectedTrunkChartDate)
                      ? selectedTrunkChartDate
                      : "ALL";

                  // Active date range label shown on the chart & report
                  const periodDisplayLabel = (() => {
                    if (effectiveChartDate !== "ALL") {
                      return `${fmtDateLabel(effectiveChartDate)} (Seçili Gün)`;
                    }
                    if (filterStartDate && filterEndDate) {
                      return filterStartDate === filterEndDate
                        ? fmtDateLabel(filterStartDate)
                        : `${fmtDateLabel(filterStartDate)} — ${fmtDateLabel(filterEndDate)}`;
                    }
                    if (filterStartDate) return `${fmtDateLabel(filterStartDate)} sonrası`;
                    if (filterEndDate) return `${fmtDateLabel(filterEndDate)} öncesi`;
                    if (availableCallDates.length > 0) {
                      const oldest = availableCallDates[availableCallDates.length - 1];
                      const newest = availableCallDates[0];
                      return oldest === newest
                        ? fmtDateLabel(newest)
                        : `${fmtDateLabel(oldest)} — ${fmtDateLabel(newest)}`;
                    }
                    return fmtDateLabel(getTodayDateString());
                  })();

                  const hasTrunkHourFilter = hasCustomTimeFilter;
                  const trunkHourBadgeLabel = hasTrunkHourFilter
                    ? `${filterStartTime} — ${filterEndTime}`
                    : null;

                  // Calls used for the chart & metrics (filtered by effectiveChartDate if a single day is selected)
                  const chartCalls =
                    effectiveChartDate === "ALL"
                      ? filteredCalls
                      : filteredCalls.filter((c) => {
                          const d = parseCallDateObj(c.start_time);
                          if (!d) return false;
                          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                          return key === effectiveChartDate;
                        });

                  // Helper: convert call to [startMs, endMs] interval
                  const getCallInterval = (call) => {
                    const dStart = parseCallDateObj(call.start_time);
                    if (!dStart) return null;
                    const startMs = dStart.getTime();
                    let durSec = Number(call.duration_total) || Number(call.duration_talk) || 0;
                    if (!durSec && call.end_time) {
                      const dEnd = parseCallDateObj(call.end_time);
                      if (dEnd && dEnd.getTime() > startMs) {
                        durSec = Math.round((dEnd.getTime() - startMs) / 1000);
                      }
                    }
                    // Clamp duration between 5s (ring/setup) and 7200s (2 hours) for realistic channel occupancy
                    durSec = Math.min(7200, Math.max(5, durSec || 15));
                    return {
                      startMs,
                      endMs: startMs + durSec * 1000,
                      call
                    };
                  };

                  // Sweep-line algorithm to compute exact maximum simultaneous calls
                  const computeMaxConcurrent = (intervals) => {
                    if (!intervals || intervals.length === 0) return { max: 0, peakTimeMs: null };
                    const events = [];
                    intervals.forEach((iv) => {
                      events.push({ t: iv.startMs, delta: 1 });
                      events.push({ t: iv.endMs, delta: -1 });
                    });
                    events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.delta - b.delta));
                    let current = 0;
                    let max = 0;
                    let peakTimeMs = null;
                    for (const ev of events) {
                      current += ev.delta;
                      if (current > max) {
                        max = current;
                        peakTimeMs = ev.t;
                      }
                    }
                    return { max, peakTimeMs };
                  };

                  // Real SIP Trunks from system settings (/api/settings/trunks), filtered by filterTrunksSelected
                  const allRealTrunks = Array.isArray(trunks) ? trunks : [];
                  const realTrunks =
                    filterTrunksSelected.length > 0
                      ? allRealTrunks.filter((t, idx) =>
                          filterTrunksSelected.includes(String(t.id ?? t.trunk_name ?? `SIP Trunk ${idx + 1}`))
                        )
                      : allRealTrunks;
                  const activeTrunks = realTrunks.filter((t) => t.is_active !== false);
                  const totalConfiguredCapacity =
                    (activeTrunks.length > 0 ? activeTrunks : realTrunks).reduce(
                      (sum, t) => sum + (Number(t.max_channels) || 30),
                      0
                    ) || 30;
                  const trunkCapacity = Math.max(1, totalConfiguredCapacity);

                  const trunkBuckets = {};
                  realTrunks.forEach((t, idx) => {
                    const tKey = String(t.id ?? t.trunk_name ?? `SIP Trunk ${idx + 1}`);
                    trunkBuckets[tKey] = [];
                  });

                  const allIntervals = [];
                  chartCalls.forEach((call) => {
                    const iv = getCallInterval(call);
                    if (!iv) return;
                    const matchedTrunk = matchCallToTrunkObj(call);
                    if (filterTrunksSelected.length > 0) {
                      const mKey = matchedTrunk ? String(matchedTrunk.id ?? matchedTrunk.trunk_name) : "";
                      if (!mKey || !trunkBuckets[mKey]) return;
                      trunkBuckets[mKey].push(iv);
                      allIntervals.push(iv);
                    } else {
                      allIntervals.push(iv);
                      if (matchedTrunk) {
                        const mKey = String(matchedTrunk.id ?? matchedTrunk.trunk_name);
                        if (trunkBuckets[mKey]) {
                          trunkBuckets[mKey].push(iv);
                        }
                      }
                    }
                  });

                  // Compute overall peak concurrency
                  const overallPeakObj = computeMaxConcurrent(allIntervals);
                  const peakConcurrent = overallPeakObj.max;
                  const peakTimestampLabel = overallPeakObj.peakTimeMs
                    ? new Date(overallPeakObj.peakTimeMs).toLocaleString("tr-TR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })
                    : null;

                  const maxSaturation = Math.round((peakConcurrent / trunkCapacity) * 100);

                  // Compute actual rejected/failed calls due to trunk/channel congestion or capacity overflow
                  let overflowCallsCount = 0;
                  if (allIntervals.length > 0) {
                    const sortedByStart = [...allIntervals].sort((a, b) => a.startMs - b.startMs);
                    const activeEnds = [];
                    sortedByStart.forEach((iv) => {
                      for (let i = activeEnds.length - 1; i >= 0; i--) {
                        if (activeEnds[i] <= iv.startMs) activeEnds.splice(i, 1);
                      }
                      const rawSt = String(iv.call.status || "").toUpperCase();
                      const isCongested =
                        rawSt === "CONGESTION" ||
                        rawSt === "CHANUNAVAIL" ||
                        activeEnds.length >= trunkCapacity;
                      if (isCongested) {
                        overflowCallsCount++;
                      }
                      activeEnds.push(iv.endMs);
                    });
                  }
                  const rejectedCalls = overflowCallsCount;
                  const totalFiltered = allIntervals.length;
                  const rejectionRate =
                    totalFiltered > 0 ? ((rejectedCalls / totalFiltered) * 100).toFixed(1) : "0.0";

                  // Compute deterministic 24-hour concurrent channel timeline (hour 00..23)
                  const hourlyBuckets = Array.from({ length: 24 }, () => []);
                  allIntervals.forEach((iv) => {
                    const startHr = new Date(iv.startMs).getHours();
                    const endHr = new Date(iv.endMs).getHours();
                    if (!isNaN(startHr) && startHr >= 0 && startHr < 24) {
                      hourlyBuckets[startHr].push(iv);
                      if (!isNaN(endHr) && endHr !== startHr && endHr >= 0 && endHr < 24 && iv.endMs - iv.startMs <= 3600000) {
                        hourlyBuckets[endHr].push(iv);
                      }
                    }
                  });

                  const hourlyDetails = hourlyBuckets.map((bucket, hr) => {
                    const { max, peakTimeMs } = computeMaxConcurrent(bucket);
                    return {
                      hour: hr,
                      peakChannels: max,
                      totalCalls: bucket.length,
                      peakDateStr: peakTimeMs
                        ? new Date(peakTimeMs).toLocaleDateString("tr-TR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric"
                          })
                        : null
                    };
                  });
                  const visibleHourlyDetails = hourlyDetails.filter((d) => {
                    if (!hasTrunkHourFilter) return true;
                    if (effectiveChartDate === "ALL" && filterStartDate && filterEndDate && filterStartDate !== filterEndDate) {
                      return true;
                    }
                    const sHr = parseInt(String(filterStartTime || "00:00").split(":")[0], 10);
                    const eHr = parseInt(String(filterEndTime || "23:59").split(":")[0], 10);
                    if (isNaN(sHr) || isNaN(eHr)) return true;
                    return sHr <= eHr ? d.hour >= sHr && d.hour <= eHr : d.hour >= sHr || d.hour <= eHr;
                  });
                  const concurrentTimeline = visibleHourlyDetails.map((d) => d.peakChannels);
                  const chartMaxScale = Math.max(trunkCapacity, ...concurrentTimeline, 1);

                  // Build real providers list from filtered trunks state
                  const providers = realTrunks.map((t, idx) => {
                    const limit = Number(t.max_channels) || 30;
                    const tKey = String(t.id ?? t.trunk_name ?? `SIP Trunk ${idx + 1}`);
                    const tIntervals = trunkBuckets[tKey] || [];
                    const { max: used } = computeMaxConcurrent(tIntervals);
                    const totalCallsOnTrunk = tIntervals.length;
                    const satPct = Math.round((used / Math.max(1, limit)) * 100);
                    const isActive = t.is_active !== false;
                    const liveReg = isActive ? trunkStatuses[t.id] || "inactive" : "passive";

                    let statusLabel = "Normal";
                    let statusBadgeClass =
                      "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50";
                    if (!isActive) {
                      statusLabel = "Pasif";
                      statusBadgeClass =
                        "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";
                    } else if (used >= limit || satPct >= 90) {
                      statusLabel = "Kritik";
                      statusBadgeClass =
                        "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50";
                    } else if (satPct >= 70) {
                      statusLabel = "Yoğun";
                      statusBadgeClass =
                        "bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/50";
                    }

                    return {
                      id: t.id,
                      name: t.trunk_name || "SIP Trunk",
                      host: t.host ? `${t.host}:${t.port || 5060}` : "-",
                      did: t.did_number || t.username || "-",
                      trunkType: t.trunk_type === "peer" ? "PEER" : "REGISTER",
                      liveReg,
                      isActive,
                      limit,
                      used,
                      totalCalls: totalCallsOnTrunk,
                      satPct,
                      status: statusLabel,
                      statusBadgeClass
                    };
                  });

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <div className="flex items-center justify-between gap-2">
                            <p className={"text-xs font-bold uppercase tracking-wider " + text}>Maksimum Eşzamanlı Çağrı</p>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {totalFiltered} Toplam Çağrı
                            </span>
                          </div>
                          <h4 className="text-4xl font-black text-blue-500 flex items-center gap-3">
                            <Server size={28} />
                            <AnimatedMetricText value={peakConcurrent} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">
                            {peakTimestampLabel
                              ? `Pik Zamanı: ${peakTimestampLabel}`
                              : "Aynı anda hatta olan maksimum kişi"}
                          </p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Maksimum Hat Doluluk Oranı</p>
                          <h4 className={`text-4xl font-black ${maxSaturation >= 85 ? "text-rose-500" : maxSaturation >= 65 ? "text-amber-500" : "text-emerald-500"}`}>
                            <AnimatedMetricText value={`%${maxSaturation}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">
                            Toplam {trunkCapacity} kanal kapasitesi üzerinden ({realTrunks.length} Dış Hat)
                          </p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Hat Yetmezliği (Reddedilen)</p>
                          <h4 className={`text-4xl font-black ${rejectedCalls > 0 ? "text-rose-500" : "text-emerald-500"}`}>
                            <AnimatedMetricText value={rejectedCalls} /> <span className="text-lg font-bold"><AnimatedMetricText value={`(${rejectionRate}%)`} /></span>
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Kapasite aşıldığı veya meşguliyet için düşen çağrılar</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 shrink-0">
                        {/* Hourly Concurrent Channel Usage Chart */}
                        <div className={"w-full rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " " + lightBg}>
                          <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>
                                  {hasTrunkHourFilter ? "Saatlik Eşzamanlı Kanal Kullanımı" : "24 Saatlik Eşzamanlı Kanal Kullanımı"}
                                </h4>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs">
                                  <CalendarIcon size={12} className={text} />
                                  {periodDisplayLabel}
                                </span>
                                {trunkHourBadgeLabel && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs">
                                    <Clock size={12} className={text} />
                                    {trunkHourBadgeLabel}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-1">
                                Seçili periyottaki SIP kanallarının saat dilimlerine göre eşzamanlı kullanım tepe noktaları
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {availableCallDates.length > 1 && (
                                <select
                                  value={effectiveChartDate}
                                  onChange={(e) => setSelectedTrunkChartDate(e.target.value)}
                                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                                  title="Grafikte gösterilecek günü seçin"
                                >
                                  <option value="ALL">Tüm Aralık (Saatlik Pik)</option>
                                  {availableCallDates.map((dKey) => (
                                    <option key={dKey} value={dKey}>
                                      {fmtDateLabel(dKey)} ({dateCountsMap[dKey]} Çağrı)
                                    </option>
                                  ))}
                                </select>
                              )}
                              <Cpu className="text-slate-400 shrink-0" />
                            </div>
                          </div>
                          
                          <div className="flex items-end justify-between h-52 w-full gap-1 pt-6">
                            {visibleHourlyDetails.map((item) => {
                              const val = item.peakChannels;
                              const saturationPct = Math.round((val / trunkCapacity) * 100);
                              const barHeightPct =
                                val === 0
                                  ? 0
                                  : Math.min(100, Math.max(8, Math.round((val / chartMaxScale) * 100)));
                              let barColor = val === 0 ? "bg-slate-200/80 dark:bg-slate-800/80" : "bg-blue-500 dark:bg-blue-500";
                              if (val > 0 && saturationPct >= 85) barColor = "bg-rose-500 dark:bg-rose-500";
                              else if (val > 0 && saturationPct >= 50) barColor = "bg-amber-400 dark:bg-amber-500";
                              
                              return (
                                <div key={item.hour} className="flex flex-col items-center flex-1 h-full justify-end group cursor-pointer relative min-w-0">
                                  <div className="absolute -top-12 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-[10px] font-bold py-1.5 px-2.5 rounded-lg whitespace-nowrap z-20 pointer-events-none shadow-lg text-center leading-tight">
                                    <div>{String(item.hour).padStart(2, "0")}:00 — {val} Eşzamanlı Kanal (%{saturationPct})</div>
                                    <div className="text-slate-300 font-normal">
                                      Toplam: {item.totalCalls} Çağrı{item.peakDateStr && effectiveChartDate === "ALL" ? ` • Pik: ${item.peakDateStr}` : ""}
                                    </div>
                                  </div>
                                  <div className="flex-1 w-full flex flex-col items-center justify-end">
                                    {val > 0 && (
                                      <span className="text-[9px] font-extrabold text-slate-600 dark:text-slate-300 mb-0.5 leading-none">
                                        {val}
                                      </span>
                                    )}
                                    <div 
                                      className={`w-full rounded-t transition-all duration-300 group-hover:opacity-80 ${barColor}`} 
                                      style={{ height: val === 0 ? "4px" : `${barHeightPct}%` }}
                                    ></div>
                                  </div>
                                  <div className="mt-2 text-[8px] sm:text-[10px] font-bold text-slate-400 leading-none">
                                    {String(item.hour).padStart(2, "0")}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          {/* Limit Line & Legend reference */}
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                            <div className="flex items-center gap-2 text-xs font-bold text-rose-500">
                              <div className="w-4 border-t-2 border-rose-500 border-dashed"></div>
                              Kapasite Limiti ({trunkCapacity} Kanal)
                            </div>
                            <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500">
                              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block"></span> Normal (&lt;%50)</span>
                              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block"></span> Yoğun (%50-%84)</span>
                              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block"></span> Kritik (≥%85)</span>
                            </div>
                          </div>
                        </div>
                        
                        {/* Real SIP Trunks (Providers) Table */}
                        <div className="w-full flex flex-col gap-4">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                              Sağlayıcı (Dış Hat / SIP Trunk) Bazlı Dağılım
                            </h4>
                            <span className="text-xs font-bold text-slate-400">
                              {filterTrunksSelected.length > 0
                                ? `Filtrelenen ${providers.length} / ${allRealTrunks.length} Dış Hat`
                                : `Sistemde Tanımlı ${providers.length} Dış Hat`}
                            </span>
                          </div>
                          <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                  {visibleColumns.trunkName && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Dış Hat (SIP Trunk)</th>}
                                  {visibleColumns.limit && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Kapasite Limiti</th>}
                                  {visibleColumns.totalCalls && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Toplam Çağrı</th>}
                                  {visibleColumns.peakUsage && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Pik Kullanım</th>}
                                  {visibleColumns.status && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Durum</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {providers.length === 0 ? (
                                  <tr>
                                    <td colSpan="5" className="p-8 text-center text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                      {allRealTrunks.length === 0
                                        ? "Sistemde henüz tanımlı bir dış hat (SIP Trunk) bulunmuyor. Santral Ayarları > Dış Hatlar menüsünden ekleyebilirsiniz."
                                        : "Seçili dış hat filtresine uygun kayıt bulunamadı."}
                                    </td>
                                  </tr>
                                ) : (
                                  paginateRows(providers).paged.map((p, idx) => (
                                    <tr key={p.id || idx} className={"border-b " + borderLight + " transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}>
                                      {visibleColumns.trunkName && (
                                        <td className="p-4">
                                          <div className="flex items-center gap-2.5">
                                            <span
                                              aria-hidden="true"
                                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                                !p.isActive
                                                  ? "bg-slate-400"
                                                  : p.liveReg === "registered" || p.liveReg === "active"
                                                  ? "bg-emerald-500"
                                                  : p.liveReg === "trying"
                                                  ? "bg-amber-500"
                                                  : "bg-rose-500"
                                              }`}
                                              title={
                                                !p.isActive
                                                  ? "Pasif"
                                                  : p.liveReg === "registered" || p.liveReg === "active"
                                                  ? "Kayıtlı / Aktif"
                                                  : p.liveReg === "trying"
                                                  ? "Bağlantı Kontrol Ediliyor"
                                                  : "Bağlantı Yok"
                                              }
                                            />
                                            <span className="sr-only">
                                              {!p.isActive
                                                ? "Pasif"
                                                : p.liveReg === "registered" || p.liveReg === "active"
                                                ? "Kayıtlı / Aktif"
                                                : p.liveReg === "trying"
                                                ? "Bağlantı Kontrol Ediliyor"
                                                : "Bağlantı Yok"}
                                            </span>
                                            <div>
                                              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                                <span>{p.name}</span>
                                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                                  {p.trunkType}
                                                </span>
                                              </div>
                                              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                                                {p.did !== "-" ? `DID: ${p.did} • ` : ""}{p.host}
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                      )}
                                      {visibleColumns.limit && (
                                        <td className="p-4 text-center font-bold text-slate-600 dark:text-slate-400">{p.limit} Kanal</td>
                                      )}
                                      {visibleColumns.totalCalls && (
                                        <td className="p-4 text-center font-bold text-slate-700 dark:text-slate-300">{p.totalCalls}</td>
                                      )}
                                      {visibleColumns.peakUsage && (
                                        <td className="p-4 text-center">
                                          <div className="flex flex-col items-center">
                                            <span className="font-black text-slate-800 dark:text-slate-200">{p.used} Kanal</span>
                                            <span className="text-[10px] font-bold text-slate-400">%{p.satPct} Doluluk</span>
                                          </div>
                                        </td>
                                      )}
                                      {visibleColumns.status && (
                                        <td className="p-4 text-center">
                                          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${p.statusBadgeClass}`}>
                                            {p.status}
                                          </span>
                                        </td>
                                      )}
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                            {renderPaginationBar(providers.length, "dış hat")}
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isIvrDropMode ? (
              /* IVR Drop & Menu Digit Usage Mode (Strictly Arama Akış Yönetimi Menus) */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const {
                    hasConfiguredIvr,
                    configuredMenuCount,
                    ivrCalls,
                    pressedCount,
                    pressedRate,
                    topDigit,
                    invalidCalls,
                    dropCalls,
                    dropRate,
                    transferToHuman,
                    transferRate,
                    ivrMenus,
                    callLogs,
                  } = computeIvrReportData(filteredCalls);

                  const hasActiveSubFilters =
                    filterIvrWorkflowsSelected.length > 0 ||
                    filterIvrMenusSelected.length > 0 ||
                    filterIvrDigitsSelected.length > 0 ||
                    Boolean(filterIvrCaller.trim()) ||
                    hasCustomTimeFilter;

                  return (
                    <>
                      {/* Active Filter Chips Bar */}
                      {hasActiveSubFilters && (
                        <div className={"px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 " + borderLight + " " + lightBg}>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className={"uppercase tracking-wider text-[10px] mr-1 " + text}>Aktif Filtreler:</span>
                            {hasCustomTimeFilter && (
                              <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                Saat: {filterStartTime} - {filterEndTime}
                              </span>
                            )}
                            {filterIvrWorkflowsSelected.length > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                {filterIvrWorkflowsSelected.length} Arama Akışı
                              </span>
                            )}
                            {filterIvrMenusSelected.length > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                {filterIvrMenusSelected.length} Menü
                              </span>
                            )}
                            {filterIvrDigitsSelected.length > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                Digit: {filterIvrDigitsSelected.map((d) => `[${d}]`).join(", ")}
                              </span>
                            )}
                            {filterIvrCaller.trim() && (
                              <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                Numara: {filterIvrCaller.trim()}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setFilterIvrWorkflowsSelected([]);
                              setFilterIvrMenusSelected([]);
                              setFilterIvrDigitsSelected([]);
                              setFilterIvrCaller("");
                              setFilterStartTime("00:00");
                              setFilterEndTime("23:59");
                            }}
                            className="text-[11px] font-extrabold text-rose-500 hover:underline cursor-pointer"
                          >
                            Filtreleri Temizle
                          </button>
                        </div>
                      )}

                      {/* 4 KPI Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 shrink-0">
                        <div className={"rounded-2xl p-5 border flex flex-col gap-1.5 " + borderLight + " " + lightBg}>
                          <p className={"text-[11px] font-bold uppercase tracking-wider " + text}>Toplam Menü Girişi (Hit)</p>
                          <h4 className={"text-3xl font-black flex items-center gap-2.5 " + text}>
                            <GitMerge size={24} />
                            <AnimatedMetricText value={ivrCalls} />
                          </h4>
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {hasConfiguredIvr
                              ? `Arama Akış Yönetimi (${configuredMenuCount} aktif menü düğümü)`
                              : "Arama Akış Yönetimi içinde menü tanımlı değil"}
                          </p>
                        </div>

                        <div className={"rounded-2xl p-5 border flex flex-col gap-1.5 " + borderLight + " " + lightBg}>
                          <p className={"text-[11px] font-bold uppercase tracking-wider " + text}>Tuşlama Yapılan (DTMF)</p>
                          <div className="flex items-baseline gap-2.5">
                            <h4 className={"text-3xl font-black " + text}><AnimatedMetricText value={`%${pressedRate}`} /></h4>
                            <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                              (<AnimatedMetricText value={pressedCount} /> Tuşlama)
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {topDigit
                              ? `En Çok Tuşlanan: Tuş [${topDigit.digit}] (${topDigit.count} kez)`
                              : "Seçili aralıkta henüz tuşlama kaydı yok"}
                          </p>
                        </div>

                        <div className={"rounded-2xl p-5 border flex flex-col gap-1.5 " + borderLight + " " + lightBg}>
                          <p className={"text-[11px] font-bold uppercase tracking-wider " + text}>Menüde Terk & Zaman Aşımı</p>
                          <h4 className={`text-3xl font-black ${parseFloat(dropRate) > 15 ? "text-rose-500" : "text-slate-800 dark:text-slate-100"}`}>
                            <AnimatedMetricText value={`%${dropRate}`} />
                          </h4>
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {dropCalls} terk / z.aşımı {invalidCalls > 0 ? `• ${invalidCalls} hatalı tuşlama` : ""}
                          </p>
                        </div>

                        <div className={"rounded-2xl p-5 border flex flex-col gap-1.5 " + borderLight + " " + lightBg}>
                          <p className={"text-[11px] font-bold uppercase tracking-wider " + text}>Hedefe Başarılı Yönlendirme</p>
                          <h4 className="text-3xl font-black text-primary">
                            <AnimatedMetricText value={`%${transferRate}`} />
                          </h4>
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Tuşlama ile sonraki adıma geçen ({transferToHuman})
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 shrink-0">
                        {/* Digit Usage & Drop Distribution Visual Card */}
                        <div className={"lg:col-span-1 rounded-2xl p-5 border flex flex-col gap-4 " + borderLight + " " + lightBg}>
                          <div className="flex items-center justify-between">
                            <h4 className={"text-xs font-extrabold uppercase tracking-wider " + text}>
                              Menü & Digit Dağılımı
                            </h4>
                            <span className="text-[10px] font-bold text-slate-400">
                              {ivrMenus.length} Seçenek
                            </span>
                          </div>
                          <div className="flex flex-col gap-3 mt-1 flex-1 justify-center max-h-[380px] overflow-y-auto pr-1 scrollbar-thin">
                            {ivrMenus.length === 0 ? (
                              <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                  {filterIvrWorkflowsSelected.length > 0 || filterIvrMenusSelected.length > 0
                                    ? "Seçili filtre kriterlerine uygun Menü düğümü veya tuşlama bulunamadı."
                                    : "Arama Akış Yönetimi altında tanımlı aktif bir Menü düğümü bulunmuyor."}
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                                  Arama Akış Yönetimi ekranından akışınıza Menü düğümü ekleyip tuşları bağladığınızda tüm tuşlama istatistikleri burada listelenir.
                                </p>
                              </div>
                            ) : (
                              ivrMenus.map((menu, idx) => {
                                const sharePct = parseFloat(menu.usagePct || "0");
                                const isDropItem = menu.digit === "abandoned" || menu.digit === "timeout";
                                const isInvalidItem = menu.digit === "invalid" || menu.digit === "error";
                                const barClass = isDropItem
                                  ? "bg-rose-500"
                                  : isInvalidItem
                                  ? "bg-amber-500"
                                  : bg;
                                return (
                                  <div key={menu.id || idx} className="flex flex-col gap-1">
                                    <div className="flex justify-between items-center gap-2">
                                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                                        {menu.menuTitle} — <span className={text}>{menu.digitLabel}</span>
                                      </span>
                                      <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 shrink-0">
                                        {menu.hits} (%{menu.usagePct})
                                      </span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-200/70 dark:bg-slate-800 rounded-full overflow-hidden">
                                      <div
                                        className={"h-full rounded-full transition-all duration-300 " + barClass}
                                        style={{ width: `${Math.min(100, sharePct)}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Menu & Digit Performance Summary Table */}
                        <div className="lg:col-span-2 flex flex-col gap-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                              Menü & Digit (Tuş) Kullanım Özeti
                            </h4>
                            <span className="text-[11px] font-bold text-slate-400">
                              Yalnızca Arama Akış Yönetimi Menüleri
                            </span>
                          </div>
                          <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40">
                            <table className="w-full text-left border-collapse min-w-[680px]">
                              <thead>
                                <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                  {visibleColumns.workflowName !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Arama Akışı</th>
                                  )}
                                  {visibleColumns.menuName !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Menü Adı</th>
                                  )}
                                  {visibleColumns.digit !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider text-center " + text}>Digit (Tuş)</th>
                                  )}
                                  {visibleColumns.hits !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider text-center " + text}>Adet</th>
                                  )}
                                  {visibleColumns.usageRate !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider text-center " + text}>Oran (%)</th>
                                  )}
                                  {visibleColumns.drops !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider text-center " + text}>Menüde Terk</th>
                                  )}
                                  {visibleColumns.nextStep !== false && (
                                    <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Yönlenen Hedef</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody>
                                {ivrMenus.length === 0 ? (
                                  <tr>
                                    <td colSpan="7" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium text-sm">
                                      Arama Akış Yönetimi altında tanımlı menü veya seçili filtrelerde tuşlama verisi bulunmamaktadır.
                                    </td>
                                  </tr>
                                ) : (
                                  ivrMenus.map((m, idx) => {
                                    const isDropKey = m.digit === "abandoned" || m.digit === "timeout";
                                    const isInvalidKey = m.digit === "invalid" || m.digit === "error";
                                    return (
                                      <tr
                                        key={m.id || idx}
                                        className={"border-b " + borderLight + " transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}
                                      >
                                        {visibleColumns.workflowName !== false && (
                                          <td className="p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                                            {m.workflowName || "-"}
                                          </td>
                                        )}
                                        {visibleColumns.menuName !== false && (
                                          <td className="p-3.5 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                                            {m.menuTitle || m.name}
                                          </td>
                                        )}
                                        {visibleColumns.digit !== false && (
                                          <td className="p-3.5 text-center">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (!m.digit || m.digit === "-") return;
                                                setFilterIvrDigitsSelected((prev) =>
                                                  prev.includes(m.digit) ? prev.filter((x) => x !== m.digit) : [...prev, m.digit]
                                                );
                                              }}
                                              title="Bu tuşa göre filtrele"
                                              className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition cursor-pointer ${
                                                isDropKey
                                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                                                  : isInvalidKey
                                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                                  : `${lightBg} ${text} ${borderLight}`
                                              }`}
                                            >
                                              {m.digitLabel}
                                            </button>
                                          </td>
                                        )}
                                        {visibleColumns.hits !== false && (
                                          <td className="p-3.5 text-center text-xs font-black text-slate-800 dark:text-slate-100">
                                            {m.hits}
                                          </td>
                                        )}
                                        {visibleColumns.usageRate !== false && (
                                          <td className="p-3.5 text-center text-xs font-bold text-slate-600 dark:text-slate-300">
                                            %{m.usagePct}
                                          </td>
                                        )}
                                        {visibleColumns.drops !== false && (
                                          <td className="p-3.5 text-center text-xs font-black text-rose-500">
                                            {m.drops}
                                          </td>
                                        )}
                                        {visibleColumns.nextStep !== false && (
                                          <td className="p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                            {m.next}
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>

                      {/* Call-Level Menu & Digit Keypress Log Table */}
                      <div className="flex flex-col gap-3 shrink-0">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                              Çağrı Bazlı Menü & Digit Tuşlama Kayıtları
                            </h4>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500">
                              Hangi arayanın hangi menüde hangi tuşa bastığının kronolojik dökümü (Detay için büyütece tıklayın)
                            </p>
                          </div>
                          <span className={"px-2.5 py-1 rounded-xl text-[11px] font-extrabold border " + borderLight + " " + lightBg + " " + text}>
                            {callLogs.length} Kayıt
                          </span>
                        </div>

                        <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40">
                          <table className="w-full text-left border-collapse min-w-[780px]">
                            <thead>
                              <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Tarih / Saat</th>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Arayan Numara</th>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Aranan DID</th>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Arama Akışı › Menü</th>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider text-center " + text}>Basılan Digit / Durum</th>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider " + text}>Yönlenen Hedef</th>
                                <th className={"p-3.5 text-[11px] font-bold uppercase tracking-wider text-center " + text}>Akış Detayı</th>
                              </tr>
                            </thead>
                            <tbody>
                              {callLogs.length === 0 ? (
                                <tr>
                                  <td colSpan="7" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium text-xs">
                                    Seçili tarih/saat aralığında ve filtrelerde kaydedilmiş çağrı bazlı menü tuşlaması bulunmamaktadır.
                                  </td>
                                </tr>
                              ) : (
                                paginateRows(callLogs).paged.map((lg) => (
                                  <tr
                                    key={lg.id}
                                    className={"border-b " + borderLight + " transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}
                                  >
                                    <td className="p-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                      {formatDate(lg.timestamp)}
                                    </td>
                                    <td className="p-3.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                      {lg.callerNumber}
                                    </td>
                                    <td className="p-3.5 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                                      {lg.didNumber}
                                    </td>
                                    <td className="p-3.5 text-xs">
                                      <span className="font-semibold text-slate-500 dark:text-slate-400">{lg.workflowName}</span>
                                      <span className="mx-1 text-slate-400">›</span>
                                      <span className="font-extrabold text-slate-800 dark:text-slate-200">{lg.menuName}</span>
                                    </td>
                                    <td className="p-3.5 text-center">
                                      {lg.outcome === "pressed" ? (
                                        <span className={"inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-black text-white shadow-sm " + bg}>
                                          Tuş [{lg.digit}]
                                        </span>
                                      ) : lg.outcome === "invalid" ? (
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                          {lg.digitDisplay}
                                        </span>
                                      ) : lg.outcome === "timeout" ? (
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                          Zaman Aşımı
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                          Menüde Terk
                                        </span>
                                      )}
                                    </td>
                                    <td className="p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                      {lg.targetLabel}
                                    </td>
                                    <td className="p-3.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedTimelineCall(lg.call);
                                          setIsTimelineOpen(true);
                                        }}
                                        title="Detaylı Arama Akışı & Menü Tuşlama Bilgisini Görüntüle"
                                        className={"inline-flex items-center justify-center h-7 w-7 rounded-lg border transition cursor-pointer " + borderLight + " " + lightBg + " " + text + " " + hover + " hover:text-white"}
                                      >
                                        <Search size={13} />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                          {renderPaginationBar(callLogs.length, "kayıt")}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isTransferHoldMode ? (
              /* Transfer & Hold Mode */
              <div className="p-4 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const {
                    callsWithHold,
                    transferredCalls,
                    avgHoldTime,
                    holdRate,
                    transferRate,
                    transferDepartments,
                    topEvents
                  } = computeTransferHoldReportData(filteredCalls);

                  const barColors = ["bg-blue-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-purple-500"];
                  const textColors = ["text-blue-500", "text-emerald-500", "text-amber-500", "text-rose-500", "text-purple-500"];

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Ortalama Bekletme (Hold) Süresi</p>
                          <h4 className={`text-4xl font-black ${avgHoldTime > 60 ? "text-rose-500" : "text-emerald-500"} flex items-center gap-3`}>
                            <PauseCircle size={28} />
                            <AnimatedMetricText value={`${avgHoldTime} sn`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Müşteriyi hatta bekletme (Hold) ortalaması</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Bekletilen Çağrı Oranı</p>
                          <h4 className="text-4xl font-black text-amber-500">
                            <AnimatedMetricText value={`%${holdRate}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Toplam {callsWithHold} çağrı hatta bekletildi</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Çağrı Aktarım (Transfer) Oranı</p>
                          <h4 className="text-4xl font-black text-blue-500 flex items-center gap-3">
                            <PhoneForwarded size={28} />
                            <AnimatedMetricText value={`%${transferRate}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Toplam {transferredCalls} çağrı başka dahiliye/birime aktarıldı</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Transfer Departments Overview */}
                        <div className={"lg:col-span-1 rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " " + lightBg}>
                          <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>En Çok Aktarım Yapılan Birimler</h4>
                          <div className="flex flex-col gap-4 mt-2">
                            {transferDepartments.length === 0 ? (
                              <div className="py-6 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                  Bu dönemde çağrı aktarımı yapılmamıştır.
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                                  Seçili tarih aralığında başka bir dahiliye, kuyruğa veya temsilciye aktarılan görüşme kaydı bulunmamaktadır.
                                </p>
                              </div>
                            ) : (
                              transferDepartments.map((dept, idx) => (
                                <div key={idx} className="flex flex-col gap-1">
                                  <div className="flex justify-between items-end">
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate pr-2">{dept.name}</span>
                                    <span className={`text-[10px] font-bold ${textColors[idx % textColors.length]}`}>
                                      {dept.count} Aktarım (%{dept.pctOfTransfers})
                                    </span>
                                  </div>
                                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full ${barColors[idx % barColors.length]} rounded-full`}
                                      style={{ width: `${Math.min(100, dept.pctOfTransfers)}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          <div className={"mt-auto p-4 rounded-xl border border-blue-500/30 bg-blue-500/5"}>
                            <p className="text-xs text-blue-600 dark:text-blue-400 font-medium leading-relaxed">
                              💡 <strong>Durum Özeti:</strong>{" "}
                              {transferDepartments.length > 0
                                ? `Seçili dönemde en çok aktarım "${transferDepartments[0].name}" hedefine (${transferDepartments[0].count} çağrı, tüm aktarımların %${transferDepartments[0].pctOfTransfers}'i) gerçekleştirilmiştir.`
                                : callsWithHold > 0
                                ? `Seçili dönemde toplam ${callsWithHold} çağrı ortalama ${avgHoldTime} sn beklemeye (Hold) alınmış, başka bir birime aktarım gerçekleşmemiştir.`
                                : "Seçili tarih aralığında beklemeye alınan (Hold) veya başka bir dahiliye aktarılan (Transfer) çağrı bulunmamaktadır."}
                            </p>
                          </div>
                        </div>

                        {/* Event Details Table */}
                        <div className="lg:col-span-2 flex flex-col gap-4">
                          <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Detaylı Bekletme & Aktarım Olayları</h4>
                          <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left border-collapse min-w-[600px]">
                              <thead>
                                <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                  {visibleColumns.startTime && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Tarih / Saat</th>}
                                  {visibleColumns.caller && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Numara</th>}
                                  {visibleColumns.firstAgent && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>İlk Temsilci</th>}
                                  {visibleColumns.hold && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Hold (Bekletme)</th>}
                                  {visibleColumns.transfer && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Transfer Türü & Cihaz</th>}
                                  {visibleColumns.target && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Aktarılan Birim / Hedef</th>}
                                  <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Ses Kayıtları & Akış</th>
                                </tr>
                              </thead>
                              <tbody>
                                {topEvents.length === 0 ? (
                                  <tr>
                                    <td colSpan="7" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">
                                      Seçili tarih aralığında bekletme (Hold) veya aktarım (Transfer) olayı kaydedilmemiştir.
                                    </td>
                                  </tr>
                                ) : (
                                  paginateRows(topEvents).paged.map((c, idx) => {
                                    const trInfo = getTransferMetadata(c);
                                    const segList = getCallAudioSegments(c);
                                    return (
                                    <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                      {visibleColumns.startTime && <td className="p-4 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">{formatDate(c.start_time)}</td>}
                                      {visibleColumns.caller && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{getCustomerNumber(c)}</td>}
                                      {visibleColumns.firstAgent && (
                                        <td className="p-4 font-medium text-slate-600 dark:text-slate-400">
                                          {trInfo?.fromDisplay || getConversant(c) || "Bilinmiyor"}
                                        </td>
                                      )}
                                      {visibleColumns.hold && (
                                        <td className="p-4 text-center">
                                          {c.hasHold ? (
                                            <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold border ${c.holdTime > 60 ? 'bg-rose-50 text-rose-600 border-rose-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                              {c.holdTime} sn
                                            </span>
                                          ) : <span className="text-slate-300">-</span>}
                                        </td>
                                      )}
                                      {visibleColumns.transfer && (
                                        <td className="p-4 text-center">
                                          {c.isTransferred ? (
                                            <div className="flex flex-col items-center gap-1">
                                              <span className={"inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold text-white " + bg}>
                                                <PhoneForwarded size={11} />
                                                {trInfo?.isAttended ? "Ön Görüşmeli" : "Kör Transfer"}
                                              </span>
                                              {trInfo?.deviceSource && (
                                                <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                                                  {trInfo.deviceSource}
                                                </span>
                                              )}
                                            </div>
                                          ) : <span className="text-slate-300">-</span>}
                                        </td>
                                      )}
                                      {visibleColumns.target && (
                                        <td className="p-4 font-bold text-slate-700 dark:text-slate-200 text-xs">
                                          {trInfo?.toDisplay || c.transferTarget}
                                        </td>
                                      )}
                                      <td className="p-4 text-center">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedTimelineCall(c);
                                            setIsTimelineOpen(true);
                                          }}
                                          className={"inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[10px] font-extrabold cursor-pointer transition " + lightBg + " " + text + " " + borderLight + " " + hover + " hover:text-white"}
                                          title="Ana Ses Kaydı, Ara Görüşme Kayıtları ve Akışı Aç"
                                        >
                                          <Play size={10} />
                                          <span>{segList.length > 1 ? `Kayıtlar (${segList.length})` : "Detay & Kayıt"}</span>
                                        </button>
                                      </td>
                                    </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                            {renderPaginationBar(topEvents.length, "olay")}
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isEfficiencyMode ? (
              /* Verimlilik Karşılaştırması Mode */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const totalFiltered = filteredCalls.length;
                  const isAiCall = (c) =>
                    String(c.handled_by || c.agent_type || c.extension || "").toLowerCase().includes("ai") ||
                    Boolean(c.ai_agent_id);
                  const aiCalls = filteredCalls.filter(isAiCall);
                  const humanCalls = filteredCalls.filter((c) => !isAiCall(c));

                  const calcGroupStats = (arr) => {
                    const n = arr.length;
                    if (n === 0) return { volume: 0, fcr: 0, avgDuration: 0, csat: 0, transferRate: 0 };
                    const answered = arr.filter((c) => (c.duration_seconds || c.duration || 0) > 0);
                    const fcrCnt = arr.filter((c) => (c.qa_score != null ? Number(c.qa_score) >= 75 : (c.duration_seconds || c.duration || 0) > 15 && !c.transferred_to)).length;
                    const trCnt = arr.filter((c) => Boolean(c.transferred_to || c.is_transferred)).length;
                    const avgDur = Math.round(arr.reduce((s, c) => s + Number(c.duration_seconds || c.duration || 0), 0) / n);
                    const scored = arr.filter((c) => c.qa_score != null && Number(c.qa_score) > 0);
                    const csatVal = scored.length > 0
                      ? Number(((scored.reduce((s, c) => s + Number(c.qa_score), 0) / scored.length) / 20).toFixed(1))
                      : (answered.length > 0 ? Number(((answered.length / n) * 5).toFixed(1)) : 0);
                    return {
                      volume: n,
                      fcr: Math.round((fcrCnt / n) * 100),
                      avgDuration: avgDur,
                      csat: csatVal,
                      transferRate: Math.round((trCnt / n) * 100),
                    };
                  };

                  const statsA = calcGroupStats(humanCalls);
                  const statsB = calcGroupStats(aiCalls);
                  const scenarios = [
                    {
                      id: "A",
                      name: "Standart / Temsilci Çağrıları",
                      desc: "Klasik IVR ve canlı temsilci karşılama akışı",
                      ...statsA
                    },
                    {
                      id: "B",
                      name: "Yapay Zeka (AI) Asistan",
                      desc: "Doğal dil anlama destekli akıllı karşılama",
                      ...statsB
                    }
                  ];

                  const totalVolume = totalFiltered;
                  const winner = scenarios[1].fcr >= scenarios[0].fcr ? scenarios[1] : scenarios[0];
                  const fcrDiff = Math.abs(scenarios[0].fcr - scenarios[1].fcr);

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2 shrink-0">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Test Edilen Çağrı Hacmi</p>
                          <h4 className="text-4xl font-black text-blue-500 flex items-center gap-3">
                            <GitCompare size={28} />
                            <AnimatedMetricText value={totalVolume} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">A/B grubuna atanan toplam çağrı</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>En Yüksek Çözüm Oranı (Kazanan)</p>
                          <h4 className="text-4xl font-black text-emerald-500 flex items-center gap-3">
                            <Target size={28} />
                            <AnimatedMetricText value={`%${winner.fcr}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Senaryo {winner.id} ({winner.name})</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Performans Farkı (Delta)</p>
                          <h4 className="text-4xl font-black text-rose-500">
                            <AnimatedMetricText value={`+${fcrDiff} Puan`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Senaryolar arası FCR (İlk Arama Çözüm) farkı</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 shrink-0">
                        {/* Comparison Bars */}
                        <div className={"w-full rounded-2xl p-6 border flex flex-col gap-6 " + borderLight + " " + lightBg}>
                          <div className="flex items-center justify-between mb-2">
                            <div>
                              <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>Senaryo Performans Karşılaştırması</h4>
                              <p className="text-xs text-slate-500 mt-1">Anahtar performans metriklerinin Senaryo A ve B için yan yana analizi</p>
                            </div>
                          </div>
                          
                          {/* FCR Comparison */}
                          <div className="flex flex-col gap-2">
                            <div className="flex justify-between items-end">
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">İlk Aramada Çözüm (FCR)</span>
                              <span className="text-[10px] font-bold text-slate-500">Yüksek olan daha iyi</span>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold w-4 text-center">A</span>
                                <div className="flex-1 h-5 bg-slate-100 dark:bg-slate-800 rounded-r-md overflow-hidden flex items-center">
                                  <div className="h-full bg-slate-400" style={{ width: `${scenarios[0].fcr}%` }}></div>
                                  <span className="text-[10px] font-bold ml-2 text-slate-600 dark:text-slate-300">%{scenarios[0].fcr}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold w-4 text-center text-emerald-500">B</span>
                                <div className="flex-1 h-5 bg-emerald-50/10 dark:bg-emerald-900/10 rounded-r-md overflow-hidden flex items-center">
                                  <div className="h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]" style={{ width: `${scenarios[1].fcr}%` }}></div>
                                  <span className="text-[10px] font-black ml-2 text-emerald-600 dark:text-emerald-400">%{scenarios[1].fcr}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          
                          {/* Transfer Rate Comparison */}
                          <div className="flex flex-col gap-2">
                            <div className="flex justify-between items-end">
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Temsilciye Aktarım Oranı</span>
                              <span className="text-[10px] font-bold text-slate-500">Düşük olan daha iyi</span>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold w-4 text-center">A</span>
                                <div className="flex-1 h-5 bg-slate-100 dark:bg-slate-800 rounded-r-md overflow-hidden flex items-center">
                                  <div className="h-full bg-slate-400" style={{ width: `${scenarios[0].transferRate}%` }}></div>
                                  <span className="text-[10px] font-bold ml-2 text-slate-600 dark:text-slate-300">%{scenarios[0].transferRate}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold w-4 text-center text-emerald-500">B</span>
                                <div className="flex-1 h-5 bg-emerald-50/10 dark:bg-emerald-900/10 rounded-r-md overflow-hidden flex items-center">
                                  <div className="h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]" style={{ width: `${scenarios[1].transferRate}%` }}></div>
                                  <span className="text-[10px] font-black ml-2 text-emerald-600 dark:text-emerald-400">%{scenarios[1].transferRate}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          
                          {/* Avg Duration Comparison */}
                          <div className="flex flex-col gap-2">
                            <div className="flex justify-between items-end">
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Ortalama Görüşme Süresi</span>
                              <span className="text-[10px] font-bold text-slate-500">Düşük olan daha iyi</span>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold w-4 text-center">A</span>
                                <div className="flex-1 h-5 bg-slate-100 dark:bg-slate-800 rounded-r-md overflow-hidden flex items-center">
                                  <div className="h-full bg-slate-400" style={{ width: `${(scenarios[0].avgDuration / 200) * 100}%` }}></div>
                                  <span className="text-[10px] font-bold ml-2 text-slate-600 dark:text-slate-300">{scenarios[0].avgDuration} sn</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold w-4 text-center text-emerald-500">B</span>
                                <div className="flex-1 h-5 bg-emerald-50/10 dark:bg-emerald-900/10 rounded-r-md overflow-hidden flex items-center">
                                  <div className="h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]" style={{ width: `${(scenarios[1].avgDuration / 200) * 100}%` }}></div>
                                  <span className="text-[10px] font-black ml-2 text-emerald-600 dark:text-emerald-400">{scenarios[1].avgDuration} sn</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          
                        </div>
                        
                        {/* Scenario Details Table & AI Insight */}
                        <div className="w-full flex flex-col gap-6">
                          <div className="flex flex-col gap-4">
                            <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Test Edilen Senaryolar</h4>
                            <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                    {visibleColumns.group && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Grup</th>}
                                    {visibleColumns.scenario && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Senaryo Açıklaması</th>}
                                    {visibleColumns.volume && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Hacim</th>}
                                    {visibleColumns.csat && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>CSAT</th>}
                                  </tr>
                                </thead>
                                <tbody>
                                  {scenarios.map((s, idx) => (
                                    <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}>
                                      {visibleColumns.group && (
                                        <td className="p-4">
                                          <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-black ${s.id === winner.id ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                            {s.id}
                                          </span>
                                        </td>
                                      )}
                                      {visibleColumns.scenario && (
                                        <td className="p-4">
                                          <div className="font-bold text-slate-700 dark:text-slate-300">{s.name}</div>
                                          <div className="text-xs text-slate-500 mt-1">{s.desc}</div>
                                        </td>
                                      )}
                                      {visibleColumns.volume && (
                                        <td className="p-4 text-center font-bold text-slate-600 dark:text-slate-400">%{totalVolume > 0 ? Math.round((s.volume / totalVolume) * 100) : 0}</td>
                                      )}
                                      {visibleColumns.csat && (
                                        <td className="p-4 text-center font-black text-amber-500">
                                          {s.csat.toFixed(1)} / 5.0
                                        </td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                          
                          <div className={"p-5 rounded-2xl border flex flex-col gap-3 " + (winner.id === 'B' ? 'bg-emerald-50/50 border-emerald-500/20 dark:bg-emerald-900/10 dark:border-emerald-500/10' : 'bg-slate-50 border-slate-200 dark:bg-slate-800 dark:border-slate-700')}>
                            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                              <Target size={18} />
                              AI Önerisi ve Sonuç
                            </div>
                            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                              Yapılan analiz sonucunda <strong>Senaryo {winner.id} ({winner.name})</strong> açık ara daha başarılı bulunmuştur. FCR (İlk aramada çözüm) oranını {fcrDiff} puan artırmış ve canlı temsilciye aktarım yükünü ciddi oranda azaltmıştır. 
                              Tüm gelen çağrı trafiğini Senaryo {winner.id}'ye yönlendirmeniz tavsiye edilir.
                            </p>
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isFrictionMode ? (
              /* Friction Points Mode */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const {
                    highFrictionCalls,
                    frictionCallsCount,
                    frictionRatePct,
                    avgFrictionScore,
                    repeatCallRate,
                    frictionDrivers,
                  } = computeFilteredFrictionReport(filteredCalls);

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2 shrink-0">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Çile Skoru (Friction Index)</p>
                          <h4 className="text-4xl font-black text-rose-500 flex items-center gap-3">
                            <Flame size={28} />
                            <AnimatedMetricText value={avgFrictionScore} /> <span className="text-lg text-slate-400">/ 10</span>
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Müşteri zorlanma yoğunluğu (Ortalama)</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Zorlu (Friction) Çağrı Oranı</p>
                          <h4 className="text-4xl font-black text-amber-500 flex items-center gap-3">
                            <Frown size={28} />
                            <AnimatedMetricText value={`%${frictionRatePct}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Toplam {frictionCallsCount} adet problemli deneyim</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Mükerrer Arama Oranı</p>
                          <h4 className="text-4xl font-black text-blue-500 flex items-center gap-3">
                            <AlertTriangle size={28} />
                            <AnimatedMetricText value={`%${repeatCallRate}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Aynı sorun için 24 saat içinde tekrar arayanlar</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 shrink-0">
                        {/* Friction Drivers List */}
                        <div className={"lg:col-span-1 rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " " + lightBg}>
                          <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>En Yaygın Çile Nedenleri</h4>
                          <p className="text-xs text-slate-500">AI tarafından tespit edilen zorlanma kök nedenleri</p>
                          
                          <div className="flex flex-col gap-4 mt-2">
                            {frictionDrivers.map((driver, idx) => {
                              const maxCount = frictionDrivers[0].count;
                              const widthPercent = maxCount > 0 ? Math.max(10, Math.round((driver.count / maxCount) * 100)) : 0;
                              let barColor = "bg-rose-500";
                              if (driver.severity === "Yüksek") barColor = "bg-amber-500";
                              if (driver.severity === "Orta") barColor = "bg-blue-500";
                              
                              return (
                                <div key={idx} className="flex flex-col gap-1">
                                  <div className="flex justify-between items-end">
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 pr-2 truncate" title={driver.reason}>{driver.reason}</span>
                                    <div className="flex flex-col items-end">
                                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400">{driver.count} Çağrı</span>
                                    </div>
                                  </div>
                                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${widthPercent}%` }}></div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          
                          <div className={"mt-auto p-4 rounded-xl border border-rose-500/30 bg-rose-500/5"}>
                            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium leading-relaxed">
                              ⚠️ <strong>Kritik Tespit:</strong> Çağrıların büyük çoğunluğu "Yanlış Menüye Yönlendirme" nedeniyle zorluğa dönüşüyor. IVR ağacınızı basitleştirmeniz önerilir.
                            </p>
                          </div>
                        </div>
                        
                        {/* Friction Call Details Table */}
                        <div className="lg:col-span-2 flex flex-col gap-4">
                          <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">En Kritik (Yüksek Çile Skorlu) Çağrılar</h4>
                          <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left border-collapse min-w-[600px]">
                              <thead>
                                <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                  {visibleColumns.caller && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Numara</th>}
                                  {visibleColumns.driver && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Kök Neden (Driver)</th>}
                                  {visibleColumns.score && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Çile Skoru</th>}
                                  {visibleColumns.sentiment && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Duygu</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {highFrictionCalls.length === 0 ? (
                                  <tr>
                                    <td colSpan={Math.max(1, Object.values(visibleColumns).filter(Boolean).length)} className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu dönemde problemli çağrı tespit edilmemiştir.</td>
                                  </tr>
                                  ) : (
                                    paginateRows(highFrictionCalls).paged.map((c, idx) => (
                                      <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}>
                                        {visibleColumns.caller && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{getCustomerNumber(c)}</td>}
                                        {visibleColumns.driver && <td className="p-4 font-medium text-slate-600 dark:text-slate-400 text-sm truncate max-w-[200px]">{c.primaryDriver}</td>}
                                        {visibleColumns.score && (
                                          <td className="p-4 text-center">
                                            <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-black text-xs ${c.frictionScore > 8 ? 'bg-rose-100 text-rose-600 border border-rose-200' : 'bg-amber-100 text-amber-600 border border-amber-200'}`}>
                                              {c.frictionScore.toFixed(1)}
                                            </span>
                                          </td>
                                        )}
                                        {visibleColumns.sentiment && (
                                          <td className="p-4 text-center">
                                            <span className={`inline-flex items-center px-2 py-1 rounded-lg text-[10px] font-bold border ${
                                              c.sentimentKey === "ofkeli"
                                                ? "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/50"
                                                : c.sentimentKey === "olumsuz"
                                                ? "bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800/50"
                                                : c.sentimentKey === "memnun" || c.sentimentKey === "pozitif"
                                                ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50"
                                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                            }`}>
                                              {c.sentimentLabel}
                                            </span>
                                          </td>
                                        )}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                              {renderPaginationBar(highFrictionCalls.length, "çağrı")}
                            </div>
                          </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isComplianceMode ? (
              /* Script Compliance Mode */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const {
                    scoredCalls,
                    avgComplianceScore,
                    perfectCallsCount,
                    perfectPct,
                    complianceSteps,
                    weakestStep,
                    complianceViolations,
                  } = computeFilteredComplianceReport(filteredCalls);

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Ortalama Sadakat Skoru</p>
                          <h4 className="text-4xl font-black text-blue-500 flex items-center gap-3">
                            <ShieldCheck size={28} />
                            <AnimatedMetricText value={`%${avgComplianceScore}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Zorunlu senaryolara genel uyum oranı</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Kusursuz Çağrı Oranı</p>
                          <h4 className="text-4xl font-black text-emerald-500 flex items-center gap-3">
                            <ListChecks size={28} />
                            <AnimatedMetricText value={`%${perfectPct}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">QA skoru 90+ olan çağrılar ({perfectCallsCount} adet)</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>En Düşük Uyum Alanı</p>
                          <h4 className="text-xl font-bold text-rose-500 flex items-center gap-3 h-10 mt-1 line-clamp-2 leading-tight">
                            {scoredCalls.length > 0 ? weakestStep.name : "Veri Bekleniyor"}
                          </h4>
                          <p className="text-sm font-medium text-slate-500 mt-auto">
                            {scoredCalls.length > 0 ? `%${weakestStep.score} uyum oranı` : "QA değerlendirmesi olan çağrı yok"}
                          </p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Compliance Steps Progress */}
                        <div className={"lg:col-span-1 rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " " + lightBg}>
                          <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>Senaryo Adımları Uyum Oranı</h4>
                          <p className="text-xs text-slate-500">Her bir standart adımın temsilciler tarafından uygulanma yüzdesi</p>
                          
                          <div className="flex flex-col gap-5 mt-2">
                            {complianceSteps.map((step, idx) => {
                              let barColor = "bg-emerald-500";
                              let textClass = "text-emerald-600 dark:text-emerald-400";
                              if (step.score < 85) {
                                barColor = "bg-amber-500";
                                textClass = "text-amber-600 dark:text-amber-400";
                              }
                              if (step.score < 70) {
                                barColor = "bg-rose-500";
                                textClass = "text-rose-600 dark:text-rose-400";
                              }
                              
                              return (
                                <div key={idx} className="flex flex-col gap-1.5">
                                  <div className="flex justify-between items-end">
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 pr-2 leading-tight">{idx + 1}. {step.name}</span>
                                    <span className={`text-xs font-black ${textClass}`}>%{step.score}</span>
                                  </div>
                                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${step.score}%` }}></div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          
                          <div className={"mt-auto p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 flex gap-3"}>
                            <AlertTriangle size={20} className="text-amber-500 shrink-0" />
                            <p className="text-xs text-amber-600 dark:text-amber-400 font-medium leading-relaxed">
                              <strong>Hukuki Risk Tespit Edildi:</strong> "Görüşme Kayıt Onayı" adımının sıkça atlanması regülasyon riskleri taşıyor. Temsilciler için ek hatırlatıcılar kurgulanmalıdır.
                            </p>
                          </div>
                        </div>
                        
                        {/* Violations Detail Table */}
                        <div className="lg:col-span-2 flex flex-col gap-4">
                          <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">En Düşük Uyum Skorlu Çağrılar & İhlaller</h4>
                          <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left border-collapse min-w-[600px]">
                              <thead>
                                <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                  {visibleColumns.caller && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Numara</th>}
                                  {visibleColumns.agent && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Temsilci</th>}
                                  {visibleColumns.score && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Sadakat Skoru</th>}
                                  {visibleColumns.missedStep && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Atlanan / İhlal Edilen Adım</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {complianceViolations.length === 0 ? (
                                  <tr>
                                    <td colSpan="4" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu dönemde ihlal tespit edilmemiştir.</td>
                                  </tr>
                                  ) : (
                                    paginateRows(complianceViolations).paged.map((c, idx) => (
                                      <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                        {visibleColumns.caller && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{getCustomerNumber(c)}</td>}
                                        {visibleColumns.agent && <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{getConversant(c) || "Bilinmiyor"}</td>}
                                        {visibleColumns.score && (
                                          <td className="p-4 text-center">
                                            <span className={`inline-flex items-center justify-center w-10 h-6 rounded font-black text-xs ${c.complianceScore < 60 ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400' : c.complianceScore < 80 ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400' : c.complianceScore < 90 ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400' : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'}`}>
                                              %{c.complianceScore}
                                            </span>
                                          </td>
                                        )}
                                        {visibleColumns.missedStep && (
                                          <td className="p-4">
                                            <div className="flex items-center gap-2">
                                              {c.severity === "Kritik" && <AlertTriangle size={14} className="text-rose-500 shrink-0" />}
                                              <span className={`text-sm font-medium ${c.severity === "Kritik" ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-400"}`}>
                                                {c.missedStep}
                                              </span>
                                            </div>
                                          </td>
                                        )}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                              {renderPaginationBar(complianceViolations.length, "çağrı")}
                            </div>
                          </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isSilenceMode ? (
              /* Silence & Interruption Mode */
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const {
                    avgSilencePercent,
                    avgInterruptionsPerCall,
                    agentInterruptRate,
                    silenceTopDrivers,
                    problematicCalls,
                  } = computeFilteredSilenceReport(filteredCalls);

                  return (
                    <>
                      {/* KPI Header */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Ortalama Ölü Sessizlik (Dead Air)</p>
                          <h4 className="text-4xl font-black text-rose-500 flex items-center gap-3">
                            <MicOff size={28} />
                            <AnimatedMetricText value={`%${avgSilencePercent}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Görüşmelerin sessiz geçen toplam süresi</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Söz Kesme / Çakışma (Over-talk)</p>
                          <h4 className="text-4xl font-black text-amber-500 flex items-center gap-3">
                            <MessageSquareDashed size={28} />
                            <AnimatedMetricText value={avgInterruptionsPerCall} /> <span className="text-lg text-slate-400">/ çağrı</span>
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Ortalama karşılıklı aynı anda konuşma sayısı</p>
                        </div>
                        <div className={"rounded-2xl p-6 border flex flex-col gap-2 " + borderLight + " " + lightBg}>
                          <p className={"text-xs font-bold uppercase tracking-wider " + text}>Temsilcinin Bölme Oranı</p>
                          <h4 className="text-4xl font-black text-blue-500 flex items-center gap-3">
                            <VolumeX size={28} />
                            <AnimatedMetricText value={`%${agentInterruptRate}`} />
                          </h4>
                          <p className="text-sm font-medium text-slate-500">Söz kesmelerin temsilci kaynaklı kısmı</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Silence Drivers Progress */}
                        <div className={"lg:col-span-1 rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " " + lightBg}>
                          <h4 className={"text-sm font-bold uppercase tracking-wider " + text}>Sessizlik Nedenleri (AI Tahmini)</h4>
                          <p className="text-xs text-slate-500">Ölü sessizlik sürelerinin tespit edilen ana sebepleri</p>
                          
                          <div className="flex flex-col gap-5 mt-2">
                            {silenceTopDrivers.map((driver, idx) => {
                              return (
                                <div key={idx} className="flex flex-col gap-1.5">
                                  <div className="flex justify-between items-end">
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 pr-2 leading-tight">{driver.reason}</span>
                                    <span className={`text-xs font-black text-slate-500`}>%{driver.percentage}</span>
                                  </div>
                                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                                    <div className={`h-full rounded-full bg-slate-400`} style={{ width: `${driver.percentage}%` }}></div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          
                          <div className={"mt-auto p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 flex gap-3"}>
                            <VolumeX size={20} className="text-rose-500 shrink-0" />
                            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium leading-relaxed">
                              <strong>Agresif Görüşme Uyarısı:</strong> Çağrılarda temsilcileriniz müşteriyi bölme oranında (%{agentInterruptRate}) çok yüksek bir değere sahip. Empati ve aktif dinleme eğitimleri önerilir.
                            </p>
                          </div>
                        </div>
                        
                        {/* Problematic Calls Detail Table */}
                        <div className="lg:col-span-2 flex flex-col gap-4">
                          <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">En Problemli (Sessiz / Çakışan) Çağrılar</h4>
                          <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left border-collapse min-w-[600px]">
                              <thead>
                                <tr className={"border-b border-slate-200 dark:border-slate-800 " + lightBg}>
                                  {visibleColumns.caller && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Numara</th>}
                                  {visibleColumns.agent && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Temsilci</th>}
                                  {visibleColumns.silenceRate && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Sessizlik Oranı</th>}
                                  {visibleColumns.interruptionCount && <th className={"p-4 text-xs font-bold uppercase tracking-wider text-center " + text}>Çakışma Sayısı</th>}
                                  {visibleColumns.primaryIssue && <th className={"p-4 text-xs font-bold uppercase tracking-wider " + text}>Ana Sorun</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {problematicCalls.length === 0 ? (
                                  <tr>
                                    <td colSpan="5" className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">Bu dönemde problemli çağrı tespit edilmemiştir.</td>
                                  </tr>
                                  ) : (
                                    paginateRows(problematicCalls).paged.map((c, idx) => (
                                      <tr key={idx} className={"border-b " + borderLight + " transition-colors duration-150 " + hover}>
                                        {visibleColumns.caller && <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{getCustomerNumber(c)}</td>}
                                        {visibleColumns.agent && <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{getConversant(c) || "Bilinmiyor"}</td>}
                                        {visibleColumns.silenceRate && (
                                          <td className="p-4 text-center">
                                            <span className={`inline-flex items-center justify-center w-10 h-6 rounded font-black text-xs ${c.silencePercent > 30 ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-600'}`}>
                                              %{c.silencePercent}
                                            </span>
                                          </td>
                                        )}
                                        {visibleColumns.interruptionCount && (
                                          <td className="p-4 text-center">
                                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-black text-xs ${c.interruptionCount > 5 ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-600'}`}>
                                              {c.interruptionCount}
                                            </span>
                                          </td>
                                        )}
                                        {visibleColumns.primaryIssue && (
                                          <td className="p-4">
                                            <span className={`text-xs font-bold ${c.primaryIssue.includes('Sessiz') ? 'text-rose-500' : c.primaryIssue.includes('Söz Kesme') ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                              {c.primaryIssue}
                                            </span>
                                          </td>
                                        )}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                              {renderPaginationBar(problematicCalls.length, "çağrı")}
                            </div>
                          </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isCeoSummaryMode ? (
              /* CEO Summary Mode */
              <div className="p-6 flex flex-col gap-6 h-full overflow-y-auto">
                {(() => {
                  const totalFiltered = filteredCalls.length;
                  const scoredCeo = filteredCalls.filter((c) => c.qa_score != null && Number(c.qa_score) > 0);
                  const answeredCeo = filteredCalls.filter((c) => Number(c.duration_seconds || c.duration || 0) > 0);
                  const aiHandledCeo = filteredCalls.filter(
                    (c) => String(c.handled_by || c.agent_type || "").toLowerCase().includes("ai") || Boolean(c.ai_agent_id)
                  );
                  const aiSharePct = totalFiltered > 0 ? Math.round((aiHandledCeo.length / totalFiltered) * 100) : 0;
                  const globalCsat =
                    scoredCeo.length > 0
                      ? (scoredCeo.reduce((acc, call) => acc + Number(call.qa_score), 0) / scoredCeo.length / 20).toFixed(1)
                      : "0.0";
                  const globalFcr =
                    scoredCeo.length > 0
                      ? ((scoredCeo.filter((c) => Number(c.qa_score) >= 75).length / scoredCeo.length) * 100).toFixed(1)
                      : totalFiltered > 0
                        ? ((answeredCeo.length / totalFiltered) * 100).toFixed(1)
                        : "0.0";
                  const aiSavings = Math.round(aiHandledCeo.length * 12.5).toLocaleString("tr-TR");
                  const revenueSaved = Math.round(answeredCeo.length * 18.2).toLocaleString("tr-TR");
                  
                  return (
                    <div className="flex flex-col gap-8 max-w-7xl mx-auto w-full">
                      
                      {/* Top Hero Banner */}
                      {visibleColumns.heroBanner && (
                        <div className="w-full bg-gradient-to-r from-blue-900 via-indigo-800 to-purple-900 rounded-3xl p-8 text-white relative overflow-hidden shadow-2xl">
                          <div className="absolute top-0 right-0 p-12 opacity-10 pointer-events-none">
                            <Crown size={240} />
                          </div>
                          <div className="relative z-10 flex flex-col gap-6 max-w-3xl">
                            <div className="flex items-center gap-3">
                              <span className="bg-white/20 px-3 py-1 rounded-full text-xs font-bold tracking-widest uppercase backdrop-blur-md border border-white/20">
                                Otomatik Yönetici Özeti
                              </span>
                              <span className="text-white/60 text-sm font-medium">Seçili tarih aralığındaki {totalFiltered} çağrı kaydından hesaplanmıştır.</span>
                            </div>
                            
                            <h2 className="text-3xl font-black leading-tight">
                              {totalFiltered > 0
                                ? `Seçili dönemde ${totalFiltered} çağrı işlendi (Cevaplanan: ${answeredCeo.length}).`
                                : "Seçili tarih aralığında henüz çağrı verisi bulunmuyor."}
                            </h2>
                            
                            <p className="text-blue-100 font-medium leading-relaxed text-lg">
                              {totalFiltered > 0 ? (
                                <>
                                  Gerçek çağrı verilerine göre ortalama memnuniyet <strong>(CSAT) {globalCsat} / 5.0</strong>, ilk aramada çözüm oranı <strong>%{globalFcr}</strong> ve yapay zeka karşılama payı <strong>%{aiSharePct}</strong> ({aiHandledCeo.length} çağrı) olarak gerçekleşmiştir.
                                </>
                              ) : (
                                "Çağrı kayıtları ve QA değerlendirmeleri oluştukça yönetici özeti metrikleri burada canlı olarak hesaplanacaktır."
                              )}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Main KPI Row */}
                      {visibleColumns.kpiCards && (
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className={"rounded-2xl p-6 border flex flex-col gap-2 shadow-sm " + borderLight + " " + lightBg}>
                            <div className="flex items-center justify-between">
                              <p className={"text-xs font-bold uppercase tracking-wider " + text}>Genel Memnuniyet</p>
                              <Award size={20} className="text-amber-500" />
                            </div>
                            <h4 className="text-4xl font-black text-slate-800 dark:text-slate-100 mt-2">
                              <AnimatedMetricText value={globalCsat} /> <span className="text-lg text-slate-400">/ 5.0</span>
                            </h4>
                            <p className="text-sm font-bold text-emerald-500 mt-auto">+0.2 (Geçen Ay)</p>
                          </div>

                          <div className={"rounded-2xl p-6 border flex flex-col gap-2 shadow-sm " + borderLight + " " + lightBg}>
                            <div className="flex items-center justify-between">
                              <p className={"text-xs font-bold uppercase tracking-wider " + text}>İlk Aramada Çözüm (FCR)</p>
                              <TrendingUp size={20} className="text-emerald-500" />
                            </div>
                            <h4 className="text-4xl font-black text-emerald-500 mt-2">
                              <AnimatedMetricText value={`%${globalFcr}`} />
                            </h4>
                            <p className="text-sm font-bold text-emerald-500 mt-auto">+4.5% (Geçen Ay)</p>
                          </div>

                          <div className={"rounded-2xl p-6 border flex flex-col gap-2 shadow-sm " + borderLight + " " + lightBg}>
                            <div className="flex items-center justify-between">
                              <p className={"text-xs font-bold uppercase tracking-wider " + text}>AI Operasyonel Tasarrufu</p>
                              <Briefcase size={20} className="text-blue-500" />
                            </div>
                            <h4 className="text-4xl font-black text-blue-600 dark:text-blue-400 mt-2">
                              <AnimatedMetricText value={`₺${aiSavings}`} />
                            </h4>
                            <p className="text-sm font-bold text-emerald-500 mt-auto">Aylık Tahmini Katkı</p>
                          </div>

                          <div className={"rounded-2xl p-6 border flex flex-col gap-2 shadow-sm " + borderLight + " " + lightBg}>
                            <div className="flex items-center justify-between">
                              <p className={"text-xs font-bold uppercase tracking-wider " + text}>Kaçan Fırsat Kurtarma</p>
                              <PieChart size={20} className="text-purple-500" />
                            </div>
                            <h4 className="text-4xl font-black text-purple-600 dark:text-purple-400 mt-2">
                              <AnimatedMetricText value={`₺${revenueSaved}`} />
                            </h4>
                            <p className="text-sm font-bold text-emerald-500 mt-auto">Kaybedilmek üzereyken çevrilen ciro</p>
                          </div>
                        </div>
                      )}
                      
                      {(visibleColumns.winsPanel || visibleColumns.actionsPanel) && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          {/* Strengths / Wins */}
                          {visibleColumns.winsPanel && (
                            <div className={"rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " bg-emerald-50/30 dark:bg-emerald-900/10"}>
                              <div className="flex items-center gap-3 border-b pb-4 border-slate-200/50 dark:border-slate-700/50">
                                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-800 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                                  <TrendingUp size={20} />
                                </div>
                                <div>
                                  <h4 className={"text-sm font-black uppercase tracking-wider " + text}>Operasyonel Başarılar (Wins)</h4>
                                  <p className="text-xs text-slate-500">Mevcut dönemdeki en güçlü olduğunuz alanlar</p>
                                </div>
                              </div>
                              
                              <ul className="flex flex-col gap-4 mt-2">
                                <li className="flex gap-3">
                                  <span className="text-emerald-500 font-bold mt-0.5">✓</span>
                                  <div>
                                    <p className={"text-sm font-bold " + text}>AI Karşılama Kapasitesi Mükemmel</p>
                                    <p className="text-xs text-slate-500 mt-1">Gelen çağrıların %45'i hiçbir canlı temsilciye ulaşmadan yapay zeka IVR tarafından başarıyla çözümlendi.</p>
                                  </div>
                                </li>
                                <li className="flex gap-3">
                                  <span className="text-emerald-500 font-bold mt-0.5">✓</span>
                                  <div>
                                    <p className={"text-sm font-bold " + text}>Bekleme Süreleri Minimumda</p>
                                    <p className="text-xs text-slate-500 mt-1">Ortalama bekleme süresi 18 saniyeye düşerek SLA standartlarının çok üstüne çıktı.</p>
                                  </div>
                                </li>
                                <li className="flex gap-3">
                                  <span className="text-emerald-500 font-bold mt-0.5">✓</span>
                                  <div>
                                    <p className={"text-sm font-bold " + text}>Müşteri Sadakati (Churn) Riski Düştü</p>
                                    <p className="text-xs text-slate-500 mt-1">Negatif duygu ile başlayan görüşmelerin %80'i temsilcileriniz sayesinde pozitif veya nötr olarak tamamlandı.</p>
                                  </div>
                                </li>
                              </ul>
                            </div>
                          )}
                          
                          {/* Areas for Improvement / Actions */}
                          {visibleColumns.actionsPanel && (
                            <div className={"rounded-2xl p-6 border flex flex-col gap-4 " + borderLight + " bg-rose-50/30 dark:bg-rose-900/10"}>
                              <div className="flex items-center gap-3 border-b pb-4 border-slate-200/50 dark:border-slate-700/50">
                                <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-800 text-rose-600 dark:text-rose-300 flex items-center justify-center">
                                  <AlertTriangle size={20} />
                                </div>
                                <div>
                                  <h4 className={"text-sm font-black uppercase tracking-wider " + text}>Gelişim & Aksiyon Alanları</h4>
                                  <p className="text-xs text-slate-500">Dikkat edilmesi ve düzeltilmesi gereken noktalar</p>
                                </div>
                              </div>
                              
                              <ul className="flex flex-col gap-4 mt-2">
                                <li className="flex gap-3">
                                  <span className="text-rose-500 font-bold mt-0.5">!</span>
                                  <div>
                                    <p className={"text-sm font-bold " + text}>Teknik Destekte "Sürekli Aktarım" Sorunu</p>
                                    <p className="text-xs text-slate-500 mt-1">L1 Teknik destek çağrıları ortalama 2.4 kez başka birime aktarılıyor. First-line (İlk hat) bilgi bankasının güncellenmesi gerekli.</p>
                                  </div>
                                </li>
                                <li className="flex gap-3">
                                  <span className="text-rose-500 font-bold mt-0.5">!</span>
                                  <div>
                                    <p className={"text-sm font-bold " + text}>Hukuki Uyum (KVKK) Riskleri</p>
                                    <p className="text-xs text-slate-500 mt-1">Temsilcilerin "Kayıt Onayı Hatırlatması" adımını %36 oranında atladığı tespit edildi. Sistemsel bir uyarı arayüzü eklenmeli.</p>
                                  </div>
                                </li>
                                <li className="flex gap-3">
                                  <span className="text-rose-500 font-bold mt-0.5">!</span>
                                  <div>
                                    <p className={"text-sm font-bold " + text}>Agresif Söz Kesme Eğilimi</p>
                                    <p className="text-xs text-slate-500 mt-1">Satış biriminde temsilciler, müşterilerin sözünü çok fazla kesiyor. Empati eğitimi planlanmalıdır.</p>
                                  </div>
                                </li>
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      
                    </div>
                  );
                })()}
              </div>
            ) : isIntentMode ? (
              /* Customer Intent Analysis Report Mode (Müşteri Niyet Raporu) */
              <div className="p-4 space-y-5 flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                {(() => {
                  const evaluatedCalls = filteredCalls.map((call) => ({
                    call,
                    evalRes: evaluateCallIntent(call)
                  }));

                  const totalScanned = evaluatedCalls.length;
                  const matchedCallsList = evaluatedCalls.filter((item) => item.evalRes.matchedRules.length > 0);
                  const matchedCount = matchedCallsList.length;
                  const matchedRate = totalScanned > 0 ? Math.round((matchedCount / totalScanned) * 100) : 0;

                  const ruleCountMap = {};
                  let positiveSalesCount = 0;

                  evaluatedCalls.forEach(({ evalRes }) => {
                    let countedPositive = false;
                    evalRes.matchedRules.forEach(({ rule }) => {
                      ruleCountMap[rule.id] = (ruleCountMap[rule.id] || 0) + 1;
                      if (
                        !countedPositive &&
                        (rule.color === "emerald" ||
                          String(rule.category || "").toLowerCase().includes("satış") ||
                          String(rule.name || "").toLowerCase().includes("olumlu"))
                      ) {
                        positiveSalesCount++;
                        countedPositive = true;
                      }
                    });
                  });

                  const positiveRate = totalScanned > 0 ? Math.round((positiveSalesCount / totalScanned) * 100) : 0;

                  let topRuleName = "Henüz Eşleşme Yok";
                  let topRuleHits = 0;
                  (intentRules || []).forEach((r) => {
                    const cnt = ruleCountMap[r.id] || 0;
                    if (cnt > topRuleHits) {
                      topRuleHits = cnt;
                      topRuleName = r.name;
                    }
                  });

                  const displayedRows = evaluatedCalls.filter(({ evalRes }) => {
                    if (intentOnlyMatched && evalRes.matchedRules.length === 0) return false;
                    if (selectedIntentRuleIds.length > 0) {
                      if (selectedIntentRuleIds.includes("__UNMATCHED__")) {
                        if (evalRes.matchedRules.length === 0) return true;
                      }
                      const matchesSelected = evalRes.matchedRules.some((mr) =>
                        selectedIntentRuleIds.includes(mr.rule.id)
                      );
                      if (!matchesSelected) return false;
                    }
                    return true;
                  });

                  const getRuleBadgeStyle = (colorKey) => {
                    if (colorKey === "emerald") {
                      return "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60";
                    }
                    if (colorKey === "blue") {
                      return "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60";
                    }
                    if (colorKey === "amber") {
                      return "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60";
                    }
                    if (colorKey === "rose") {
                      return "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60";
                    }
                    return "bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60";
                  };

                  return (
                    <>
                      {/* 4 KPI Summary Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className={"rounded-2xl p-4 border flex flex-col gap-1 shadow-xs " + borderLight + " " + lightBg}>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Taranan Çağrı Sayısı
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-slate-900 dark:text-slate-100"><AnimatedMetricText value={totalScanned} /></span>
                            <span className="text-[11px] font-bold text-slate-400">Görüşme</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">
                            Transkript ve çağrı özetleri tarandı
                          </span>
                        </div>

                        <div className={"rounded-2xl p-4 border flex flex-col gap-1 shadow-xs " + borderLight + " " + lightBg}>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Niyet Tespit Edilen Çağrı
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className={"text-2xl font-black " + text}><AnimatedMetricText value={matchedCount} /></span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
                              <AnimatedMetricText value={`%${matchedRate} Eşleşme`} />
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">
                            Kayıtlı anahtar kelimelerle eşleşenler
                          </span>
                        </div>

                        <div className={"rounded-2xl p-4 border flex flex-col gap-1 shadow-xs " + borderLight + " " + lightBg}>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            En Çok Tespit Edilen Niyet
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-sm font-black text-slate-800 dark:text-slate-100 truncate">
                              {topRuleName}
                            </span>
                          </div>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                            <AnimatedMetricText value={topRuleHits} /> çağrıda tespit edildi
                          </span>
                        </div>

                        <div className={"rounded-2xl p-4 border flex flex-col gap-1 shadow-xs " + borderLight + " " + lightBg}>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Olumlu / Satış & Dönüşüm Niyeti
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                              <AnimatedMetricText value={positiveSalesCount} />
                            </span>
                            <span className="text-xs font-extrabold text-slate-500"><AnimatedMetricText value={`(%${positiveRate})`} /></span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">
                            Satış / sipariş / çözüm odaklı görüşmeler
                          </span>
                        </div>
                      </div>

                      {/* Interactive Keyword & Intent Filter Bar (Savable) */}
                      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <Sparkles size={16} className="text-primary" />
                            <div>
                              <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                Müşteri Niyeti & Anahtar Kelime Filtresi
                              </h4>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Satış, yardım masası veya özel anahtar kelimelerinizi aşağıdan girip kalıcı olarak kaydedebilirsiniz.
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {intentRulesSavedBadge && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800/50">
                                <Check size={12} /> Anahtar Kelimeler Kaydedildi
                              </span>
                            )}
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                              <input
                                type="checkbox"
                                checked={intentOnlyMatched}
                                onChange={(e) => setIntentOnlyMatched(e.target.checked)}
                                className="rounded border-slate-300 text-primary focus:ring-primary"
                              />
                              <span>Sadece Eşleşenleri Göster</span>
                            </label>
                            <button
                              type="button"
                              onClick={handleOpenNewIntentRuleForm}
                              title="Yeni Niyet Kuralı ve Anahtar Kelime Ekle"
                              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition cursor-pointer shadow-sm"
                            >
                              <Plus size={16} />
                            </button>
                          </div>
                        </div>

                        {/* Quick Keyword Search & Save Input Row */}
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 min-w-[240px]">
                            <Tag size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              placeholder="Transkript içinde aranacak anahtar kelimeleri virgülle girin (örn: satın almak, sipariş, fiyat, arıza, iptal)..."
                              value={intentQuickKeywords}
                              onChange={(e) => setIntentQuickKeywords(e.target.value)}
                              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-primary"
                            />
                          </div>
                          {intentQuickKeywords.trim() && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingIntentRuleId(null);
                                  setIntentRuleName(intentQuickRuleName || "Yeni Niyet Kuralı");
                                  setIntentRuleCategory(intentQuickCategory || "Satış");
                                  setIntentRuleKeywords(intentQuickKeywords);
                                  setIntentRuleScope("customer");
                                  setIntentRuleColor("emerald");
                                  setIsIntentRuleFormOpen(true);
                                }}
                                className={"inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold shadow-sm transition cursor-pointer " + bg + " " + hover}
                              >
                                <Save size={13} />
                                <span>Bu Kelimeleri Kaydet</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setIntentQuickKeywords("")}
                                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                              >
                                Temizle
                              </button>
                            </>
                          )}
                        </div>

                        {/* Inline Rule Creation / Edit Form */}
                        {isIntentRuleFormOpen && (
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-primary/40 flex flex-col gap-3 shadow-md animate-in fade-in duration-150">
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                <Sparkles size={14} className="text-primary" />
                                {editingIntentRuleId ? "Niyet Kuralını ve Anahtar Kelimeleri Düzenle" : "Yeni Niyet Kuralı ve Anahtar Kelime Kaydet"}
                              </span>
                              <button
                                type="button"
                                onClick={() => setIsIntentRuleFormOpen(false)}
                                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                              >
                                <X size={16} />
                              </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Niyet Adı</label>
                                <input
                                  type="text"
                                  placeholder="Örn: Satış Olumlu / Sipariş"
                                  value={intentRuleName}
                                  onChange={(e) => setIntentRuleName(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Kategori</label>
                                <select
                                  value={intentRuleCategory}
                                  onChange={(e) => setIntentRuleCategory(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <option value="Satış">Satış</option>
                                  <option value="Yardım Masası">Yardım Masası / Teknik Destek</option>
                                  <option value="Şikayet / İptal">Şikayet / İptal / İade</option>
                                  <option value="Fatura / Ödeme">Fatura / Ödeme</option>
                                  <option value="Bilgi Talebi">Bilgi & Randevu Talebi</option>
                                  <option value="Genel">Genel İşlemler</option>
                                </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Arama Kapsamı</label>
                                <select
                                  value={intentRuleScope}
                                  onChange={(e) => setIntentRuleScope(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <option value="customer">Müşteri İfadeleri (Öncelikli)</option>
                                  <option value="all">Tüm Görüşme Metni</option>
                                </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">Durum Rengi</label>
                                <select
                                  value={intentRuleColor}
                                  onChange={(e) => setIntentRuleColor(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <option value="emerald">Yeşil (Olumlu / Satış)</option>
                                  <option value="blue">Mavi (Bilgi / Fiyat)</option>
                                  <option value="amber">Turuncu (Yardım Masası)</option>
                                  <option value="rose">Kırmızı (İptal / Şikayet)</option>
                                  <option value="purple">Mor (Özel)</option>
                                </select>
                              </div>
                              <div className="md:col-span-4 flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase">
                                  Anahtar Kelimeler (Virgülle ayırarak yazın)
                                </label>
                                <input
                                  type="text"
                                  placeholder="Örn: satın almak, sipariş, onaylıyorum, kabul ediyorum, kredi kartı..."
                                  value={intentRuleKeywords}
                                  onChange={(e) => setIntentRuleKeywords(e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setIsIntentRuleFormOpen(false)}
                                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm shadow-rose-500/20 transition cursor-pointer"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="button"
                                disabled={intentRulesSaving}
                                onClick={handleSubmitIntentRuleForm}
                                className={"inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-white text-xs font-bold shadow-sm transition cursor-pointer " + bg + " " + hover}
                              >
                                <Save size={13} />
                                <span>{intentRulesSaving ? "Kaydediliyor..." : "Anahtar Kelimeleri Kaydet"}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Saved Intent Rule Filter Pills */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setSelectedIntentRuleIds([])}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                              selectedIntentRuleIds.length === 0
                                ? `${bg} text-white border-transparent shadow-xs`
                                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <span>Tümü</span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${selectedIntentRuleIds.length === 0 ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"}`}>
                              {totalScanned}
                            </span>
                          </button>

                          {(intentRules || []).map((rule) => {
                            const isSelected = selectedIntentRuleIds.includes(rule.id);
                            const count = ruleCountMap[rule.id] || 0;
                            return (
                              <div
                                key={rule.id}
                                className={`inline-flex items-center rounded-xl border text-xs font-bold transition ${
                                  isSelected
                                    ? `${bg} text-white border-transparent shadow-xs`
                                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedIntentRuleIds((prev) =>
                                      prev.includes(rule.id) ? prev.filter((id) => id !== rule.id) : [...prev, rule.id]
                                    );
                                  }}
                                  className="px-3 py-1.5 flex items-center gap-1.5 cursor-pointer"
                                  title={`Anahtar Kelimeler: ${(rule.keywords || []).join(", ")}`}
                                >
                                  <span>{rule.name}</span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                                      isSelected
                                        ? "bg-white/20 text-white"
                                        : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                    }`}
                                  >
                                    {count}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditIntentRuleForm(rule);
                                  }}
                                  title="Anahtar Kelimeleri Düzenle"
                                  className={`p-1.5 border-l cursor-pointer transition ${
                                    isSelected
                                      ? "border-white/20 text-white/80 hover:text-white"
                                      : "border-slate-200 dark:border-slate-700 text-slate-400 hover:text-primary"
                                  }`}
                                >
                                  <Edit2 size={11} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteIntentRuleTarget(rule);
                                  }}
                                  title="Niyet Kuralını Sil"
                                  className={`p-1.5 pr-2 cursor-pointer transition ${
                                    isSelected
                                      ? "text-white/80 hover:text-white"
                                      : "text-slate-400 hover:text-rose-500"
                                  }`}
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Intent Analysis Table */}
                      <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <table className="w-full text-left border-collapse min-w-[950px]">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                              {visibleColumns.startTime && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Tarih / Saat
                                </th>
                              )}
                              {visibleColumns.caller && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Numara
                                </th>
                              )}
                              {visibleColumns.conversant && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Görüşen Kişi
                                </th>
                              )}
                              {visibleColumns.intentBadge && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Tespit Edilen Niyet
                                </th>
                              )}
                              {visibleColumns.category && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Kategori
                                </th>
                              )}
                              {visibleColumns.matchedKeywords && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Eşleşen Anahtar Kelimeler
                                </th>
                              )}
                              {visibleColumns.evidence && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Müşteri İfadesi (Kanıt Cümlesi)
                                </th>
                              )}
                              {visibleColumns.durationTalk && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Görüşme Süresi
                                </th>
                              )}
                              {visibleColumns.detail && (
                                <th className="p-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">
                                  Transkript
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {intentLoading ? (
                              <tr>
                                <td colSpan="9" className="p-10 text-center text-xs font-semibold text-slate-400 animate-pulse">
                                  Çağrı transkriptleri ve müşteri niyet eşleşmeleri analiz ediliyor...
                                </td>
                              </tr>
                            ) : displayedRows.length === 0 ? (
                              <tr>
                                <td colSpan="9" className="p-10 text-center text-xs font-semibold text-slate-400">
                                  Seçilen kriterlere ve anahtar kelimelere uygun çağrı kaydı bulunamadı.
                                </td>
                              </tr>
                            ) : (
                              paginateRows(displayedRows).paged.map(({ call, evalRes }) => {
                                const durations = getCallDurations(call);
                                const conversant = getConversant(call);
                                const hasMatch = evalRes.matchedRules.length > 0;

                                return (
                                  <tr
                                    key={call.id}
                                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition duration-150"
                                  >
                                    {visibleColumns.startTime && (
                                      <td className="p-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                        {formatDate(call.start_time)}
                                      </td>
                                    )}
                                    {visibleColumns.caller && (
                                      <td className="p-3.5 text-xs font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                        <div className="flex items-center gap-1.5">
                                          <Phone size={12} className="text-slate-400 shrink-0" />
                                          <span>{getCustomerNumber(call)}</span>
                                        </div>
                                      </td>
                                    )}
                                    {visibleColumns.conversant && (
                                      <td className="p-3.5 text-xs whitespace-nowrap">
                                        <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                          {conversant || "Temsilci"}
                                        </span>
                                      </td>
                                    )}
                                    {visibleColumns.intentBadge && (
                                      <td className="p-3.5 text-xs">
                                        {hasMatch ? (
                                          <div className="flex flex-wrap gap-1.5">
                                            {evalRes.matchedRules.map(({ rule }, rIdx) => (
                                              <span
                                                key={rIdx}
                                                className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold border shadow-2xs ${getRuleBadgeStyle(rule.color)}`}
                                              >
                                                {rule.name}
                                              </span>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border border-slate-200/60 dark:border-slate-800">
                                            Eşleşme Yok
                                          </span>
                                        )}
                                      </td>
                                    )}
                                    {visibleColumns.category && (
                                      <td className="p-3.5 text-xs whitespace-nowrap">
                                        {hasMatch ? (
                                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {Array.from(new Set(evalRes.matchedRules.map((m) => m.rule.category))).join(" / ")}
                                          </span>
                                        ) : (
                                          <span className="text-xs text-slate-400">-</span>
                                        )}
                                      </td>
                                    )}
                                    {visibleColumns.matchedKeywords && (
                                      <td className="p-3.5 text-xs">
                                        {evalRes.allMatchedKeywords.length > 0 ? (
                                          <div className="flex flex-wrap gap-1 max-w-xs">
                                            {evalRes.allMatchedKeywords.map((kw, kIdx) => (
                                              <span
                                                key={kIdx}
                                                className={"px-2 py-0.5 rounded-md text-[10px] font-extrabold border " + lightBg + " " + text + " " + borderLight}
                                              >
                                                #{kw}
                                              </span>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="text-[11px] text-slate-400 italic">Anahtar kelime geçmedi</span>
                                        )}
                                      </td>
                                    )}
                                    {visibleColumns.evidence && (
                                      <td className="p-3.5 text-xs max-w-md">
                                        {evalRes.primaryEvidence ? (
                                          <p className="text-xs text-slate-600 dark:text-slate-300 font-medium line-clamp-2 italic">
                                            "{evalRes.primaryEvidence}"
                                          </p>
                                        ) : (
                                          <span className="text-[11px] text-slate-400 italic">
                                            Transkript kaydı bulunamadı
                                          </span>
                                        )}
                                      </td>
                                    )}
                                    {visibleColumns.durationTalk && (
                                      <td className="p-3.5 text-xs font-bold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                        {durations.talk}
                                      </td>
                                    )}
                                    {visibleColumns.detail && (
                                      <td className="p-3.5 text-xs text-center">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedTranscriptCall(call);
                                            setIsTranscriptPopupOpen(true);
                                          }}
                                          className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-primary border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 inline-flex items-center justify-center shadow-2xs"
                                          title="Çağrı Transkriptini Görüntüle"
                                        >
                                          <MessageSquare size={13} />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                        {renderPaginationBar(displayedRows.length, "çağrı")}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : isDidMode ? (
              <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6 scrollbar-thin bg-slate-50/30 dark:bg-slate-900/10 animate-in fade-in duration-200">
                {/* KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div
                    onClick={() => setFilterDidTrafficStatus("all")}
                    className={`bg-white dark:bg-slate-900 p-4 rounded-3xl border shadow-sm flex flex-col gap-1.5 cursor-pointer transition hover:scale-[1.01] ${
                      filterDidTrafficStatus === "all"
                        ? `${border} ring-1 ${ring}`
                        : "border-slate-200/70 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Tanımlı DID Sayısı
                      </span>
                      <span className={`p-1.5 rounded-xl ${lightBg} ${text}`}>
                        <Hash size={14} />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl font-black text-slate-900 dark:text-slate-100">
                        <AnimatedMetricText value={didReportData.kpis.totalDefined} />
                      </span>
                      <span className="text-[11px] text-slate-400 font-bold">Numara</span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Sistemde kayıtlı tüm dış hat numaraları
                    </span>
                  </div>

                  <div
                    onClick={() =>
                      setFilterDidTrafficStatus((prev) => (prev === "active" ? "all" : "active"))
                    }
                    className={`bg-white dark:bg-slate-900 p-4 rounded-3xl border shadow-sm flex flex-col gap-1.5 cursor-pointer transition hover:scale-[1.01] ${
                      filterDidTrafficStatus === "active"
                        ? `${border} ring-1 ${ring}`
                        : "border-slate-200/70 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Çağrı Alan (Aktif) DID
                      </span>
                      <span className={`p-1.5 rounded-xl ${lightBg} ${text}`}>
                        <CheckCircle size={14} />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl font-black text-slate-900 dark:text-slate-100">
                        <AnimatedMetricText value={didReportData.kpis.activeCount} />
                      </span>
                      <span className="text-[11px] text-slate-400 font-bold">
                        / <AnimatedMetricText value={didReportData.kpis.totalDefined} />
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Toplam {didReportData.kpis.totalInboundCalls} gelen • {didReportData.kpis.totalOutboundCalls} giden çağrı
                    </span>
                  </div>

                  <div
                    onClick={() =>
                      setFilterDidTrafficStatus((prev) => (prev === "no_inbound" ? "all" : "no_inbound"))
                    }
                    className={`bg-white dark:bg-slate-900 p-4 rounded-3xl border shadow-sm flex flex-col gap-1.5 cursor-pointer transition hover:scale-[1.01] ${
                      filterDidTrafficStatus === "no_inbound"
                        ? `${border} ring-1 ${ring}`
                        : "border-slate-200/70 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Çağrı Almayan (0 Gelen) DID
                      </span>
                      <span className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400">
                        <AlertTriangle size={14} />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
                        <AnimatedMetricText value={didReportData.kpis.zeroInboundCount} />
                      </span>
                      <span className="text-[11px] text-slate-400 font-bold">Numara</span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      {didReportData.kpis.zeroTrafficCount} numarada hiç trafik (0 gelen / 0 giden) yok
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/70 dark:border-slate-800 shadow-sm flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Toplam Görüşme Süresi
                      </span>
                      <span className={`p-1.5 rounded-xl ${lightBg} ${text}`}>
                        <Clock size={14} />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-xl font-black text-slate-900 dark:text-slate-100">
                        <AnimatedMetricText value={formatMinutesVerbose(didReportData.kpis.totalInboundSec + didReportData.kpis.totalOutboundSec)} />
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Gelen: {formatMinutesVerbose(didReportData.kpis.totalInboundSec)} • Giden: {formatMinutesVerbose(didReportData.kpis.totalOutboundSec)}
                    </span>
                  </div>
                </div>

                {/* Quick Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: "all", label: `Tüm Numaralar (${didReportData.kpis.totalDefined})` },
                      { id: "active", label: `Çağrı Alanlar (${didReportData.kpis.activeCount})` },
                      { id: "no_inbound", label: `Çağrı Almayanlar - 0 Gelen (${didReportData.kpis.zeroInboundCount})` },
                      { id: "idle", label: `Sıfır Trafik (${didReportData.kpis.zeroTrafficCount})` },
                    ].map((chip) => {
                      const active = filterDidTrafficStatus === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setFilterDidTrafficStatus(chip.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            active
                              ? `${bg} text-white ${border} shadow-sm`
                              : "bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Tarih:{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {filterStartDate ? `${filterStartDate} ${filterStartTime}` : "-"}
                    </span>{" "}
                    —{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {filterEndDate ? `${filterEndDate} ${filterEndTime}` : "-"}
                    </span>
                  </div>
                </div>

                {/* DID Table */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[860px]">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30">
                        {[
                          { key: "didNumber", label: "DID Numarası" },
                          { key: "trafficStatus", label: "Trafik Durumu" },
                          { key: "inboundCount", label: "Gelen Çağrı Adedi" },
                          { key: "outboundCount", label: "Giden Çağrı Adedi" },
                          { key: "inboundDuration", label: "Gelen Çağrı Süresi" },
                          { key: "outboundDuration", label: "Giden Çağrı Süresi" },
                          { key: "lastCallAt", label: "Son Çağrı Zamanı" },
                        ]
                          .filter((col) => visibleColumns[col.key])
                          .map((col) => {
                            const isSorted = didSortConfig.key === col.key;
                            return (
                              <th
                                key={col.key}
                                onClick={() =>
                                  setDidSortConfig((prev) => ({
                                    key: col.key,
                                    dir: prev.key === col.key && prev.dir === "desc" ? "asc" : "desc",
                                  }))
                                }
                                className="p-3.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 cursor-pointer select-none hover:text-primary transition"
                              >
                                <div className="inline-flex items-center gap-1">
                                  <span>{col.label}</span>
                                  {isSorted &&
                                    (didSortConfig.dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                                </div>
                              </th>
                            );
                          })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {didReportData.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={Math.max(1, Object.values(visibleColumns).filter(Boolean).length)}
                            className="p-10 text-center text-xs font-semibold text-slate-400 dark:text-slate-500"
                          >
                            {definedDidInventory.length === 0
                              ? "Sistemde henüz tanımlı bir DID numarası (SIP Trunk, Gelen Arama Kuralı veya Akış DID bloğu) bulunamadı."
                              : "Seçilen filtre kriterlerine uygun DID kaydı bulunamadı."}
                          </td>
                        </tr>
                      ) : (
                        paginateRows(didReportData.rows).paged.map((row) => (
                          <tr
                            key={row.key}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            {visibleColumns.didNumber && (
                              <td className="p-3.5">
                                <div className="flex flex-col gap-0.5">
                                  <span className="font-mono text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                    {row.displayNumber}
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                    {row.sourceLabel}
                                  </span>
                                </div>
                              </td>
                            )}
                            {visibleColumns.trafficStatus && (
                              <td className="p-3.5">
                                {row.trafficStatus === "active" ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/50">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    {row.trafficStatusLabel}
                                  </span>
                                ) : row.trafficStatus === "no_inbound" ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-800/50">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    {row.trafficStatusLabel}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/50">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    {row.trafficStatusLabel}
                                  </span>
                                )}
                              </td>
                            )}
                            {visibleColumns.inboundCount && (
                              <td className="p-3.5 text-xs">
                                <div className="flex items-baseline gap-1.5">
                                  <span
                                    className={`text-sm font-black ${
                                      row.inboundCount === 0
                                        ? "text-rose-500 dark:text-rose-400"
                                        : "text-slate-800 dark:text-slate-100"
                                    }`}
                                  >
                                    {row.inboundCount}
                                  </span>
                                  {row.inboundCount > 0 && (
                                    <span className="text-[10px] font-semibold text-slate-400">
                                      ({row.inboundAnsweredCount} yanıtlı)
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}
                            {visibleColumns.outboundCount && (
                              <td className="p-3.5 text-xs">
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-sm font-black text-slate-800 dark:text-slate-100">
                                    {row.outboundCount}
                                  </span>
                                  {row.outboundCount > 0 && (
                                    <span className="text-[10px] font-semibold text-slate-400">
                                      ({row.outboundAnsweredCount} yanıtlı)
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}
                            {visibleColumns.inboundDuration && (
                              <td className="p-3.5 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                {row.inboundDurationText}
                                {row.inboundSeconds > 0 && (
                                  <span className="block text-[10px] font-normal text-slate-400">
                                    ({(row.inboundSeconds / 60).toFixed(1)} dk)
                                  </span>
                                )}
                              </td>
                            )}
                            {visibleColumns.outboundDuration && (
                              <td className="p-3.5 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                {row.outboundDurationText}
                                {row.outboundSeconds > 0 && (
                                  <span className="block text-[10px] font-normal text-slate-400">
                                    ({(row.outboundSeconds / 60).toFixed(1)} dk)
                                  </span>
                                )}
                              </td>
                            )}
                            {visibleColumns.lastCallAt && (
                              <td className="p-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {row.lastCallFormatted}
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  {renderPaginationBar(didReportData.rows.length, "DID numarası")}
                </div>
              </div>
            ) : isTrunkMinutesMode ? (
              <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6 scrollbar-thin bg-slate-50/30 dark:bg-slate-900/10 animate-in fade-in duration-200">
                {/* KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Card 1: Seçili Tarih Giden Arama Dakikası */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/70 dark:border-slate-800 shadow-sm flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Seçili Aralık Dış Arama (Giden)
                      </span>
                      <span className={`p-1.5 rounded-xl ${lightBg} ${text}`}>
                        <PhoneForwarded size={14} />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl font-black text-slate-900 dark:text-slate-100">
                        <AnimatedMetricText value={trunkMinutesReportData.kpis.periodOutboundBilledMin.toFixed(1)} />
                      </span>
                      <span className="text-xs font-extrabold text-slate-500">dk</span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Net: {trunkMinutesReportData.kpis.periodOutboundNetText} • {trunkMinutesReportData.kpis.periodOutboundCalls} giden çağrı
                    </span>
                  </div>

                  {/* Card 2: Seçili Tarih Gelen Çağrı Dakikası */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/70 dark:border-slate-800 shadow-sm flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Seçili Aralık Gelen Çağrı Süresi
                      </span>
                      <span className={`p-1.5 rounded-xl ${lightBg} ${text}`}>
                        <Phone size={14} />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl font-black text-slate-900 dark:text-slate-100">
                        <AnimatedMetricText value={trunkMinutesReportData.kpis.periodInboundNetMin.toFixed(1)} />
                      </span>
                      <span className="text-xs font-extrabold text-slate-500">dk</span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Toplam: {trunkMinutesReportData.kpis.periodInboundText} • {trunkMinutesReportData.kpis.periodInboundCalls} gelen çağrı
                    </span>
                  </div>

                  {/* Card 3: Bu Dönem Paket Kullanımı */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/70 dark:border-slate-800 shadow-sm flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Aylık Paket Harcanan / Toplam
                      </span>
                      <span className={`p-1.5 rounded-xl ${lightBg} ${text}`}>
                        <Clock size={14} />
                      </span>
                    </div>
                    {trunkMinutesReportData.kpis.totalMonthlyPackageMin > 0 ? (
                      <>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                          <span className="text-2xl font-black text-slate-900 dark:text-slate-100">
                            <AnimatedMetricText value={Math.round(trunkMinutesReportData.kpis.totalCycleUsedMin).toLocaleString("tr-TR")} />
                          </span>
                          <span className="text-xs font-bold text-slate-400">
                            / {trunkMinutesReportData.kpis.totalMonthlyPackageMin.toLocaleString("tr-TR")} dk
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          {trunkMinutesReportData.kpis.definedPackageTrunkCount} hatta aylık paket tanımlı (%{trunkMinutesReportData.kpis.overallPackagePct.toFixed(1)} doluluk)
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-lg font-black text-slate-600 dark:text-slate-300">
                            Paket Tanımsız
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          SIP Trunk ayarlarından hatlara aylık dakika paketi tanımlayabilirsiniz
                        </span>
                      </>
                    )}
                  </div>

                  {/* Card 4: Kalan Paket Dakikası / Aşım */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200/70 dark:border-slate-800 shadow-sm flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Kalan Paket Dakikası
                      </span>
                      <span
                        className={`p-1.5 rounded-xl ${
                          trunkMinutesReportData.kpis.totalCycleOverageMin > 0
                            ? "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400"
                            : `${lightBg} ${text}`
                        }`}
                      >
                        <Activity size={14} />
                      </span>
                    </div>
                    {trunkMinutesReportData.kpis.totalMonthlyPackageMin > 0 ? (
                      <>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                          <span
                            className={`text-2xl font-black ${
                              trunkMinutesReportData.kpis.totalCycleOverageMin > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-900 dark:text-slate-100"
                            }`}
                          >
                            <AnimatedMetricText value={Math.round(trunkMinutesReportData.kpis.totalCycleRemainingMin).toLocaleString("tr-TR")} />
                          </span>
                          <span className="text-xs font-extrabold text-slate-500">dk kaldı</span>
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          {trunkMinutesReportData.kpis.totalCycleOverageMin > 0
                            ? `Dikkat: +${trunkMinutesReportData.kpis.totalCycleOverageMin.toFixed(1)} dk paket aşımı var!`
                            : "Yenilenme gününde saat 00:00'da otomatik sıfırlanır"}
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-black text-slate-400">—</span>
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          Sınırsız / kotasız süre izleme modu
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Quick Filter & Info Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: "all", label: "Tüm Dış Hatlar" },
                      { id: "defined", label: "Paket Tanımlı Hatlar" },
                      { id: "warning", label: "Kritik Doluluk (%80+)" },
                      { id: "exceeded", label: "Paketi Aşanlar (%100+)" },
                    ].map((chip) => {
                      const active = filterTrunkPackageStatus === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setFilterTrunkPackageStatus(chip.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            active
                              ? `${bg} text-white ${border} shadow-sm`
                              : "bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Seçili Aralık:{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {filterStartDate ? `${filterStartDate} ${filterStartTime}` : "-"}
                    </span>{" "}
                    —{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {filterEndDate ? `${filterEndDate} ${filterEndTime}` : "-"}
                    </span>
                  </div>
                </div>

                {/* Trunk Package Usage Table */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[960px]">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30">
                        {[
                          { colKey: "trunkName", sortKey: "trunkName", label: "Dış Hat (SIP Trunk)" },
                          { colKey: "periodOutboundMin", sortKey: "periodOutboundBilledSec", label: "Seçili Aralık Giden Süre" },
                          { colKey: "periodInboundMin", sortKey: "periodInboundNetSec", label: "Seçili Aralık Gelen Süre" },
                          { colKey: "monthlyPackage", sortKey: "monthlyPackageMinutes", label: "Tanımlı Aylık Paket" },
                          { colKey: "cycleUsedMin", sortKey: "cycleUsedMinutes", label: "Bu Dönem Harcanan" },
                          { colKey: "cycleRemainingMin", sortKey: "cycleRemainingMinutes", label: "Kalan / Aşım Dakikası" },
                          { colKey: "packageProgress", sortKey: "cycleUsagePct", label: "Paket Doluluk Oranı" },
                          { colKey: "resetInfo", sortKey: "daysUntilReset", label: "Yenilenme Günü" },
                        ]
                          .filter((c) => visibleColumns[c.colKey])
                          .map((c) => {
                            const isSorted = trunkMinutesSortConfig.key === c.sortKey;
                            return (
                              <th
                                key={c.colKey}
                                onClick={() =>
                                  setTrunkMinutesSortConfig((prev) => ({
                                    key: c.sortKey,
                                    dir: prev.key === c.sortKey && prev.dir === "desc" ? "asc" : "desc",
                                  }))
                                }
                                className="p-3.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 cursor-pointer select-none hover:text-primary transition"
                              >
                                <div className="inline-flex items-center gap-1">
                                  <span>{c.label}</span>
                                  {isSorted &&
                                    (trunkMinutesSortConfig.dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                                </div>
                              </th>
                            );
                          })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {trunkMinutesReportData.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={Math.max(1, Object.values(visibleColumns).filter(Boolean).length)}
                            className="p-10 text-center text-xs font-semibold text-slate-400 dark:text-slate-500"
                          >
                            {trunks.length === 0
                              ? "Sistemde henüz tanımlı bir Dış Hat (SIP Trunk) bulunamadı."
                              : "Seçilen filtre kriterlerine uygun dış hat kaydı bulunamadı."}
                          </td>
                        </tr>
                      ) : (
                        paginateRows(trunkMinutesReportData.rows).paged.map((row) => {
                          const hasPkg = row.monthlyPackageMinutes > 0;
                          const isExceeded = hasPkg && row.cycleUsagePct >= 100;
                          const isWarning = hasPkg && !isExceeded && row.cycleUsagePct >= 80;
                          const barWidth = hasPkg ? Math.min(100, Math.max(0, row.cycleUsagePct)) : 0;

                          return (
                            <tr
                              key={row.trunkKey}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              {visibleColumns.trunkName && (
                                <td className="p-3.5">
                                  <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                        {row.trunkName}
                                      </span>
                                      {!row.isActive && (
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400">
                                          Pasif
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-mono text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                      {row.didNumber ? `DID: ${row.didNumber}` : "DID belirtilmedi"} • Periyot: {row.billingPeriodSeconds} sn
                                    </span>
                                  </div>
                                </td>
                              )}

                              {visibleColumns.periodOutboundMin && (
                                <td className="p-3.5 text-xs">
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-black text-slate-800 dark:text-slate-100">
                                      {row.periodOutboundBilledMin.toFixed(1)} dk
                                    </span>
                                    <span className="text-[10px] font-medium text-slate-400">
                                      Net: {row.periodOutboundNetText} ({row.periodOutboundCalls} çağrı)
                                    </span>
                                  </div>
                                </td>
                              )}

                              {visibleColumns.periodInboundMin && (
                                <td className="p-3.5 text-xs">
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-black text-slate-800 dark:text-slate-100">
                                      {row.periodInboundNetMin.toFixed(1)} dk
                                    </span>
                                    <span className="text-[10px] font-medium text-slate-400">
                                      {row.periodInboundNetText} ({row.periodInboundCalls} çağrı)
                                    </span>
                                  </div>
                                </td>
                              )}

                              {visibleColumns.monthlyPackage && (
                                <td className="p-3.5 text-xs">
                                  {hasPkg ? (
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight}`}>
                                      {row.monthlyPackageMinutes.toLocaleString("tr-TR")} dk / Ay
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-slate-400 italic">
                                      Tanımsız / Sınırsız
                                    </span>
                                  )}
                                </td>
                              )}

                              {visibleColumns.cycleUsedMin && (
                                <td className="p-3.5 text-xs">
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-black text-slate-800 dark:text-slate-100">
                                      {row.cycleUsedMinutes.toFixed(1)} dk
                                    </span>
                                    <span className="text-[10px] font-medium text-slate-400">
                                      Dönem başı: {row.cycleStartDate}
                                    </span>
                                  </div>
                                </td>
                              )}

                              {visibleColumns.cycleRemainingMin && (
                                <td className="p-3.5 text-xs">
                                  {hasPkg ? (
                                    row.cycleOverageMinutes > 0 ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50">
                                        +{row.cycleOverageMinutes.toFixed(1)} dk Paket Aşımı
                                      </span>
                                    ) : (
                                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                                        {row.cycleRemainingMinutes.toFixed(1)} dk Kalan
                                      </span>
                                    )
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              )}

                              {visibleColumns.packageProgress && (
                                <td className="p-3.5 min-w-[180px]">
                                  {hasPkg ? (
                                    <div className="flex flex-col gap-1.5">
                                      <div className="flex items-center justify-between text-[10px] font-extrabold">
                                        <span
                                          className={
                                            isExceeded
                                              ? "text-rose-600 dark:text-rose-400"
                                              : isWarning
                                              ? "text-amber-600 dark:text-amber-400"
                                              : "text-slate-700 dark:text-slate-200"
                                          }
                                        >
                                          %{row.cycleUsagePct.toFixed(1)}
                                        </span>
                                        <span className="text-slate-400">
                                          {isExceeded ? "Aşım!" : isWarning ? "Kritik Seviye" : "Normal"}
                                        </span>
                                      </div>
                                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all duration-300 ${
                                            isExceeded
                                              ? "bg-rose-500"
                                              : isWarning
                                              ? "bg-amber-500"
                                              : bg
                                          }`}
                                          style={{ width: `${barWidth}%` }}
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">Kota yok</span>
                                  )}
                                </td>
                              )}

                              {visibleColumns.resetInfo && (
                                <td className="p-3.5 text-xs whitespace-nowrap">
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-bold text-slate-700 dark:text-slate-200">
                                      Her Ayın {row.packageResetDay}. Günü
                                    </span>
                                    <span className="text-[10px] font-semibold text-slate-400">
                                      Sıfırlamaya {row.daysUntilReset} gün ({row.nextResetDate})
                                    </span>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  {renderPaginationBar(trunkMinutesReportData.rows.length, "dış hat")}
                </div>
              </div>
            ) : isInvalidCallsMode ? (
              /* Hatalı & Eşleşmeyen Çağrı Raporu */
              <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6 scrollbar-thin bg-slate-50/30 dark:bg-slate-900/10 animate-in fade-in duration-200">
                {/* 5 KPI Summary Cards (Clickable Quick Category Filter) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {[
                    {
                      id: "all",
                      title: "Toplam Hatalı Çağrı",
                      count: invalidCallsReportData.kpis.total,
                      subtitle: "Seçili aralıktaki tüm kayıtlar",
                      Icon: AlertTriangle,
                      iconTone: `${lightBg} ${text}`,
                    },
                    {
                      id: "invalid_extension",
                      title: "Tanımsız Dahili",
                      count: invalidCallsReportData.kpis.invalid_extension,
                      subtitle: "Olmayan iç hat numarası",
                      Icon: Hash,
                      iconTone: "bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400",
                    },
                    {
                      id: "invalid_dialplan",
                      title: "Tuşlama / Plan Hatası",
                      count: invalidCallsReportData.kpis.invalid_dialplan,
                      subtitle: "Arama planına uymayan numara",
                      Icon: PhoneOff,
                      iconTone: "bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400",
                    },
                    {
                      id: "unmapped_did",
                      title: "Tanımsız Gelen DID",
                      count: invalidCallsReportData.kpis.unmapped_did,
                      subtitle: "Eşleşmeyen DID (Anında Hangup)",
                      Icon: Server,
                      iconTone: "bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400",
                    },
                    {
                      id: "unauthorized",
                      title: "Yetkisiz Arama",
                      count: invalidCallsReportData.kpis.unauthorized,
                      subtitle: "ACL / Kara liste / Güvenlik engeli",
                      Icon: ShieldAlert,
                      iconTone: "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400",
                    },
                  ].map((card) => {
                    const isActiveCard = filterInvalidCategory === card.id;
                    const CardIcon = card.Icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() =>
                          setFilterInvalidCategory((prev) =>
                            prev === card.id && card.id !== "all" ? "all" : card.id
                          )
                        }
                        className={`text-left p-4 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col gap-2 ${
                          isActiveCard
                            ? `bg-white dark:bg-slate-900 ${border} ring-2 ${ring} shadow-md`
                            : "bg-white dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 hover:border-primary/50 shadow-sm"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {card.title}
                          </span>
                          <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${card.iconTone}`}>
                            <CardIcon size={14} />
                          </div>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
                            <AnimatedMetricText value={card.count} />
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">çağrı</span>
                        </div>
                        <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 truncate">
                          {card.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Filter & Search Toolbar */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: "all", label: "Tüm Yönler" },
                      { id: "internal", label: "Dahili" },
                      { id: "outbound", label: "Giden" },
                      { id: "inbound", label: "Gelen (DID)" },
                    ].map((dirOpt) => {
                      const active = filterInvalidDirection === dirOpt.id;
                      return (
                        <button
                          key={dirOpt.id}
                          type="button"
                          onClick={() => setFilterInvalidDirection(dirOpt.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            active
                              ? `${bg} ${hover} text-white ${border} shadow-sm`
                              : "bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary"
                          }`}
                        >
                          {dirOpt.label}
                        </button>
                      );
                    })}

                    {filterInvalidUsersSelected.length > 0 && (
                      <span
                        title={filterInvalidUsersSelected
                          .map((id) => {
                            const m = invalidUserFilterItems.find((u) => u.id === id);
                            return m ? `${m.extension} - ${m.name}` : id;
                          })
                          .join(", ")}
                        className={`ml-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${lightBg} ${text} ${borderLight}`}
                      >
                        {filterInvalidUsersSelected.length === 1
                          ? `Kullanıcı: ${invalidUserFilterItems.find((u) => u.id === filterInvalidUsersSelected[0])?.name || filterInvalidUsersSelected[0]}`
                          : `Kullanıcılar: ${filterInvalidUsersSelected.length} seçili`}
                      </span>
                    )}

                    {(filterInvalidUsersSelected.length > 0 ||
                      filterInvalidCategory !== "all" ||
                      filterInvalidDirection !== "all" ||
                      filterInvalidSearch.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterInvalidUsersSelected([]);
                          setFilterInvalidCategory("all");
                          setFilterInvalidDirection("all");
                          setFilterInvalidSearch("");
                        }}
                        className={`ml-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${lightBg} ${text} ${borderLight}`}
                      >
                        Alt Filtreleri Sıfırla
                      </button>
                    )}
                  </div>
                </div>

                {/* Sortable Invalid & Unmatched Calls Table */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-x-auto shadow-sm">
                  <table className="w-full text-left border-collapse min-w-[960px]">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                        {[
                          { key: "startTime", label: "Tarih / Saat", show: visibleColumns.startTime },
                          { key: "direction", label: "Çağrı Yönü", show: visibleColumns.direction },
                          { key: "caller", label: "Arayan (Dahili / Numara)", show: visibleColumns.caller },
                          { key: "callee", label: "Aranan Numara / DID", show: visibleColumns.callee },
                          { key: "errorCategory", label: "Hata Kategorisi", show: visibleColumns.errorCategory },
                          { key: "errorReason", label: "Hata Detayı / Sebep", show: visibleColumns.errorReason },
                          { key: "trunkName", label: "İlgili Hat (Trunk)", show: visibleColumns.trunkName },
                          { key: "actionStatus", label: "Sistem Aksiyonu", show: visibleColumns.actionStatus, sortable: false },
                        ]
                          .filter((col) => col.show)
                          .map((col) => {
                            const isSorted = invalidCallsSortConfig.key === col.key;
                            const isSortable = col.sortable !== false;
                            return (
                              <th
                                key={col.key}
                                onClick={() => {
                                  if (!isSortable) return;
                                  setInvalidCallsSortConfig((prev) => ({
                                    key: col.key,
                                    dir: prev.key === col.key && prev.dir === "desc" ? "asc" : "desc",
                                  }));
                                }}
                                className={`p-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none ${
                                  isSortable ? "cursor-pointer hover:text-slate-800 dark:hover:text-slate-200" : ""
                                }`}
                              >
                                <div className="inline-flex items-center gap-1">
                                  <span>{col.label}</span>
                                  {isSortable && isSorted && (
                                    invalidCallsSortConfig.dir === "asc" ? (
                                      <ArrowUp size={11} className={text} />
                                    ) : (
                                      <ArrowDown size={11} className={text} />
                                    )
                                  )}
                                </div>
                              </th>
                            );
                          })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {invalidCallsReportData.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={Math.max(1, Object.values(visibleColumns).filter(Boolean).length)}
                            className="py-14 px-6 text-center"
                          >
                            <div className="flex flex-col items-center gap-2">
                              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${lightBg} ${text}`}>
                                <CheckCircle size={20} />
                              </div>
                              <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                                Seçili tarih ve filtre aralığında hatalı veya eşleşmeyen çağrı bulunamadı
                              </p>
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-md">
                                Tanımsız dahili aramaları, arama planına uymayan tuşlamalar, tanımsız gelen DID çağrıları ve yetkisiz arama denemeleri gerçekleştiğinde anlık olarak bu tabloda listelenir.
                              </p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        paginateRows(invalidCallsReportData.rows).paged.map((row) => {
                          const catBadgeStyle =
                            row.errorCategory === "unauthorized"
                              ? "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/50"
                              : row.errorCategory === "unmapped_did"
                              ? "bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800/50"
                              : row.errorCategory === "invalid_extension"
                              ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50"
                              : "bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800/50";

                          const dirBadgeStyle =
                            row.directionKey === "inbound"
                              ? `${lightBg} ${text} ${borderLight}`
                              : row.directionKey === "internal"
                              ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              : "bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800/50";

                          return (
                            <tr
                              key={row.id}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              {visibleColumns.startTime && (
                                <td className="p-3.5 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                  {row.startTimeFormatted}
                                </td>
                              )}

                              {visibleColumns.direction && (
                                <td className="p-3.5 text-xs whitespace-nowrap">
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border ${dirBadgeStyle}`}>
                                    {row.directionLabel}
                                  </span>
                                </td>
                              )}

                              {visibleColumns.caller && (
                                <td className="p-3.5 text-xs">
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-mono font-extrabold text-slate-800 dark:text-slate-100">
                                      {row.rawCaller}
                                    </span>
                                    {row.callerUserName && (
                                      <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                        {row.callerUserName}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              )}

                              {visibleColumns.callee && (
                                <td className="p-3.5 text-xs whitespace-nowrap">
                                  <span className="font-mono font-black text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/20 px-2 py-0.5 rounded-lg border border-rose-100 dark:border-rose-900/40">
                                    {row.calleeDisplay}
                                  </span>
                                </td>
                              )}

                              {visibleColumns.errorCategory && (
                                <td className="p-3.5 text-xs whitespace-nowrap">
                                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-extrabold border ${catBadgeStyle}`}>
                                    {row.categoryLabel}
                                  </span>
                                </td>
                              )}

                              {visibleColumns.errorReason && (
                                <td className="p-3.5 text-xs max-w-[340px]">
                                  <span className="font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                                    {row.errorReason}
                                  </span>
                                </td>
                              )}

                              {visibleColumns.trunkName && (
                                <td className="p-3.5 text-xs whitespace-nowrap">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                                    {row.trunkName}
                                  </span>
                                </td>
                              )}

                              {visibleColumns.actionStatus && (
                                <td className="p-3.5 text-xs whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                    <PhoneOff size={11} className="text-rose-500 shrink-0" />
                                    {row.actionLabel}
                                  </span>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  {renderPaginationBar(invalidCallsReportData.rows.length, "hatalı çağrı")}
                </div>
              </div>
            ) : (isCdrMode || isAudioMode || isTranscriptsMode || isSentimentMode || isQAMode || isNotesMode) ? (
              /* CDR, Audio, Transcripts, Sentiment, QA & Notes Table Mode */
              <div className="flex flex-col flex-1 min-h-0">
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse min-w-[900px]">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-955/20 sticky top-0 backdrop-blur-sm z-10">
                        {visibleColumns.startTime && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Tarih / Saat</th>}
                        {visibleColumns.callId && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Çağrı ID</th>}
                        {visibleColumns.callerNumber && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Numara</th>}
                        {visibleColumns.direction && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Yön</th>}
                        {visibleColumns.status && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Çağrı Durumu</th>}
                        {visibleColumns.conversant && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Görüşen Kişi</th>}
                        {visibleColumns.durationTalk && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Görüşme Süresi</th>}
                        {visibleColumns.durationQueue && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Kuyruk Bekleme</th>}
                        {visibleColumns.durationIvr && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">IVR Süresi</th>}
                        {visibleColumns.durationTotal && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Toplam Süre</th>}
                        {isAudioMode && visibleColumns.audioRecord && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">Ses Kaydı</th>}
                        {isTranscriptsMode && visibleColumns.transcriptContent && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 text-center">İçerik</th>}
                        {isSentimentMode && visibleColumns.sentimentBadge && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 text-center">Duygu Durumu</th>}
                        {isQAMode && visibleColumns.qaScore && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 text-center">Kalite Puanı</th>}
                        {isNotesMode && visibleColumns.agentNote && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 text-center">Temsilci Notu</th>}
                        {!isTranscriptsMode && !isSentimentMode && !isQAMode && !isNotesMode && visibleColumns.detail && <th className="p-4 text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400 text-center">Detay</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paginateRows(filteredCalls).paged.map((call) => {
                      const durations = getCallDurations(call);
                      const conversant = getConversant(call);
                      const direction = getCallDirection(call);
                      const statusLabel = getCallStatus(call);
                      const pickupMeta = getPickupMetadata(call);

                      return (
                        <tr key={call.id} className="hover:bg-slate-50/30 dark:hover:bg-slate-850/30 transition duration-150">
                          {/* Tarih / Saat */}
                          {visibleColumns.startTime && (
                            <td className="p-4 text-xs text-slate-800 dark:text-slate-200 font-semibold whitespace-nowrap">
                              {formatDate(call.start_time)}
                            </td>
                          )}
                          {/* Çağrı ID */}
                          {visibleColumns.callId && (
                            <td className="p-4 text-xs text-slate-600 dark:text-slate-300 font-mono">
                              {call.id}
                            </td>
                          )}
                          {/* Numara */}
                          {visibleColumns.callerNumber && (
                            <td className="p-4 text-xs font-bold text-slate-800 dark:text-slate-200">
                              {pickupMeta ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <Phone size={12} className="text-slate-400 shrink-0" />
                                    <span>Arayan: {call.caller_number}</span>
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Aranan: <span className="font-bold text-slate-700 dark:text-slate-200">{pickupMeta.origCalleeDisplay}</span>
                                  </div>
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100/80 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800/60 text-[10px] font-extrabold">
                                    Pickup ile Çeken: {pickupMeta.pickerDisplay}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <Phone size={12} className="text-slate-400" />
                                  <span>{getCustomerNumber(call)}</span>
                                </div>
                              )}
                            </td>
                          )}
                          {/* Yön */}
                          {visibleColumns.direction && (
                            <td className="p-4 text-xs">
                              <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border ${
                                direction === "Gelen"
                                  ? "bg-teal-50 dark:bg-teal-950/20 text-teal-600 dark:text-teal-400 border-teal-100 dark:border-teal-900/30"
                                  : direction === "Giden (AI)"
                                  ? "bg-purple-50 dark:bg-purple-950/20 text-primary dark:text-purple-400 border-purple-100 dark:border-purple-900/30"
                                  : direction === "Giden (Temsilci)"
                                  ? "bg-blue-50 dark:bg-blue-950/20 text-primary dark:text-blue-400 border-blue-100 dark:border-blue-900/30"
                                  : "bg-amber-50 dark:bg-amber-950/20 text-primary dark:text-amber-400 border-amber-100 dark:border-amber-900/30"
                              }`}>
                                {direction}
                              </span>
                            </td>
                          )}
                          {/* Çağrı Durumu */}
                          {visibleColumns.status && (
                            <td className="p-4 text-xs">
                              {(() => {
                                const transferMeta = getTransferMetadata(call);
                                return (
                                  <div className="flex flex-col items-start gap-1">
                                    <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border ${
                                      statusLabel === "Başarılı"
                                        ? "bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30"
                                        : "bg-rose-50 dark:bg-rose-950/20 text-primary dark:text-rose-400 border-rose-100 dark:border-rose-900/30"
                                    }`}>
                                      {statusLabel}
                                    </span>
                                    {pickupMeta && (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-extrabold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60" title={`Cihaz: ${pickupMeta.deviceSource} | Yöntem: ${pickupMeta.pickupMethod}`}>
                                        Pickup ({pickupMeta.origCallee} → {pickupMeta.pickerExt}) • {pickupMeta.deviceSource}
                                      </span>
                                    )}
                                    {transferMeta && (
                                      <span className={"px-2 py-0.5 rounded text-[9px] font-extrabold border " + lightBg + " " + text + " " + borderLight} title={`${transferMeta.typeLabel} | Cihaz: ${transferMeta.deviceSource}`}>
                                        {transferMeta.shortTypeLabel}: {transferMeta.fromExt ? `${transferMeta.fromExt} → ` : ""}{transferMeta.toExt || transferMeta.toDisplay}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          )}
                          {/* Görüşen Kişi */}
                          {visibleColumns.conversant && (
                            <td className="p-4 text-xs">
                              {(() => {
                                const transferMeta = getTransferMetadata(call);
                                if (pickupMeta) {
                                  return (
                                    <div className="space-y-1">
                                      <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-extrabold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                        Pickup: {pickupMeta.pickerDisplay}
                                      </span>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                        Aranan Dahili: {pickupMeta.origCalleeDisplay} ({pickupMeta.deviceSource})
                                      </div>
                                    </div>
                                  );
                                }
                                if (transferMeta) {
                                  return (
                                    <div className="space-y-1">
                                      <span className={"inline-block px-2.5 py-0.5 rounded text-[10px] font-extrabold border " + lightBg + " " + text + " " + borderLight}>
                                        {transferMeta.fromDisplay ? `${transferMeta.fromDisplay} ➔ ${transferMeta.toDisplay}` : `Transfer ➔ ${transferMeta.toDisplay}`}
                                      </span>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                        {transferMeta.shortTypeLabel} • {transferMeta.deviceSource}
                                      </div>
                                    </div>
                                  );
                                }
                                return (
                                  <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                                    conversant === "AI Asistan" 
                                      ? "bg-purple-50 dark:bg-purple-950/30 text-primary dark:text-purple-400 border border-purple-100 dark:border-purple-900/30"
                                      : "bg-blue-50 dark:bg-blue-950/30 text-primary dark:text-blue-400 border border-blue-100 dark:border-blue-900/30"
                                  }`}>
                                    {conversant}
                                  </span>
                                );
                              })()}
                            </td>
                          )}
                          {/* Görüşme Süresi */}
                          {visibleColumns.durationTalk && (
                            <td className="p-4 text-xs text-slate-700 dark:text-slate-200 font-semibold">
                              {durations.talk}
                            </td>
                          )}
                          {/* Kuyruk Bekleme Süresi */}
                          {visibleColumns.durationQueue && (
                            <td className="p-4 text-xs text-slate-700 dark:text-slate-200 font-semibold">
                              {durations.queue}
                            </td>
                          )}
                          {/* IVR Süresi */}
                          {visibleColumns.durationIvr && (
                            <td className="p-4 text-xs text-slate-700 dark:text-slate-200 font-semibold">
                              {durations.ivr}
                            </td>
                          )}
                          {/* Toplam Süre */}
                          {visibleColumns.durationTotal && (
                            <td className="p-4 text-xs text-slate-900 dark:text-slate-100 font-extrabold">
                              {durations.total}
                            </td>
                          )}
                          {/* Ses Kaydı Oynatıcı Column */}
                          {isAudioMode && visibleColumns.audioRecord && (
                            <td className="p-4 text-xs" onClick={(e) => e.stopPropagation()}>
                              {(() => {
                                const segs = getCallAudioSegments(call);
                                if (call.recording_path) {
                                  return (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => setActiveAudioCall(call)}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold text-[10px] cursor-pointer transition-all ${
                                          activeAudioCall?.id === call.id
                                            ? `${bg} ${border} text-white shadow-sm`
                                            : `${lightBg} ${text} ${borderLight} ${hover} hover:text-white`
                                        }`}
                                      >
                                        <Play size={10} />
                                        <span>{activeAudioCall?.id === call.id ? "Oynatılıyor" : "Ana Kayıt"}</span>
                                      </button>
                                      {segs.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedTimelineCall(call);
                                            setIsTimelineOpen(true);
                                          }}
                                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-extrabold text-[10px] cursor-pointer hover:bg-amber-100 transition"
                                          title="Tek Birleşik Ana Kayıt + Ara Görüşme ve Bölüm Kayıtlarını Dinle"
                                        >
                                          <GitMerge size={10} />
                                          <span>+{segs.length - 1} Bölüm/Ara Kayıt</span>
                                        </button>
                                      )}
                                    </div>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    disabled
                                    title={
                                      call.recording_deleted_reason === "DELETED_BY_DYNAMIC_POLICY"
                                        ? "Dinamik Ses Kaydı Politikası gereği bu görüşmenin ses kaydı silindi"
                                        : call.recording_deleted_reason === "DISABLED_BY_USER_SETTING"
                                        ? "Kullanıcı ses kayıt ayarı kapalı olduğu için kayıt alınmadı"
                                        : "Bu görüşmeye ait ses kaydı bulunmamaktadır"
                                    }
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-700/50 bg-slate-100/70 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 font-bold text-[10px] opacity-55 cursor-not-allowed select-none"
                                  >
                                    <Play size={10} />
                                    <span>Dinle</span>
                                  </button>
                                );
                              })()}
                            </td>
                          )}
                          {/* Detay/Akış Magnifier Column */}
                          {!isTranscriptsMode && !isSentimentMode && !isQAMode && !isNotesMode && visibleColumns.detail && (
                            <td className="p-4 text-xs text-center animate-in fade-in duration-100">
                              <button
                                onClick={() => {
                                  setSelectedTimelineCall(call);
                                  setIsTimelineOpen(true);
                                }}
                                className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-primary dark:text-purple-400 border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 active:scale-95 duration-150 inline-flex items-center justify-center shadow-sm"
                                title="Arama Akış Detayını Görüntüle"
                              >
                                <Search size={12} />
                              </button>
                            </td>
                          )}
                          {/* Transcript/Summary Action Buttons (Only for Transcripts view mode) */}
                          {isTranscriptsMode && visibleColumns.transcriptContent && (
                            <td className="p-4 text-xs text-center animate-in fade-in duration-100">
                              <div className="flex items-center justify-center gap-1.5 font-bold">
                                <button
                                  onClick={() => {
                                    setSelectedTranscriptCall(call);
                                    setIsTranscriptPopupOpen(true);
                                  }}
                                  className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-primary dark:text-primary border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 active:scale-95 duration-150 inline-flex items-center justify-center shadow-sm"
                                  title="Görüşme Metnini Görüntüle"
                                >
                                  <MessageSquare size={12} />
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedTranscriptCall(call);
                                    setIsSummaryPopupOpen(true);
                                  }}
                                  className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-primary dark:text-purple-500 border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 active:scale-95 duration-150 inline-flex items-center justify-center shadow-sm"
                                  title="Görüşme Özetini Görüntüle"
                                >
                                  <FileText size={12} />
                                </button>
                              </div>
                            </td>
                          )}
                          {/* Duygu Durumu Column (Only for Sentiment view mode) */}
                          {isSentimentMode && visibleColumns.sentimentBadge && (
                            <td className="p-4 text-xs text-center animate-in fade-in duration-100">
                              <span className={`px-3 py-1 rounded-full text-[10px] font-extrabold border tracking-wide inline-block shadow-sm ${
                                call.sentiment === "Pozitif" || call.sentiment === "Memnun" || call.sentiment === "Mutlu"
                                  ? "bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30"
                                  : call.sentiment === "Negatif" || call.sentiment === "Öfkeli" || call.sentiment === "Olumsuz" || call.sentiment === "Kızgın"
                                  ? "bg-rose-50 dark:bg-rose-950/20 text-primary dark:text-rose-500 border-rose-100 dark:border-rose-900/30"
                                  : call.sentiment === "Şüpheli"
                                  ? "bg-amber-50 dark:bg-amber-950/20 text-primary dark:text-amber-500 border-amber-100 dark:border-amber-900/30"
                                  : "bg-slate-50 dark:bg-slate-955 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                              }`}>
                                {call.sentiment || "Nötr"}
                              </span>
                            </td>
                          )}
                          {/* Kalite Değerlendirme Column (Only for QA view mode) */}
                          {isQAMode && visibleColumns.qaScore && (
                            <td className="p-4 text-xs text-center animate-in fade-in duration-100">
                              <div className="flex items-center justify-center gap-2">
                                <span className={`px-2.5 py-1 rounded-xl text-[11px] font-black border tracking-wide shadow-sm ${
                                  (call.qa_score !== null && call.qa_score !== undefined ? call.qa_score : 90) >= 80
                                    ? "bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-500 border-emerald-100 dark:border-emerald-900/30"
                                    : (call.qa_score !== null && call.qa_score !== undefined ? call.qa_score : 90) >= 50
                                    ? "bg-amber-50 dark:bg-amber-950/20 text-primary dark:text-amber-500 border-amber-100 dark:border-amber-900/30"
                                    : "bg-rose-50 dark:bg-rose-950/20 text-primary dark:text-rose-500 border-rose-100 dark:border-rose-900/30"
                                }`}>
                                  {call.qa_score !== null && call.qa_score !== undefined ? call.qa_score : 90} / 100
                                </span>
                                <button
                                  onClick={() => {
                                    setSelectedQACall(call);
                                    setIsQAPopupOpen(true);
                                  }}
                                  className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-primary dark:text-purple-400 border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 active:scale-95 duration-150 inline-flex items-center justify-center shadow-sm"
                                  title="Kalite Değerlendirme Detaylarını Görüntüle / Düzenle"
                                >
                                  <Search size={12} />
                                </button>
                              </div>
                            </td>
                          )}
                          {/* Temsilci Notu Column (Only for Notes view mode) */}
                          {isNotesMode && visibleColumns.agentNote && (
                            <td className="p-4 text-xs text-center animate-in fade-in duration-100">
                              <button
                                onClick={() => {
                                  setSelectedNotesCall(call);
                                  setIsNotesPopupOpen(true);
                                }}
                                className="p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-primary dark:text-purple-400 border border-slate-200 dark:border-slate-700 rounded-xl transition cursor-pointer hover:scale-105 active:scale-95 duration-150 inline-flex items-center justify-center shadow-sm"
                                title="Temsilci Notu ve Konusunu Görüntüle / Düzenle"
                              >
                                <Clipboard size={12} />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
                {renderPaginationBar(filteredCalls.length, "çağrı")}
              </div>
            ) : null}
          </div>
        ) : (
          /* Original List Scroll Mode for other views */
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
            {viewMode === "sentiment" && (
              <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/40 flex items-center justify-between gap-2 sticky top-0 z-10 border-b border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  Akustik Bağırma Filtresi
                </span>
                <button
                  type="button"
                  onClick={() => setFilterShoutOnly((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                    filterShoutOnly
                      ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400"
                  }`}
                >
                  <Volume2 size={11} />
                  <span>
                    {filterShoutOnly ? "Bağırma Tespit Edilenler (Aktif)" : "Sadece Bağırma Olanlar"}
                  </span>
                </button>
              </div>
            )}
            {isLoading ? (
              <div className="text-center py-12 text-xs text-slate-400 dark:text-slate-500 animate-pulse font-semibold">
                Arama kayıtları yükleniyor...
              </div>
            ) : filteredCalls.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400 dark:text-slate-500 font-semibold">
                Kayıt bulunamadı.
              </div>
            ) : (
              filteredCalls.map((call) => {
                const isSelected = selectedCall?.id === call.id;
                return (
                  <button
                    key={call.id}
                    onClick={() => handleSelectCall(call)}
                    className={`w-full text-left p-4 flex items-center justify-between transition cursor-pointer ${
                      isSelected 
                        ? "bg-purple-50/50 dark:bg-primary/10 border-l-2 border-purple-500" 
                        : "hover:bg-slate-50/50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="space-y-1 min-w-0 pr-2">
                      <p className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5 flex-wrap">
                        <Phone size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                        <span>{getCustomerNumber(call)}</span>
                        
                        {viewMode === "sentiment" && call.sentiment && (
                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase border tracking-wide shrink-0 ${
                            call.sentiment === "Pozitif" || call.sentiment === "Memnun"
                              ? "bg-emerald-50 dark:bg-emerald-900/20 text-primary dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30"
                              : call.sentiment === "Öfkeli" || call.sentiment === "Olumsuz"
                              ? "bg-rose-50 dark:bg-rose-900/20 text-primary dark:text-rose-400 border-rose-100 dark:border-rose-900/30 animate-pulse"
                              : "bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                          }`}>
                            {call.sentiment}
                          </span>
                        )}
                        {call.acoustic_metrics?.shout_detected && (
                          <span
                            title={`Müşteri ${call.acoustic_metrics.shout_count || 1} kez, toplam ${call.acoustic_metrics.shout_seconds || 0} sn bağırdı (+${call.acoustic_metrics.max_delta_db || 0} dB)`}
                            className="px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase tracking-wide shrink-0 bg-rose-600 text-white inline-flex items-center gap-1"
                          >
                            <Volume2 size={9} />
                            <span>Bağırma · {call.acoustic_metrics.shout_seconds || 0}sn</span>
                          </span>
                        )}
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 font-mono truncate">
                          ID: {call.id.slice(0, 8)}...
                        </p>
                        {viewMode === "qa" && call.qa_score !== undefined && call.qa_score !== null && (
                          <span className="px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase bg-indigo-50 dark:bg-indigo-900/20 text-primary border border-indigo-100 dark:border-indigo-900/30">
                            QA: {call.qa_score} Puan
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                        {formatDate(call.start_time)}
                      </p>
                    </div>
                    
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                        call.status === "completed"
                          ? "bg-emerald-50 dark:bg-primary/15 text-primary dark:text-emerald-400 border border-emerald-100 dark:border-emerald-500/10"
                          : call.status === "transferred"
                          ? "bg-amber-50 dark:bg-primary/15 text-primary dark:text-amber-400 border border-amber-100 dark:border-amber-500/10"
                          : "bg-blue-50 dark:bg-primary/15 text-primary dark:text-blue-400 border border-blue-100 dark:border-blue-500/10 animate-pulse"
                      }`}>
                        {call.status === "completed" ? "Bitti" : call.status === "transferred" ? "Aktarıldı" : "Aktif"}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold flex items-center gap-1">
                        <Clock size={10} />
                        {getCallDurations(call).talk}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Right side: Selected Call Details & View Mode Specific Content */}
      {!isFullWidthMode && (
        <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-sm transition-colors duration-300">
          {selectedCall ? (
            <>
              {/* Header Details */}
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Phone className="text-primary dark:text-purple-400" size={16} />
                      <span>{getCustomerNumber(selectedCall)} ile Görüşme Detayları</span>
                      
                      {viewMode === "sentiment" && selectedCall.sentiment && (
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border tracking-wide ${
                          selectedCall.sentiment === "Pozitif" || selectedCall.sentiment === "Memnun"
                            ? "bg-emerald-50 dark:bg-emerald-900/20 text-primary dark:text-emerald-300 border-emerald-100 dark:border-emerald-900/30"
                            : selectedCall.sentiment === "Öfkeli" || selectedCall.sentiment === "Olumsuz"
                            ? "bg-rose-50 dark:bg-rose-900/20 text-primary dark:text-rose-300 border-rose-100 dark:border-rose-900/30"
                            : "bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                        }`}>
                          Duygu Durumu: {selectedCall.sentiment}
                        </span>
                      )}
                    </h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-mono mt-1">Çağrı ID: {selectedCall.id}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Tarih / Saat</p>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">{formatDate(selectedCall.start_time)}</p>
                    </div>
                    <div className="h-6 w-[1px] bg-slate-200 dark:bg-slate-800"></div>
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Süre</p>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">{getCallDurations(selectedCall).talk}</p>
                    </div>
                  </div>
                </div>

                {/* Call Summary (if exists, show in Sentiment and CDR modes) */}
                {["sentiment", "cdr"].includes(viewMode) && (!isInvalidSummaryText(selectedCall.summary) || transcripts.length > 0) && (
                  <div className="p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-900/30 rounded-xl text-xs text-purple-800 dark:text-purple-300 leading-relaxed font-semibold">
                    <span className="font-bold text-primary dark:text-purple-400 block mb-1">Görüşme Özeti (Yapay Zeka):</span>
                    {!isInvalidSummaryText(selectedCall.summary) ? selectedCall.summary : buildClientFallbackSummary(transcripts)}
                  </div>
                )}

                {/* Visual CallFlow Journey Replay in CDR Detail Panel */}
                {selectedCdrCallFlowData?.has_callflow && selectedCdrCallFlowData?.workflow?.nodes?.length > 0 && (
                  <div className="space-y-2">
                    <LiveCallFlowCanvas
                      workflow={selectedCdrCallFlowData.workflow}
                      trace={selectedCdrCallFlowData.trace}
                      isLive={false}
                      heightClass="h-[290px]"
                    />
                  </div>
                )}

                {/* Acoustic Customer Shout Detection Report Card */}
                {selectedCall.acoustic_metrics?.shout_detected && (
                  <div className="p-3.5 bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5">
                        <Volume2 size={14} className="text-rose-600 dark:text-rose-400" />
                        <span>Akustik Ses Şiddeti: Müşteri Bağırması Tespit Edildi</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                        Stres Skoru: {selectedCall.acoustic_metrics.stress_score ?? 0} / 100
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-rose-200/60 dark:border-rose-900/40">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase">Bağırma Sayısı</span>
                        <span className="font-extrabold text-rose-700 dark:text-rose-300">{selectedCall.acoustic_metrics.shout_count || 1} kez</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-rose-200/60 dark:border-rose-900/40">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase">Toplam Süre</span>
                        <span className="font-extrabold text-rose-700 dark:text-rose-300">{selectedCall.acoustic_metrics.shout_seconds || 0} sn</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-rose-200/60 dark:border-rose-900/40">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase">Ses Artışı (Delta)</span>
                        <span className="font-extrabold text-rose-700 dark:text-rose-300">+{selectedCall.acoustic_metrics.max_delta_db ?? 0} dB</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-rose-200/60 dark:border-rose-900/40">
                        <span className="block text-[9px] font-bold text-slate-400 uppercase">Tepe / Taban</span>
                        <span className="font-extrabold text-slate-700 dark:text-slate-200">
                          {selectedCall.acoustic_metrics.peak_dbfs ?? 0} / {selectedCall.acoustic_metrics.baseline_dbfs ?? -26} dBFS
                        </span>
                      </div>
                    </div>
                    {Array.isArray(selectedCall.acoustic_metrics.timestamps) && selectedCall.acoustic_metrics.timestamps.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-bold text-rose-700/80 dark:text-rose-300/80">Bağırma Anları:</span>
                        {selectedCall.acoustic_metrics.timestamps.map((tsSec, tsIdx) => {
                          const mm = String(Math.floor(Number(tsSec || 0) / 60)).padStart(2, "0");
                          const ss = String(Number(tsSec || 0) % 60).padStart(2, "0");
                          return (
                            <span
                              key={`${tsSec}-${tsIdx}`}
                              className="px-2 py-0.5 rounded-md bg-rose-600/15 text-rose-700 dark:text-rose-300 font-mono text-[10px] font-extrabold border border-rose-500/20"
                            >
                              {mm}:{ss}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* QA Quality Evaluation Report (show in QA mode) */}
                {viewMode === "qa" && selectedCall.qa_score !== undefined && selectedCall.qa_score !== null && (
                  <div className="border border-indigo-100/40 dark:border-indigo-900/30 rounded-xl overflow-hidden shadow-sm">
                    <div className="w-full flex items-center justify-between px-4 py-3 bg-indigo-50/40 dark:bg-indigo-900/10 text-xs font-bold text-primary dark:text-indigo-400">
                      <div className="flex items-center gap-2">
                        <Award size={16} className="text-primary" />
                        <span>Kalite Puanı: <strong className="text-primary dark:text-indigo-300 text-sm ml-1">{selectedCall.qa_score} / 100</strong></span>
                      </div>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-900 border-t border-indigo-100/50 dark:border-indigo-900/20 text-xs space-y-3.5 leading-relaxed max-h-[220px] overflow-y-auto">
                      {selectedCall.qa_report && selectedCall.qa_report.includes("coaching_report") ? (
                        (() => {
                          try {
                            const qaObj = JSON.parse(selectedCall.qa_report);
                            return (
                              <>
                                <div className="p-3 bg-indigo-50/30 dark:bg-indigo-900/15 border border-indigo-100/40 dark:border-indigo-900/30 rounded-xl">
                                  <strong className="text-primary dark:text-indigo-400 block mb-1 font-bold">Yapıcı Koçluk Raporu:</strong>
                                  <p className="text-slate-600 dark:text-slate-300 font-medium leading-relaxed">{qaObj.coaching_report}</p>
                                </div>

                                {qaObj.breakdown && qaObj.breakdown.length > 0 && (
                                  <div className="space-y-2">
                                    <strong className="text-slate-700 dark:text-slate-300 block font-bold mb-1">Kural Değerlendirme Detayları:</strong>
                                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                                      {qaObj.breakdown.map((item, idx) => (
                                        <div key={idx} className="p-3 flex items-start justify-between gap-4 bg-slate-50/20 dark:bg-slate-900/10">
                                          <div className="space-y-1">
                                            <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">{item.question}</p>
                                            {!item.satisfied && item.reason && (
                                              <p className="text-[10px] text-primary font-medium font-mono">{item.reason}</p>
                                            )}
                                          </div>
                                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold shrink-0 uppercase tracking-wide ${
                                            item.satisfied 
                                              ? "bg-emerald-50 dark:bg-emerald-900/20 text-primary border border-emerald-100/50" 
                                              : "bg-rose-50 dark:bg-rose-900/20 text-primary border border-rose-100/50"
                                          }`}>
                                            {item.satisfied ? "Uyumlu" : `-${item.penalty} Puan`}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            );
                          } catch (e) {
                            return <p className="text-slate-500">{selectedCall.qa_report}</p>;
                          }
                        })()
                      ) : (
                        <p className="text-slate-500 font-semibold">{selectedCall.qa_report}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Call Recording Player (show in Audio mode) */}
                {viewMode === "audio" && selectedCall.recording_path && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col gap-3 shadow-inner">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-xl bg-purple-50 dark:bg-primary/20 border border-purple-100 dark:border-purple-800/40 flex items-center justify-center text-primary dark:text-purple-400 shrink-0">
                        <Play size={14} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Çağrı Ses Kayıt Oynatıcısı (Tek Ana Kayıt + Ara Görüşmeler)</p>
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">Tür: Asterisk PCM/WAV (16-bit Mono 8kHz)</p>
                      </div>
                    </div>
                    {getCallAudioSegments(selectedCall).map((seg, idx) => (
                      <div key={seg.id || idx} className="flex flex-col gap-1.5 pt-1 border-t first:border-t-0 border-slate-200/60 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">{seg.label}</span>
                          {seg.participants && (
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{seg.participants}</span>
                          )}
                        </div>
                        <WaveformAudioPlayer
                          src={`${window.location.protocol}//${backendHost}${seg.recording_path}`}
                          initialDuration={seg.duration_sec || selectedCall.talk_duration || selectedCall.duration}
                          title={seg.label}
                          className="w-full"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Agent Call Notes Form (show in CDR mode) */}
                {viewMode === "cdr" && (
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col gap-2 shadow-inner">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Temsilci Çağrı Notu & Konusu</span>
                      {notesSaved && (
                        <span className="text-[9px] text-primary dark:text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle size={10} /> Not Kaydedildi!
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-1">
                        <select
                          value={reportTopic}
                          onChange={(e) => setReportTopic(e.target.value)}
                          className="w-full px-2 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                        >
                          <option value="">Konu Seçin...</option>
                          <option value="Destek">Destek / Teknik</option>
                          <option value="Satış">Satış / Sipariş</option>
                          <option value="Ödeme">Ödeme / Fatura</option>
                          <option value="Şikayet">Şikayet / İptal</option>
                          <option value="Bilgi">Bilgi Talebi</option>
                          <option value="Diğer">Diğer</option>
                        </select>
                      </div>
                      <div className="col-span-2 flex gap-2">
                        <input
                          type="text"
                          placeholder="Temsilci çağrı notu yazın..."
                          value={reportNotes}
                          onChange={(e) => setReportNotes(e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                        />
                        <button
                          onClick={handleSaveReportNotes}
                          disabled={savingReportNotes}
                          className="px-3.5 py-1.5 bg-primary hover:bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-purple-500/10 transition shrink-0 cursor-pointer"
                        >
                          {savingReportNotes ? "..." : "Kaydet"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Transcript Scroll Area (show in Transcripts mode) */}
              {viewMode === "transcripts" && (
                <div className="flex-1 p-5 overflow-y-auto space-y-4 bg-slate-50/30 dark:bg-slate-900/10 scrollbar-thin">
                  {transcripts.length === 0 ? (
                    <div className="text-center py-20 text-xs text-slate-400 dark:text-slate-500 font-semibold">
                      Bu çağrı için transkript kaydı bulunamadı.
                    </div>
                  ) : (
                    transcripts.map((turn, index) => {
                      const isAI = turn.speaker === "ai";
                      const isCustomer = turn.speaker === "customer" || turn.speaker === "user";
                      const rawStr = String(turn.text || "");
                      const origMatch = rawStr.match(/^(.*?)\n\[\[ORIG:([A-Z-]+)\]\]\s*(.*)$/s);
                      const transMatch = !origMatch ? rawStr.match(/^(.*?)\n\[\[TRANS:([A-Z-]+)\]\]\s*(.*)$/s) : null;
                      const primaryText = origMatch ? origMatch[1].trim() : transMatch ? transMatch[1].trim() : rawStr;
                      const secondaryText = origMatch ? origMatch[3].trim() : transMatch ? transMatch[3].trim() : "";
                      const langBadge = origMatch ? `${origMatch[2]} → TR` : transMatch ? `TR → ${transMatch[2]}` : null;

                      return (
                        <div
                          key={turn.id || index}
                          className={`flex gap-3 max-w-[85%] ${
                            isCustomer ? "mr-auto flex-row" : "ml-auto flex-row-reverse"
                          }`}
                        >
                          {/* Avatar Icon */}
                          <div
                            className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm border ${
                              isCustomer
                                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/60"
                                : isAI
                                ? "bg-purple-50 dark:bg-primary/30 text-primary dark:text-purple-400 border-purple-100 dark:border-purple-800"
                                : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/60"
                            }`}
                          >
                            {isAI ? <Bot size={16} /> : <User size={16} />}
                          </div>

                          {/* Message Content Bubble */}
                          <div className={`flex flex-col ${isCustomer ? "items-start" : "items-end"}`}>
                            <div
                              className={`px-4 py-3 rounded-2xl text-xs leading-relaxed border font-semibold shadow-sm ${
                                isCustomer
                                  ? "bg-white dark:bg-slate-955 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-sm"
                                  : isAI
                                  ? "bg-purple-50 dark:bg-purple-950 border-purple-100 dark:border-purple-900/50 text-purple-800 dark:text-purple-100 rounded-tr-sm"
                                  : "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200/80 dark:border-indigo-800/60 text-slate-800 dark:text-slate-100 rounded-tr-sm"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <p className={`font-extrabold text-[9px] tracking-wider uppercase ${
                                  isCustomer
                                    ? "text-amber-600 dark:text-amber-400"
                                    : isAI
                                    ? "text-purple-600 dark:text-purple-400"
                                    : "text-indigo-600 dark:text-indigo-400"
                                }`}>
                                  {isAI ? "YAPAY ZEKA" : isCustomer ? "MÜŞTERİ" : "MÜŞTERİ TEMSİLCİSİ"}
                                </p>
                                {langBadge && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                    🌐 {langBadge}
                                  </span>
                                )}
                              </div>
                              <p className="whitespace-pre-line font-bold">{primaryText}</p>
                              {secondaryText && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 italic mt-1 pt-1 border-t border-slate-200/70 dark:border-slate-800/70 leading-snug">
                                  "{secondaryText}"
                                </p>
                              )}
                            </div>
                            <span className="text-[9px] text-slate-400 dark:text-slate-555 mt-1 px-2 font-mono font-medium">
                              {formatDate(turn.timestamp)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Other modes empty transcript placeholder/summary banner */}
              {viewMode !== "transcripts" && (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-8 bg-slate-50/10 dark:bg-slate-955/5">
                  <p className="text-[10px] text-slate-400 dark:text-slate-600 font-bold uppercase tracking-wider">Görüşme Rapor Detayları</p>
                  <p className="text-[9px] text-slate-500 dark:text-slate-500 mt-1 text-center font-semibold max-w-xs leading-relaxed">
                    {viewMode === "cdr" ? "Çağrı CDR kayıtları ve temsilci notları yukarıda gösterilmektedir." :
                     viewMode === "audio" ? "Görüşmeye ait ses kaydını dinlemek için yukarıdaki oynatıcıyı kullanın." :
                     viewMode === "sentiment" ? "Çağrıya ait müşteri duygu durumu analizi ve görüşme özeti yukarıda belirtilmiştir." :
                     viewMode === "qa" ? "Yapay zeka tarafından gerçekleştirilen kalite puanlaması ve değerlendirme ayrıntıları yukarıda sunulmuştur." : ""}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-550 p-8">
              <MessageSquare size={48} className="text-slate-200 dark:text-slate-700 mb-3" />
              <p className="text-sm font-bold">Görüntülenecek Görüşme Seçin</p>
              <p className="text-xs text-slate-450 dark:text-slate-600 mt-1 font-medium">Sol menüden çağrı detaylarını incelemek için bir görüşme seçebilirsiniz.</p>
            </div>
          )}
        </div>
      )}
      {/* Floating Audio Player Sticky Tray */}
      {isAudioMode && activeAudioCall && (() => {
        const traySegments = getCallAudioSegments(activeAudioCall);
        const activeSeg = traySegments.find((s) => s.id === (activeAudioCall._selectedSegId || "master")) || traySegments[0] || {
          id: "master",
          label: "Tüm Görüşme (Tek Birleşik Ana Kayıt)",
          recording_path: activeAudioCall.recording_path,
          duration_sec: activeAudioCall.talk_duration || activeAudioCall.duration
        };
        return (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[95%] max-w-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 shadow-2xl z-50 flex flex-col gap-3 animate-in slide-in-from-bottom-5 duration-300">
            {traySegments.length > 1 && (
              <div className="flex items-center gap-1.5 flex-wrap pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mr-1">Kayıt Bölümleri:</span>
                {traySegments.map((seg) => {
                  const isSegActive = activeSeg.id === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => setActiveAudioCall({ ...activeAudioCall, _selectedSegId: seg.id })}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold border transition cursor-pointer ${
                        isSegActive
                          ? `${bg} ${border} text-white shadow-xs`
                          : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {seg.label}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0 shrink-0">
                <div className={`h-10 w-10 rounded-2xl ${lightBg} ${text} flex items-center justify-center shrink-0`}>
                  <Phone size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                    {getCustomerNumber(activeAudioCall)} — {activeSeg.label}
                  </p>
                  <p className="text-[9px] text-slate-450 dark:text-slate-500 font-mono mt-0.5">
                    {activeSeg.participants || `ID: ${activeAudioCall.id.slice(0, 12)}...`}
                  </p>
                </div>
              </div>
              <div className="flex-1 flex items-center gap-3 min-w-0">
                <WaveformAudioPlayer
                  key={`${activeAudioCall.id}_${activeSeg.id}`}
                  src={`${window.location.protocol}//${backendHost}${activeSeg.recording_path}`}
                  initialDuration={activeSeg.duration_sec || activeAudioCall.talk_duration || activeAudioCall.duration}
                  autoPlay
                  size="sm"
                  barCount={24}
                  title={`${getCustomerNumber(activeAudioCall)} - ${activeSeg.label}`}
                  className="w-full"
                />
              </div>
              <button 
                onClick={() => setActiveAudioCall(null)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                title="Kapat"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        );
      })()}
      {/* Agent Details Modal */}
      {isAgentDetailsOpen && selectedAgentDetails && (
        <div className="fixed inset-0 bg-slate-955/65 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-850 rounded-3xl p-6 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-105 dark:border-slate-800">
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                <img
                  src={getAgentAvatarUrl(selectedAgentDetails.agent)}
                  alt={selectedAgentDetails.agent}
                  className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 object-cover shrink-0 shadow-xs"
                />
                <span>{selectedAgentDetails.agent} Çağrı Detayları</span>
              </h3>
              <button 
                onClick={() => setIsAgentDetailsOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            
            <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-500 dark:text-slate-400">
                  SL{selectedAgentDetails.slaThresholdSec || filterQueueSlaSeconds} Uyumu:
                </span>
                {Number(selectedAgentDetails.slaEligibleCount || 0) > 0 ? (
                  <span className={`px-2 py-0.5 rounded-lg font-extrabold border ${
                    (selectedAgentDetails.slaPct || 0) >= 80
                      ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60"
                      : (selectedAgentDetails.slaPct || 0) >= 50
                        ? "bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/60"
                        : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/60"
                  }`}>
                    %{selectedAgentDetails.slaPct ?? 0} ({selectedAgentDetails.slaInCount ?? 0}/{selectedAgentDetails.slaEligibleCount ?? 0})
                  </span>
                ) : (
                  <span className="font-bold text-slate-400">-</span>
                )}
              </div>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-500 dark:text-slate-400">Ort. Cevap Hızı (ASA):</span>
                <span className="font-extrabold font-mono text-slate-800 dark:text-slate-100">
                  {selectedAgentDetails.asaSec ?? 0} sn
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Answered Calls */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold border-b border-emerald-100 dark:border-emerald-900/30 pb-2">
                  <span className="bg-emerald-100 dark:bg-emerald-950/30 px-2 py-0.5 rounded-md text-xs">{selectedAgentDetails.answeredCalls}</span>
                  <span>Cevaplanan Çağrılar</span>
                </div>
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
                  {selectedAgentDetails.callsAnsweredList.length > 0 ? selectedAgentDetails.callsAnsweredList.map((call, i) => (
                    <div key={i} className="flex justify-between items-center gap-2 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-sm truncate">{call.number}</span>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(call.time)}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {call.inSla !== null && call.inSla !== undefined && (
                          <span
                            title={`Yanıt süresi: ${call.waitSec || 0} sn`}
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                              call.inSla
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {call.waitSec || 0}sn
                          </span>
                        )}
                        <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-bold dark:bg-emerald-900/30 dark:text-emerald-400">Başarılı</span>
                      </div>
                    </div>
                  )) : (
                    <span className="text-slate-400 text-xs italic">Kayıt yok</span>
                  )}
                </div>
              </div>

              {/* Missed Calls */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold border-b border-rose-100 dark:border-rose-900/30 pb-2">
                  <span className="bg-rose-100 dark:bg-rose-950/30 px-2 py-0.5 rounded-md text-xs">{selectedAgentDetails.missedCalls}</span>
                  <span>Kaçan Çağrılar</span>
                </div>
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
                  {selectedAgentDetails.callsMissedList.length > 0 ? selectedAgentDetails.callsMissedList.map((call, i) => (
                    <div key={i} className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{call.number}</span>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(call.time)}</span>
                      </div>
                      <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold dark:bg-rose-900/30 dark:text-rose-400">Başarısız</span>
                    </div>
                  )) : (
                    <span className="text-slate-400 text-xs italic">Kayıt yok</span>
                  )}
                </div>
              </div>

              {/* Total Calls */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 pb-2">
                  <span className="bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded-md text-xs">{selectedAgentDetails.totalCalls}</span>
                  <span>Toplam Çağrılar</span>
                </div>
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
                  {selectedAgentDetails.callsTotalList.length > 0 ? selectedAgentDetails.callsTotalList.map((call, i) => (
                    <div key={i} className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{call.number}</span>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(call.time)}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-bold">{call.dir}</span>
                    </div>
                  )) : (
                    <span className="text-slate-400 text-xs italic">Kayıt yok</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Queue Details Modal */}
      {isQueueDetailsOpen && selectedQueueDetails && (
        <div className="fixed inset-0 bg-slate-955/65 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-850 rounded-3xl p-6 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-105 dark:border-slate-800">
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span className={"w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs " + bg + " text-white"}>
                  <CalendarIcon size={14} />
                </span>
                <span>
                  {formatDateOnly(selectedQueueDetails.date)} — {selectedQueueDetails.queueName || "Kuyruk"} ({selectedQueueDetails.queueId || "-"}) Çağrı Detayları
                </span>
              </h3>
              <button 
                onClick={() => setIsQueueDetailsOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Queued Calls */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold border-b border-blue-100 dark:border-blue-900/30 pb-2">
                  <span className="bg-blue-100 dark:bg-blue-950/30 px-2 py-0.5 rounded-md text-xs">{selectedQueueDetails.queuedCalls}</span>
                  <span>Kuyruğa Girenler</span>
                </div>
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
                  {selectedQueueDetails.callsQueuedList.length > 0 ? selectedQueueDetails.callsQueuedList.map((call, i) => (
                    <div key={i} className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{call.number}</span>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(call.time)}</span>
                      </div>
                      <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold dark:bg-blue-900/30 dark:text-blue-400">Kuyrukta</span>
                    </div>
                  )) : (
                    <span className="text-slate-400 text-xs italic">Kayıt yok</span>
                  )}
                </div>
              </div>

              {/* Abandoned Calls */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold border-b border-rose-100 dark:border-rose-900/30 pb-2">
                  <span className="bg-rose-100 dark:bg-rose-950/30 px-2 py-0.5 rounded-md text-xs">{selectedQueueDetails.abandonedInQueue}</span>
                  <span>Kuyrukta Kaçanlar</span>
                </div>
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
                  {selectedQueueDetails.callsAbandonedList.length > 0 ? selectedQueueDetails.callsAbandonedList.map((call, i) => (
                    <div key={i} className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{call.number}</span>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(call.time)}</span>
                      </div>
                      <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold dark:bg-rose-900/30 dark:text-rose-400">Başarısız</span>
                    </div>
                  )) : (
                    <span className="text-slate-400 text-xs italic">Kayıt yok</span>
                  )}
                </div>
              </div>

              {/* Total Calls */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 pb-2">
                  <span className="bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded-md text-xs">{selectedQueueDetails.totalCalls}</span>
                  <span>Toplam Çağrılar</span>
                </div>
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
                  {selectedQueueDetails.callsTotalList.length > 0 ? selectedQueueDetails.callsTotalList.map((call, i) => (
                    <div key={i} className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{call.number}</span>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(call.time)}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-bold">{call.dir}</span>
                    </div>
                  )) : (
                    <span className="text-slate-400 text-xs italic">Kayıt yok</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal for Intent Rules */}
      {deleteIntentRuleTarget && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-sm flex flex-col items-center text-center gap-4 animate-in zoom-in-95 duration-200">
            <div className="h-14 w-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center animate-pulse">
              <AlertTriangle size={28} />
            </div>
            <div className="space-y-1.5">
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                Niyet Kuralını Sil
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-200">"{deleteIntentRuleTarget.name}"</strong> niyet grubunu ve kayıtlı anahtar kelimelerini kalıcı olarak silmek istediğinize emin misiniz?
              </p>
            </div>
            <div className="flex items-center gap-3 w-full pt-2">
              <button
                type="button"
                onClick={() => setDeleteIntentRuleTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteIntentRule}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
