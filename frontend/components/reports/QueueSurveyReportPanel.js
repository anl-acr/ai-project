import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Star,
  Users,
  Headphones,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Download,
  Search,
  Filter,
  Volume2,
  Play,
  Square,
  PhoneIncoming,
  Clock,
  Award,
  TrendingUp,
  Settings,
  ChevronRight,
  ChevronLeft,
  ArrowDown,
  ArrowUp,
  X
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { AnimatedMetricText, useStageRevealObserver } from "../../utils/uiMotion";
import {
  ReportChartToggleButton,
  ReportChartGrid,
  DonutChartCard,
  VerticalBarTrendCard,
  HorizontalRankCard,
  ChartEmptyState,
  buildDailySeries,
} from "./ReportChartsKit";
import DateTimePickerInput from "../common/DateTimePickerInput";

const SCORE_FILTER_OPTIONS = [
  { id: "5", label: "5 Yıldız", badge: "⭐⭐⭐⭐⭐" },
  { id: "4", label: "4 Yıldız", badge: "⭐⭐⭐⭐" },
  { id: "3", label: "3 Yıldız", badge: "⭐⭐⭐" },
  { id: "2", label: "2 Yıldız", badge: "⭐⭐" },
  { id: "1", label: "1 Yıldız", badge: "⭐" },
  { id: "high", label: "Yüksek Memnuniyet (4-5 Puan)", badge: "CSAT +" },
  { id: "low", label: "Düşük / Kritik Puan (1-2 Puan)", badge: "Kritik" },
  { id: "timeout", label: "Yanıtsız / Zaman Aşımı", badge: "Cevapsız" }
];

const DualListBox = ({
  title,
  availableItems,
  selectedIds,
  onChangeSelectedIds,
  columns,
  renderRow,
  ring,
  lightBg,
  borderLight,
}) => {
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [checkedAvailable, setCheckedAvailable] = useState([]);
  const [checkedSelected, setCheckedSelected] = useState([]);

  const unselectedItems = (availableItems || []).filter((i) => !selectedIds.includes(i.id));
  const selectedItems = selectedIds
    .map((id) => (availableItems || []).find((i) => i.id === id))
    .filter(Boolean);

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
    onChangeSelectedIds([...selectedIds, ...checkedAvailable]);
    setCheckedAvailable([]);
  };

  const moveLeft = (e) => {
    e.preventDefault();
    onChangeSelectedIds(selectedIds.filter((id) => !checkedSelected.includes(id)));
    setCheckedSelected([]);
  };

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-3 w-full">
        {/* Available */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[200px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={checkedAvailable.length === filteredAvailable.length && filteredAvailable.length > 0}
                onChange={(e) => setCheckedAvailable(e.target.checked ? filteredAvailable.map((i) => i.id) : [])}
                className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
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
                className={"w-full pl-8 pr-3 py-1 text-xs rounded-lg border bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 " + borderLight + " " + ring}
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
                        className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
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
            className={`p-1.5 rounded-lg border transition-colors ${
              checkedAvailable.length > 0
                ? "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white cursor-pointer"
                : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-300 dark:text-slate-600 cursor-not-allowed"
            }`}
          >
            <ChevronRight size={16} className="hidden md:block" />
            <ArrowDown size={16} className="block md:hidden" />
          </button>
          <button
            type="button"
            onClick={moveLeft}
            disabled={checkedSelected.length === 0}
            className={`p-1.5 rounded-lg border transition-colors ${
              checkedSelected.length > 0
                ? "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white cursor-pointer"
                : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-300 dark:text-slate-600 cursor-not-allowed"
            }`}
          >
            <ChevronLeft size={16} className="hidden md:block" />
            <ArrowUp size={16} className="block md:hidden" />
          </button>
        </div>

        {/* Selected */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[200px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={checkedSelected.length === filteredSelected.length && filteredSelected.length > 0}
                onChange={(e) => setCheckedSelected(e.target.checked ? filteredSelected.map((i) => i.id) : [])}
                className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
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
                className={"w-full pl-8 pr-3 py-1 text-xs rounded-lg border bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 " + borderLight + " " + ring}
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
                        className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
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

const SURVEY_REPORT_COLUMNS = {
  createdAt: { label: "Tarih / Saat", defaultVisible: true },
  queue: { label: "Kuyruk", defaultVisible: true },
  agent: { label: "Temsilci", defaultVisible: true },
  callerNumber: { label: "Arayan Numara", defaultVisible: true },
  score: { label: "Müşteri Puanı", defaultVisible: true },
  status: { label: "Durum", defaultVisible: true },
  audio: { label: "Ses Kaydı", defaultVisible: true }
};

export default function QueueSurveyReportPanel({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [loading, setLoading] = useState(true);
  const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState(false);
  const [showCharts, setShowCharts] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const initial = {};
    Object.keys(SURVEY_REPORT_COLUMNS).forEach((k) => {
      initial[k] = SURVEY_REPORT_COLUMNS[k].defaultVisible;
    });
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("queue_survey_report_columns_v1");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === "object") {
            return { ...initial, ...parsed };
          }
        }
      } catch (e) {}
    }
    return initial;
  });

  const handleToggleColumn = (key) => {
    setVisibleColumns((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("queue_survey_report_columns_v1", JSON.stringify(next));
        } catch (e) {}
      }
      return next;
    });
  };
  const [reportData, setReportData] = useState({
    summary: {
      total_offered: 0,
      completed_responses: 0,
      timeout_count: 0,
      participation_rate: 0,
      avg_score: 0,
      csat_percent: 0,
      high_satisfaction_count: 0,
      high_satisfaction_rate: 0,
      low_score_count: 0,
      low_score_rate: 0,
      distribution: { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 }
    },
    by_queue: [],
    by_agent: [],
    items: [],
    queues: []
  });

  // Multi-select Filters (Unified DualListBox structure matching other reports)
  const [allQueuesList, setAllQueuesList] = useState([]);
  const [allUsersList, setAllUsersList] = useState([]);
  const [selectedQueues, setSelectedQueues] = useState([]);
  const [selectedAgents, setSelectedAgents] = useState([]);
  const [selectedScores, setSelectedScores] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("23:59");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([
      tenantFetch(`${API_BASE}/api/settings/queues`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      tenantFetch(`${API_BASE}/api/settings/users`).then((r) => (r.ok ? r.json() : [])).catch(() => [])
    ]).then(([qData, uData]) => {
      if (!mounted) return;
      setAllQueuesList(Array.isArray(qData) ? qData : qData?.queues || []);
      setAllUsersList(Array.isArray(uData) ? uData : uData?.users || []);
    });
    return () => {
      mounted = false;
    };
  }, [API_BASE]);

  const queueFilterItems = useMemo(() => {
    const map = new Map();
    (allQueuesList || []).forEach((q) => {
      const ext = String(q.extension || "").trim();
      if (!ext) return;
      const nm = String(q.name || `Kuyruk ${ext}`).trim();
      map.set(ext, { id: ext, extension: ext, name: nm, display: `${nm} (${ext})` });
    });
    (reportData.queues || []).forEach((q) => {
      const ext = String(q.extension || "").trim();
      if (ext && !map.has(ext)) {
        const nm = String(q.name || `Kuyruk ${ext}`).trim();
        map.set(ext, { id: ext, extension: ext, name: nm, display: `${nm} (${ext})` });
      }
    });
    return Array.from(map.values());
  }, [allQueuesList, reportData.queues]);

  const agentFilterItems = useMemo(() => {
    const stripTrailingExt = (rawName, ext) => {
      const cleaned = String(rawName || "").trim();
      if (!cleaned || !ext) return cleaned;
      const escapedExt = ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return cleaned.replace(new RegExp(`\\s*\\(\\s*${escapedExt}\\s*\\)\\s*$`), "").trim();
    };
    const map = new Map();
    (allUsersList || []).forEach((u) => {
      const ext = String(u.extension || "").trim();
      if (!ext || ext === "9999") return;
      const nm = stripTrailingExt(u.full_name || u.name, ext) || `Dahili ${ext}`;
      map.set(ext, { id: ext, extension: ext, name: nm });
    });
    (reportData.by_agent || []).forEach((ag) => {
      const ext = String(ag.agent_extension || "").trim();
      if (ext && !map.has(ext)) {
        const nm = stripTrailingExt(ag.agent_name, ext) || `Dahili ${ext}`;
        map.set(ext, { id: ext, extension: ext, name: nm });
      }
    });
    return Array.from(map.values());
  }, [allUsersList, reportData.by_agent]);

  const formatLocalYMD = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const surveyDatePresets = [
    {
      label: "Son 1 Saat",
      apply: () => {
        const now = new Date();
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        setStartDate(formatLocalYMD(oneHourAgo));
        setStartTime(`${String(oneHourAgo.getHours()).padStart(2, "0")}:${String(oneHourAgo.getMinutes()).padStart(2, "0")}`);
        setEndDate(formatLocalYMD(now));
        setEndTime(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
      },
    },
    {
      label: "Bugün",
      apply: () => {
        const today = formatLocalYMD(new Date());
        setStartDate(today);
        setStartTime("00:00");
        setEndDate(today);
        setEndTime("23:59");
      },
    },
    {
      label: "Mesai (09:00-18:00)",
      apply: () => {
        const today = formatLocalYMD(new Date());
        setStartDate(today);
        setStartTime("09:00");
        setEndDate(today);
        setEndTime("18:00");
      },
    },
    {
      label: "Dün",
      apply: () => {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        const yStr = formatLocalYMD(y);
        setStartDate(yStr);
        setStartTime("00:00");
        setEndDate(yStr);
        setEndTime("23:59");
      },
    },
    {
      label: "Son 7 Gün",
      apply: () => {
        const now = new Date();
        const w = new Date();
        w.setDate(w.getDate() - 6);
        setStartDate(formatLocalYMD(w));
        setStartTime("00:00");
        setEndDate(formatLocalYMD(now));
        setEndTime("23:59");
      },
    },
    {
      label: "Bu Ay",
      apply: () => {
        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        setStartDate(formatLocalYMD(first));
        setStartTime("00:00");
        setEndDate(formatLocalYMD(now));
        setEndTime("23:59");
      },
    },
  ];

  const hasCustomTime = startTime !== "00:00" || endTime !== "23:59";

  const activeFilterCount =
    selectedQueues.length +
    selectedAgents.length +
    selectedScores.length +
    (startDate ? 1 : 0) +
    (endDate ? 1 : 0) +
    (hasCustomTime ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const handleClearFilters = () => {
    setSelectedQueues([]);
    setSelectedAgents([]);
    setSelectedScores([]);
    setStartDate("");
    setEndDate("");
    setStartTime("00:00");
    setEndTime("23:59");
    setSearchQuery("");
    fetchSurveyReport({
      queues: [],
      agents: [],
      scores: [],
      startDate: "",
      endDate: "",
      startTime: "00:00",
      endTime: "23:59"
    });
  };

  // Audio playback
  const [playingCallId, setPlayingCallId] = useState(null);
  const audioRef = useRef(null);

  const fetchSurveyReport = async (overrides = null) => {
    setLoading(true);
    try {
      const effQueues = overrides?.queues !== undefined ? overrides.queues : selectedQueues;
      const effAgents = overrides?.agents !== undefined ? overrides.agents : selectedAgents;
      const effScores = overrides?.scores !== undefined ? overrides.scores : selectedScores;
      const effStart = overrides?.startDate !== undefined ? overrides.startDate : startDate;
      const effEnd = overrides?.endDate !== undefined ? overrides.endDate : endDate;
      const effStartTime = overrides?.startTime !== undefined ? overrides.startTime : startTime;
      const effEndTime = overrides?.endTime !== undefined ? overrides.endTime : endTime;

      const params = new URLSearchParams();
      if (Array.isArray(effQueues) && effQueues.length > 0) params.append("queue_ext", effQueues.join(","));
      if (Array.isArray(effAgents) && effAgents.length > 0) params.append("agent_ext", effAgents.join(","));
      if (Array.isArray(effScores) && effScores.length > 0) params.append("score_filter", effScores.join(","));
      if (effStart) {
        params.append("start_date", effStart);
        if (effStartTime) params.append("start_time", effStartTime);
      }
      if (effEnd) {
        params.append("end_date", effEnd);
        if (effEndTime) params.append("end_time", effEndTime);
      }

      const res = await tenantFetch(`${API_BASE}/api/reports/queue-surveys?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setReportData({
          summary: data.summary || reportData.summary,
          by_queue: Array.isArray(data.by_queue) ? data.by_queue : [],
          by_agent: Array.isArray(data.by_agent) ? data.by_agent : [],
          items: Array.isArray(data.items) ? data.items : [],
          queues: Array.isArray(data.queues) ? data.queues : []
        });
      }
    } catch (err) {
      console.error("Anket raporu alınamadı:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSurveyReport();
  }, [API_BASE]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleToggleAudio = (item) => {
    if (!item.audio_url && !item.call_id) return;
    if (playingCallId === item.id) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingCallId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const rawPath = item.audio_url || item.recording_path || `/api/recordings/${item.call_id}.wav`;
    const src = rawPath.startsWith("http") ? rawPath : `${API_BASE}${rawPath}`;
    const audio = new Audio(src);
    audio.onended = () => setPlayingCallId(null);
    audio.onerror = () => setPlayingCallId(null);
    audio.play().catch(() => setPlayingCallId(null));
    audioRef.current = audio;
    setPlayingCallId(item.id);
  };

  const filteredItems = (reportData.items || []).filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(item.caller_number || "").toLowerCase().includes(q) ||
      String(item.agent_name || "").toLowerCase().includes(q) ||
      String(item.agent_extension || "").toLowerCase().includes(q) ||
      String(item.queue_name || "").toLowerCase().includes(q) ||
      String(item.queue_extension || "").toLowerCase().includes(q)
    );
  });

  const formatDateDMY = (dateStr) => {
    if (!dateStr) return "-";
    const raw = String(dateStr).trim();
    const isoDateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDateOnly) {
      return `${isoDateOnly[3]}.${isoDateOnly[2]}.${isoDateOnly[1]}`;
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
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    const sec = String(d.getSeconds()).padStart(2, "0");
    return `${dd}.${mm}.${yyyy} ${hh}:${min}:${sec}`;
  };

  const handleExportExcel = () => {
    const rows = filteredItems.map((it) => {
      const qBreakdown = Array.isArray(it.question_answers) && it.question_answers.length > 0
        ? it.question_answers.map((qa, idx) => `${qa.question_text || `Soru ${idx + 1}`}: ${qa.score ?? "Yanıtsız"}`).join(" | ")
        : "-";
      return {
        "Tarih / Saat": it.created_at ? formatDateDMY(it.created_at) : "-",
        "Kuyruk No": it.queue_extension || "-",
        "Kuyruk Adı": it.queue_name || "-",
        "Temsilci Dahili": it.agent_extension || "-",
        "Temsilci Adı": it.agent_name || "-",
        "Arayan Numara": it.caller_number || "-",
        "Ortalama Puan": it.score !== null && it.score !== undefined ? `${it.score} / ${it.max_score || 5}` : "Yanıtsız",
        "Soru Bazlı Yanıtlar": qBreakdown,
        "Durum":
          it.status === "completed"
            ? "Tamamlandı"
            : it.status === "timeout"
            ? "Zaman Aşımı"
            : "Geçersiz Tuşlama",
        "Kritik Düşük Puan": it.is_low_score ? "EVET (Kritik)" : "Hayır",
        "Görüşme Süresi (Sn)": it.call_duration || 0
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Anket_Raporu");
    XLSX.writeFile(wb, `ACD_Kuyruk_Anket_Raporu_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const renderStars = (score, maxScore = 5, questionAnswers = []) => {
    if (score === null || score === undefined) {
      return <span className="text-[11px] font-semibold text-slate-400 italic">Tuşlama Yok</span>;
    }
    const normalizedStars = maxScore === 10 ? Math.round(score / 2) : maxScore === 2 ? (score === 2 ? 5 : 1) : score;
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((st) => (
              <Star
                key={st}
                size={13}
                className={
                  st <= normalizedStars
                    ? "text-amber-400 fill-amber-400"
                    : "text-slate-300 dark:text-slate-700"
                }
              />
            ))}
          </div>
          <span
            className={
              "ml-1.5 px-2 py-0.5 rounded-md text-[10px] font-black " +
              (score <= 2
                ? "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50"
                : score >= 4
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50"
                : "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50")
            }
          >
            {score} / {maxScore}
          </span>
        </div>
        {Array.isArray(questionAnswers) && questionAnswers.length > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            {questionAnswers.map((qa, qIdx) => (
              <span
                key={qIdx}
                title={qa.question_text || `${qIdx + 1}. Soru`}
                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700"
              >
                S{qa.question_index || qIdx + 1}: {qa.score !== null && qa.score !== undefined ? `${qa.score}★` : "-"}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const panelRef = useRef(null);
  const { summary } = reportData;
  const dist = summary?.distribution || { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
  const totalCompleted = summary?.completed_responses || 0;

  useStageRevealObserver(panelRef, `queue-survey-${loading ? "loading" : "ready"}`);

  return (
    <div ref={panelRef} className="space-y-6 aida-panel-enter">
      {/* Üst Başlık Barı */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className={"p-3 rounded-2xl " + lightBg + " " + text}>
              <Star size={22} className="fill-current" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800 dark:text-white uppercase tracking-wide flex items-center gap-2">
                ACD Kuyruk Memnuniyet Anketi Raporları (CSAT)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Çağrı sonu tuşlamalı müşteri memnuniyet anketi sonuçları, kuyruk ortalamaları ve temsilci puan sıralaması
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ReportChartToggleButton
              showCharts={showCharts}
              onToggle={() => {
                setShowCharts((prev) => !prev);
                setIsColumnsDropdownOpen(false);
              }}
              titleOff="Anket Raporu Grafik Görünümü"
            />
            {/* Sütun Seçici (Column Visibility Dropdown) */}
            {!showCharts && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsColumnsDropdownOpen(!isColumnsDropdownOpen)}
                className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  isColumnsDropdownOpen
                    ? "bg-slate-200/80 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
                title="Tablo Sütunlarını Seç"
              >
                <Settings size={14} />
              </button>

              {isColumnsDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setIsColumnsDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xl p-2 z-20 space-y-1 max-h-80 overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
                    <p className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-2 py-1">
                      Görünür Sütunlar
                    </p>
                    {Object.entries(SURVEY_REPORT_COLUMNS).map(([key, col]) => (
                      <label
                        key={key}
                        className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-xl cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300 transition"
                      >
                        <input
                          type="checkbox"
                          checked={!!visibleColumns[key]}
                          onChange={() => handleToggleColumn(key)}
                          className="rounded border-slate-300 text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
            )}

            <button
              type="button"
              onClick={fetchSurveyReport}
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 transition-all cursor-pointer"
              title="Verileri Yenile"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="h-8 w-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              title="Excel Raporu İndir"
            >
              <Download size={14} />
            </button>

            {/* Filtrele Butonu (Diğer Rapor Tipleriyle Uyumlu) */}
            <button
              type="button"
              onClick={() => setIsFilterOpen(true)}
              className={
                "relative h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer " +
                (activeFilterCount > 0
                  ? `${bg} ${hover} text-white ${border} shadow-sm`
                  : `${lightBg} ${text} ${borderLight} ${hover} hover:text-white`)
              }
              title="Detaylı Filtreleme Seçenekleri"
            >
              <Filter size={14} />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[9px] font-extrabold flex items-center justify-center shadow-sm leading-none">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Detaylı Filtreleme Modal Popup (Diğer Raporlarla Aynı Yapı) */}
      {isFilterOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setIsFilterOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Filter size={16} className={text} />
                <span>Detaylı Filtreleme</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                title="Kapat"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex flex-col gap-4">
              {/* Tarih & Saat Aralığı */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/60 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800/60">
                <DateTimePickerInput
                  label="Başlangıç Tarihi & Saati"
                  dateValue={startDate}
                  timeValue={startTime}
                  onDateChange={setStartDate}
                  onTimeChange={setStartTime}
                  placeholder="Tüm Tarihler"
                  allowClear={true}
                  onClear={() => {
                    setStartDate("");
                    setStartTime("00:00");
                  }}
                  presets={surveyDatePresets}
                />
                <DateTimePickerInput
                  label="Bitiş Tarihi & Saati"
                  dateValue={endDate}
                  timeValue={endTime}
                  onDateChange={setEndDate}
                  onTimeChange={setEndTime}
                  placeholder="Tüm Tarihler"
                  allowClear={true}
                  onClear={() => {
                    setEndDate("");
                    setEndTime("23:59");
                  }}
                  presets={surveyDatePresets}
                />
              </div>

              {/* Kuyruklar (Çoklu Seçim DualListBox) */}
              <DualListBox
                title="Kuyruklar"
                availableItems={queueFilterItems}
                selectedIds={selectedQueues}
                onChangeSelectedIds={setSelectedQueues}
                columns={["Kuyruk"]}
                ring={ring}
                lightBg={lightBg}
                borderLight={borderLight}
                renderRow={(item) => (
                  <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">
                    {item.display}
                  </td>
                )}
              />

              {/* Temsilciler (Çoklu Seçim DualListBox) */}
              <DualListBox
                title="Temsilciler"
                availableItems={agentFilterItems}
                selectedIds={selectedAgents}
                onChangeSelectedIds={setSelectedAgents}
                columns={["Dahili", "Kullanıcı / Temsilci"]}
                ring={ring}
                lightBg={lightBg}
                borderLight={borderLight}
                renderRow={(item) => (
                  <>
                    <td className="p-1.5 text-slate-600 dark:text-slate-400 font-mono text-xs">{item.extension}</td>
                    <td className="p-1.5 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                  </>
                )}
              />

              {/* Puan / Durum (Çoklu Seçim DualListBox) */}
              <DualListBox
                title="Puan / Durum"
                availableItems={SCORE_FILTER_OPTIONS}
                selectedIds={selectedScores}
                onChangeSelectedIds={setSelectedScores}
                columns={["Puan / Durum", "Etiket"]}
                ring={ring}
                lightBg={lightBg}
                borderLight={borderLight}
                renderRow={(item) => (
                  <>
                    <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">{item.label}</td>
                    <td className="p-1.5 text-slate-500 dark:text-slate-400 text-[11px]">{item.badge}</td>
                  </>
                )}
              />

              {/* Hızlı Arama */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Numara / Hızlı Arama
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Numara, temsilci, kuyruk..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        fetchSurveyReport();
                        setIsFilterOpen(false);
                      }
                    }}
                    className={"w-full text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 " + ring}
                  />
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleClearFilters}
                className="flex-1 py-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Filtreleri Temizle
              </button>
              <button
                type="button"
                onClick={() => {
                  fetchSurveyReport();
                  setIsFilterOpen(false);
                }}
                className={"flex-1 py-2 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer " + bg + " " + hover}
              >
                Uygula
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4 Özet KPI Kartı */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Ortalama Memnuniyet Puanı */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Ortalama Memnuniyet (CSAT)
            </p>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-black text-slate-800 dark:text-white">
                <AnimatedMetricText value={Number(summary?.avg_score || 0).toFixed(2)} />
              </span>
              <span className="text-xs font-bold text-slate-400">/ 5.0</span>
            </div>
            <div className="flex items-center gap-1 mt-2">
              {[1, 2, 3, 4, 5].map((st) => (
                <Star
                  key={st}
                  size={12}
                  className={
                    st <= Math.round(summary?.avg_score || 0)
                      ? "text-amber-400 fill-amber-400"
                      : "text-slate-300 dark:text-slate-700"
                  }
                />
              ))}
              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 ml-1">
                <AnimatedMetricText value={`%${summary?.csat_percent || 0} Skor`} />
              </span>
              {summary?.nps_count > 0 && summary?.nps_score !== null && (
                <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  NPS: {summary.nps_score > 0 ? `+${summary.nps_score}` : summary.nps_score}
                </span>
              )}
            </div>
            {(summary?.channel_counts?.whatsapp > 0 || summary?.nps_count > 0) && (
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                {summary?.channel_counts?.whatsapp > 0 && (
                  <span>WhatsApp: <strong>{summary.channel_counts.whatsapp}</strong> • DTMF: <strong>{summary.channel_counts.dtmf || 0}</strong></span>
                )}
                {summary?.channel_counts?.whatsapp > 0 && summary?.nps_count > 0 && " | "}
                {summary?.nps_count > 0 && (
                  <span>Destekçi %{summary.nps_promoters_pct} • Kötüleyici %{summary.nps_detractors_pct}</span>
                )}
              </p>
            )}
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 text-amber-500">
            <Award size={24} />
          </div>
        </div>

        {/* 2. Ankete Katılım Oranı */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Ankete Katılım Oranı
            </p>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-black text-slate-800 dark:text-white">
                <AnimatedMetricText value={`%${summary?.participation_rate || 0}`} />
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2 font-medium">
              <strong className="text-slate-700 dark:text-slate-200"><AnimatedMetricText value={summary?.completed_responses || 0} /></strong> yanıt /{" "}
              <AnimatedMetricText value={summary?.total_offered || 0} /> sunulan anket
            </p>
          </div>
          <div className={"p-3.5 rounded-2xl " + lightBg + " " + text}>
            <TrendingUp size={24} />
          </div>
        </div>

        {/* 3. Yüksek Memnuniyet (4-5 Yıldız) */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Yüksek Memnuniyet (4-5★)
            </p>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                <AnimatedMetricText value={summary?.high_satisfaction_count || 0} />
              </span>
              <span className="text-xs font-bold text-emerald-600/80 dark:text-emerald-400/80">
                <AnimatedMetricText value={`(%${summary?.high_satisfaction_rate || 0})`} />
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2 font-medium">
              4 ve 5 puan veren mutlu müşteriler
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500">
            <CheckCircle2 size={24} />
          </div>
        </div>

        {/* 4. Düşük Puan / Kritik Uyarı (1-2 Yıldız) */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Düşük Puan / Kritik (1-2★)
            </p>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
                <AnimatedMetricText value={summary?.low_score_count || 0} />
              </span>
              <span className="text-xs font-bold text-rose-600/80 dark:text-rose-400/80">
                <AnimatedMetricText value={`(%${summary?.low_score_rate || 0})`} />
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2 font-medium">
              İnceleme gerektiren düşük puanlı çağrılar
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 text-rose-500">
            <AlertTriangle size={24} />
          </div>
        </div>
      </div>

      {/* Orta Analiz Bölümü: Puan Dağılımı + Kuyruk Bazlı + Temsilci Bazlı */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 1. Puan Dağılım Grafiği */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2 mb-4">
              <Star size={15} className="text-amber-500 fill-amber-500" />
              Puan Dağılım Analizi (1 - 5 Yıldız)
            </h3>
            <div className="space-y-3.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = dist[String(star)] || 0;
                const pct = totalCompleted > 0 ? Math.round((count / totalCompleted) * 100) : 0;
                const barColor =
                  star >= 4
                    ? "bg-emerald-500"
                    : star === 3
                    ? "bg-amber-400"
                    : "bg-rose-500";
                return (
                  <div key={star} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                        {star} <Star size={11} className="text-amber-400 fill-amber-400" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {count} Oy (%{pct})
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barColor} rounded-full transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-[11px] text-slate-500">
            <span>Zaman Aşımı (Tuşlama Yapmayan):</span>
            <span className="font-bold text-slate-700 dark:text-slate-300">{summary?.timeout_count || 0} Çağrı</span>
          </div>
        </div>

        {/* 2. Kuyruk Bazlı Memnuniyet Tablosu */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col">
          <h3 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2 mb-4">
            <Headphones size={15} className={text} />
            Kuyruk Bazlı Memnuniyet Özeti
          </h3>
          <div className="overflow-y-auto max-h-60 space-y-2.5 pr-1">
            {(reportData.by_queue || []).length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">Kuyruk verisi bulunamadı.</div>
            ) : (
              reportData.by_queue.map((q) => (
                <div
                  key={q.queue_extension}
                  className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                        {q.queue_name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">({q.queue_extension})</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {q.completed} yanıt / {q.total_offered} çağrı (%{q.participation_rate} katılım)
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="flex items-center justify-end gap-1 text-xs font-black text-amber-500">
                      <Star size={12} className="fill-amber-400 text-amber-400" />
                      {Number(q.avg_score || 0).toFixed(2)}
                    </div>
                    {q.low_score_count > 0 && (
                      <span className="text-[9px] font-bold text-rose-500">
                        {q.low_score_count} düşük puan
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 3. Temsilci Memnuniyet Sıralaması */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col">
          <h3 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2 mb-4">
            <Users size={15} className={text} />
            Temsilci Memnuniyet Sıralaması
          </h3>
          <div className="overflow-y-auto max-h-60 space-y-2.5 pr-1">
            {(reportData.by_agent || []).length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">Henüz temsilci değerlendirmesi yok.</div>
            ) : (
              reportData.by_agent.map((ag, idx) => (
                <div
                  key={ag.agent_extension || idx}
                  className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={
                        "w-6 h-6 rounded-lg text-[10px] font-black flex items-center justify-center shrink-0 " +
                        (idx === 0
                          ? "bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
                          : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400")
                      }
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                        {ag.agent_name}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Dahili {ag.agent_extension} • {ag.completed} Değerlendirme
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="flex items-center justify-end gap-1 text-xs font-black text-amber-500">
                      <Star size={12} className="fill-amber-400 text-amber-400" />
                      {Number(ag.avg_score || 0).toFixed(2)}
                    </div>
                    <p className="text-[9px] text-slate-400">
                      {ag.high_score_count} olumlu / {ag.low_score_count} kritik
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Detaylı Anket Çağrı Kayıtları Tablosu OR Grafik Modu */}
      {showCharts ? (
        loading ? (
          <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl text-center text-sm text-slate-400">
            Anket verileri yükleniyor...
          </div>
        ) : filteredItems.length === 0 && totalCompleted === 0 ? (
          <ChartEmptyState />
        ) : (() => {
          const dailySurvey = buildDailySeries(
            filteredItems,
            (it) => it.created_at || it.timestamp,
            (it) => Number(it.score || 0) >= 4
          );
          const byQueueSorted = [...(reportData.by_queue || [])].sort(
            (a, b) => (Number(b.avg_score) || 0) - (Number(a.avg_score) || 0)
          );
          const byAgentSorted = [...(reportData.by_agent || [])].sort(
            (a, b) => (Number(b.avg_score) || 0) - (Number(a.avg_score) || 0)
          );
          return (
            <ReportChartGrid embedded>
              <DonutChartCard
                title="Yıldız Puan Dağılımı (1 – 5)"
                subtitle="Tamamlanan müşteri anketlerinin puan kırılımı"
                badge={`CSAT: %${summary?.csat_percent || 0}`}
                badgeTone="emerald"
                centerValue={Number(summary?.avg_score || 0).toFixed(2)}
                centerLabel="Ort. Puan"
                centerColorClass="text-amber-500"
                segments={[
                  { label: "5 Yıldız (Mükemmel)", value: Number(dist["5"] || 0), color: "#10b981", dot: "bg-emerald-500" },
                  { label: "4 Yıldız (İyi)", value: Number(dist["4"] || 0), color: "#0ea5e9", dot: "bg-sky-500" },
                  { label: "3 Yıldız (Orta)", value: Number(dist["3"] || 0), color: "#f59e0b", dot: "bg-amber-500" },
                  { label: "2 Yıldız (Düşük)", value: Number(dist["2"] || 0), color: "#f97316", dot: "bg-orange-500" },
                  { label: "1 Yıldız (Kritik)", value: Number(dist["1"] || 0), color: "#f43f5e", dot: "bg-rose-500" },
                ]}
              />
              <VerticalBarTrendCard
                title="Günlük Anket Yanıt & Memnuniyet Trendi"
                subtitle="Gün bazlı yüksek memnuniyet (4-5) vs. düşük puanlı (1-3) yanıtlar"
                badge={`${filteredItems.length} Kayıt`}
                primaryBarClass="bg-emerald-500"
                secondaryBarClass="bg-rose-500/85"
                legend={[
                  { label: "Olumlu (4-5)", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
                  { label: "Orta/Düşük", dotClass: "bg-rose-500", textClass: "text-rose-500" },
                ]}
                items={dailySurvey}
                formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Olumlu: ${d.primary}, Diğer: ${d.secondary})`}
              />
              <HorizontalRankCard
                title="Kuyruk Bazlı Ortalama Memnuniyet"
                subtitle="Kuyrukların 5 üzerinden ortalama anket puanları"
                badge={`${byQueueSorted.length} Kuyruk`}
                emptyText="Kuyruk memnuniyet verisi bulunamadı."
                items={byQueueSorted.slice(0, 8).map((q) => {
                  const sc = Number(q.avg_score || 0);
                  return {
                    key: q.queue_extension,
                    label: `${q.queue_name} (${q.queue_extension})`,
                    value: sc,
                    pctOverride: Math.round((sc / 5) * 100),
                    barColorClass: sc >= 4 ? "bg-emerald-500" : sc >= 3 ? "bg-amber-500" : "bg-rose-500",
                    valueText: `${sc.toFixed(2)} / 5`,
                    subText: `(${q.completed || 0} yanıt • %${q.participation_rate || 0})`,
                  };
                })}
              />
              <HorizontalRankCard
                title="Temsilci Memnuniyet Sıralaması (İlk 8)"
                subtitle="Temsilcilerin 5 üzerinden ortalama müşteri memnuniyeti"
                badge={`${byAgentSorted.length} Temsilci`}
                emptyText="Temsilci anket değerlendirmesi bulunamadı."
                items={byAgentSorted.slice(0, 8).map((ag, i) => {
                  const sc = Number(ag.avg_score || 0);
                  return {
                    key: ag.agent_extension || String(i),
                    label: `${ag.agent_name || "Temsilci"} (${ag.agent_extension || "-"})`,
                    value: sc,
                    pctOverride: Math.round((sc / 5) * 100),
                    barColorClass: sc >= 4 ? "bg-emerald-500" : sc >= 3 ? "bg-amber-500" : "bg-rose-500",
                    valueText: `${sc.toFixed(2)} / 5`,
                    subText: `(${ag.completed || 0} oy • ${ag.low_score_count || 0} kritik)`,
                  };
                })}
              />
            </ReportChartGrid>
          );
        })()
      ) : (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 px-5 border-b border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
          <h3 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <PhoneIncoming size={15} className={text} />
            Detaylı Çağrı Sonu Anket Kayıtları ({filteredItems.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800/60 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/40">
                {visibleColumns.createdAt && <th className="py-3 px-4">Tarih / Saat</th>}
                {visibleColumns.queue && <th className="py-3 px-4">Kuyruk</th>}
                {visibleColumns.agent && <th className="py-3 px-4">Temsilci</th>}
                {visibleColumns.callerNumber && <th className="py-3 px-4">Arayan Numara</th>}
                {visibleColumns.score && <th className="py-3 px-4">Müşteri Puanı</th>}
                {visibleColumns.status && <th className="py-3 px-4">Durum</th>}
                {visibleColumns.audio && <th className="py-3 px-4 text-right">Ses Kaydı</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Anket verileri yükleniyor...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Seçilen filtrelere uygun memnuniyet anketi kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className={
                      "transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 " +
                      (item.is_low_score ? "bg-rose-50/20 dark:bg-rose-950/10" : "")
                    }
                  >
                    {visibleColumns.createdAt && (
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {item.created_at ? formatDateDMY(item.created_at) : "-"}
                      </td>
                    )}
                    {visibleColumns.queue && (
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-800 dark:text-white">{item.queue_name}</span>
                        <span className="ml-1.5 text-[10px] font-mono text-slate-400">({item.queue_extension})</span>
                      </td>
                    )}
                    {visibleColumns.agent && (
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{item.agent_name}</span>
                        {item.agent_extension && (
                          <span className="ml-1.5 text-[10px] font-mono text-slate-400">({item.agent_extension})</span>
                        )}
                      </td>
                    )}
                    {visibleColumns.callerNumber && (
                      <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                        {item.caller_number || "-"}
                      </td>
                    )}
                    {visibleColumns.score && <td className="py-3 px-4">{renderStars(item.score, item.max_score || 5, item.question_answers)}</td>}
                    {visibleColumns.status && (
                      <td className="py-3 px-4">
                        {item.status === "completed" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 size={11} /> Yanıtlandı
                          </span>
                        ) : item.status === "timeout" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                            <Clock size={11} /> Tuşlama Yok
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-600">
                            Geçersiz Tuş
                          </span>
                        )}
                      </td>
                    )}
                    {visibleColumns.audio && (
                      <td className="py-3 px-4 text-right">
                        {item.call_id ? (
                          <button
                            type="button"
                            onClick={() => handleToggleAudio(item)}
                            className={
                              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all " +
                              (playingCallId === item.id
                                ? "bg-rose-600 text-white"
                                : lightBg + " " + text + " hover:opacity-80")
                            }
                            title="Görüşme Ses Kaydını Dinle"
                          >
                            {playingCallId === item.id ? <Square size={10} /> : <Play size={10} />}
                            {playingCallId === item.id ? "Durdur" : "Kaydı Dinle"}
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
