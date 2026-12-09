import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Activity,
  Sliders,
  Search,
  Play,
  PhoneCall,
  Send,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  Flame,
  TrendingUp,
  Users,
  Plus,
  X,
  ArrowRight,
  ChevronRight,
  Filter,
  Volume2,
  FileText,
  Award,
  Calendar,
  Megaphone,
  Film,
  Image as ImageIcon,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";
import { SupervisorBroadcastModal } from "../supervisor/SupervisorModals";
import QAHybridCalibrationPanel from "./QAHybridCalibrationPanel";

function formatSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    const normalized = String(iso).endsWith("Z") ? iso : `${iso}Z`;
    return new Date(normalized).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (e) {
    return String(iso).slice(0, 16);
  }
}

function formatShortDate(ymd) {
  if (!ymd) return "";
  const parts = String(ymd).split("-");
  if (parts.length !== 3) return ymd;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

const STATUS_META = {
  pending: { label: "Bekliyor", cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30" },
  in_review: { label: "İnceleniyor", cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30" },
  coached: { label: "Koçluk Gönderildi", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" },
  callback_scheduled: { label: "Geri Arama Planlandı", cls: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30" },
  false_positive: { label: "Yanlış Alarm", cls: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-400/30" },
  dismissed: { label: "Kapatıldı", cls: "bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-400/20" },
  auto_clean: { label: "Temiz", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" },
};

const QUICK_RANGES = [
  { v: 24, label: "Son 24 Saat" },
  { v: 72, label: "Son 72 Saat" },
  { v: 168, label: "Son 7 Gün" },
  { v: 720, label: "Son 30 Gün" },
];

export default function QATriageCenterPanel({
  backendHost = "localhost:8000",
  currentUser = null,
  canWrite = true,
  initialCaseId = null,
  onPendingCountChange = null,
}) {
  const { bg, hover, text, border, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [activeSubTab, setActiveSubTab] = useState("inbox"); // inbox | radar
  const [toast, setToast] = useState(null);

  // Filter & Settings Drawer state
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState("filters"); // filters | rules
  const [hoursWindow, setHoursWindow] = useState(24);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Inbox state
  const [statusFilter, setStatusFilter] = useState("open");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [complianceOnly, setComplianceOnly] = useState(false);
  const [rootCauseFilter, setRootCauseFilter] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [inboxItems, setInboxItems] = useState([]);
  const [inboxCounts, setInboxCounts] = useState({
    pending: 0,
    in_review: 0,
    critical_pending: 0,
    compliance_pending: 0,
    coached: 0,
    callback_scheduled: 0,
    false_positive: 0,
    total_triage: 0,
  });

  // Selected case detail state
  const [selectedCaseId, setSelectedCaseId] = useState(initialCaseId || null);
  const [caseDetail, setCaseDetail] = useState(null);
  const [caseScreenCaptures, setCaseScreenCaptures] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [spikeBroadcastPrefill, setSpikeBroadcastPrefill] = useState(null);
  const [coachingText, setCoachingText] = useState("");
  const [actionBusy, setActionBusy] = useState("");
  const [callbackPopoverOpen, setCallbackPopoverOpen] = useState(false);
  const [callbackMinutes, setCallbackMinutes] = useState(30);
  const [callbackTeamPool, setCallbackTeamPool] = useState(false);

  // Radar & Digest state
  const [radarData, setRadarData] = useState(null);

  // Funnel & Scale Settings (inside Filter drawer)
  const [config, setConfig] = useState(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [newCritKw, setNewCritKw] = useState("");
  const [newWarnKw, setNewWarnKw] = useState("");
  const [newReqPhrase, setNewReqPhrase] = useState("");

  // Resizable equal-height split pane state (default 31% narrower left list)
  const [leftPanePct, setLeftPanePct] = useState(31);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const splitContainerRef = useRef(null);

  const audioRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = parseFloat(localStorage.getItem("nornia_qa_triage_split_pct") || "");
      if (!Number.isNaN(saved) && saved >= 20 && saved <= 52) {
        setLeftPanePct(saved);
      }
    } catch (e) {}
  }, []);

  const handleSplitPointerDown = useCallback((e) => {
    e.preventDefault();
    setIsResizingSplit(true);
    let latestPct = leftPanePct;
    const onMove = (ev) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.round(Math.max(20, Math.min(52, rawPct)) * 10) / 10;
      latestPct = clamped;
      setLeftPanePct(clamped);
    };
    const onUp = () => {
      setIsResizingSplit(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem("nornia_qa_triage_split_pct", String(latestPct));
      } catch (err) {}
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [leftPanePct]);

  const showToast = useCallback((msg, tone = "success") => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev && prev.msg === msg ? null : prev));
    }, 3400);
  }, []);

  const buildHeaders = useCallback(() => {
    const uid =
      currentUser?.id ||
      (typeof window !== "undefined" &&
        (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
      "admin";
    const tenantId =
      (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) || "tenant-default";
    return {
      "Content-Type": "application/json",
      "X-User-ID": String(uid),
      "X-User-Name": String(currentUser?.name || currentUser?.username || uid),
      "X-User-Extension": String(currentUser?.extension || ""),
      "X-User-Role": String(currentUser?.role || "admin"),
      "X-Tenant-ID": String(tenantId),
    };
  }, [currentUser]);

  const fetchRadar = useCallback(async () => {
    try {
      const params = new URLSearchParams({ hours: String(hoursWindow) });
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      const res = await fetch(`${API_BASE}/api/qa-triage/radar?${params.toString()}`, {
        headers: buildHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setRadarData(data);
      }
    } catch (e) {
      // silent
    }
  }, [API_BASE, buildHeaders, hoursWindow, startDate, endDate]);

  const fetchInbox = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        severity: severityFilter,
        limit: "80",
      });
      if (startDate || endDate) {
        if (startDate) params.set("start_date", startDate);
        if (endDate) params.set("end_date", endDate);
      } else {
        params.set("hours", String(hoursWindow));
      }
      if (complianceOnly) params.set("compliance_only", "true");
      if (rootCauseFilter) params.set("root_cause", rootCauseFilter);
      if (agentFilter) params.set("agent", agentFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const res = await fetch(`${API_BASE}/api/qa-triage/inbox?${params.toString()}`, {
        headers: buildHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data.items) ? data.items : [];
        setInboxItems(items);
        if (data.counts) {
          setInboxCounts(data.counts);
          if (typeof onPendingCountChange === "function") {
            onPendingCountChange((data.counts.pending || 0) + (data.counts.in_review || 0));
          }
        }
        setSelectedCaseId((prev) => {
          if (prev && items.some((x) => x.id === prev)) return prev;
          return items.length > 0 ? items[0].id : null;
        });
      }
    } catch (e) {
      // silent
    }
  }, [
    API_BASE,
    buildHeaders,
    statusFilter,
    severityFilter,
    hoursWindow,
    startDate,
    endDate,
    complianceOnly,
    rootCauseFilter,
    agentFilter,
    searchQuery,
    onPendingCountChange,
  ]);

  const fetchCaseDetail = useCallback(
    async (cid) => {
      if (!cid) {
        setCaseDetail(null);
        return;
      }
      setLoadingDetail(true);
      try {
        const res = await fetch(`${API_BASE}/api/qa-triage/cases/${cid}`, { headers: buildHeaders() });
        if (res.ok) {
          const data = await res.json();
          setCaseDetail(data);
          setCoachingText(data?.case?.ai_coaching || "");
          // Also fetch any automatic/manual screen captures attached to this call
          const cidStr = data?.case?.call_id;
          if (cidStr) {
            fetch(`${API_BASE}/api/supervisor/screen/captures?call_id=${encodeURIComponent(cidStr)}&limit=12`, {
              headers: buildHeaders(),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((cd) => setCaseScreenCaptures(Array.isArray(cd?.items) ? cd.items : []))
              .catch(() => setCaseScreenCaptures([]));
          } else {
            setCaseScreenCaptures([]);
          }
        }
      } catch (e) {
        // silent
      } finally {
        setLoadingDetail(false);
      }
    },
    [API_BASE, buildHeaders]
  );

  const fetchConfig = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/qa-triage/config`, { headers: buildHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (data?.config) setConfig(data.config);
      }
    } catch (e) {}
  }, [API_BASE, buildHeaders]);

  // Listen for Notification Bell jump events
  useEffect(() => {
    const handler = (ev) => {
      const cid = ev?.detail?.caseId;
      if (cid) {
        setActiveSubTab("inbox");
        setStatusFilter("all");
        setSelectedCaseId(Number(cid));
      }
    };
    window.addEventListener("SELECT_QA_TRIAGE_CASE", handler);
    return () => window.removeEventListener("SELECT_QA_TRIAGE_CASE", handler);
  }, []);

  // Close drawer on Escape
  useEffect(() => {
    if (!filterDrawerOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setFilterDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filterDrawerOpen]);

  useEffect(() => {
    if (initialCaseId) {
      setActiveSubTab("inbox");
      setSelectedCaseId(Number(initialCaseId));
    }
  }, [initialCaseId]);

  useEffect(() => {
    fetchInbox();
  }, [fetchInbox]);

  useEffect(() => {
    fetchRadar();
  }, [fetchRadar]);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  useEffect(() => {
    fetchCaseDetail(selectedCaseId);
  }, [selectedCaseId, fetchCaseDetail]);

  // Real-time automatic background refresh (every 12s while tab is visible)
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      fetchInbox();
      fetchRadar();
    }, 12000);
    return () => clearInterval(timer);
  }, [fetchInbox, fetchRadar]);

  const jumpAudioTo = (sec) => {
    const el = audioRef.current;
    if (!el) return;
    try {
      el.currentTime = Math.max(0, Number(sec) || 0);
      el.play().catch(() => {});
    } catch (e) {}
  };

  const handleAction = async (actionType, extra = {}) => {
    if (!selectedCaseId || !canWrite) return;
    setActionBusy(actionType);
    try {
      const res = await fetch(`${API_BASE}/api/qa-triage/cases/${selectedCaseId}/action`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({
          action: actionType,
          note: coachingText,
          coaching_message: coachingText,
          supervisor_name: currentUser?.name || currentUser?.username || "Süpervizör",
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.detail || "İşlem gerçekleştirilemedi.", "error");
        return;
      }
      if (actionType === "reanalyze_ai") {
        showToast("AI derin analizi tamamlandı.");
        await fetchCaseDetail(selectedCaseId);
        await fetchInbox();
        await fetchRadar();
        return;
      }
      const msgMap = {
        coach: "Koçluk notu temsilciye iletildi ve vaka kapatıldı.",
        callback: "Acil müşteri kurtarma geri araması planlandı.",
        false_positive: "Yanlış alarm olarak işaretlendi.",
        dismiss: "Vaka kapatıldı.",
      };
      showToast(msgMap[actionType] || "Vaka güncellendi.");
      setCallbackPopoverOpen(false);

      const currentIdx = inboxItems.findIndex((x) => x.id === selectedCaseId);
      const nextItem = inboxItems[currentIdx + 1] || inboxItems[currentIdx - 1] || null;
      await fetchInbox();
      await fetchRadar();
      if (nextItem && nextItem.id !== selectedCaseId) {
        setSelectedCaseId(nextItem.id);
      }
    } catch (e) {
      showToast("Sunucu iletişim hatası.", "error");
    } finally {
      setActionBusy("");
    }
  };

  const handleSaveConfig = async () => {
    if (!config || !canWrite) return;
    setSavingConfig(true);
    try {
      const res = await fetch(`${API_BASE}/api/qa-triage/config`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(config),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.config) setConfig(data.config);
        showToast("Eleme hunisi ve ölçek ayarları kaydedildi.");
      } else {
        showToast("Ayarlar kaydedilemedi.", "error");
      }
    } catch (e) {
      showToast("Bağlantı hatası.", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const addKeywordItem = (field, rawVal, clearFn) => {
    const clean = (rawVal || "").trim().toLowerCase();
    if (!clean || !config) return;
    const list = Array.isArray(config[field]) ? config[field] : [];
    if (!list.includes(clean)) {
      setConfig({ ...config, [field]: [...list, clean] });
    }
    clearFn("");
  };

  const removeKeywordItem = (field, item) => {
    if (!config) return;
    const list = Array.isArray(config[field]) ? config[field] : [];
    setConfig({ ...config, [field]: list.filter((x) => x !== item) });
  };

  const resetAllFilters = () => {
    setHoursWindow(24);
    setStartDate("");
    setEndDate("");
    setSeverityFilter("all");
    setComplianceOnly(false);
    setRootCauseFilter("");
    setAgentFilter("");
    setSearchQuery("");
  };

  const digest = radarData?.digest || {};
  const spikes = radarData?.spikes || [];
  const agentOutliers = radarData?.agent_outliers || [];
  const topRootCauses = radarData?.top_root_causes || [];
  const pendingTotal = (inboxCounts.pending || 0) + (inboxCounts.in_review || 0);
  const activeCase = caseDetail?.case || null;

  const isCustomDateRange = Boolean(startDate || endDate);
  const activeRangeLabel = isCustomDateRange
    ? `${formatShortDate(startDate) || "..."} – ${formatShortDate(endDate) || "Bugün"}`
    : (QUICK_RANGES.find((r) => r.v === hoursWindow)?.label || "Son 24 Saat");

  const activeExtraFilterCount =
    (isCustomDateRange ? 1 : 0) +
    (severityFilter !== "all" ? 1 : 0) +
    (complianceOnly ? 1 : 0) +
    (rootCauseFilter ? 1 : 0) +
    (agentFilter ? 1 : 0);

  const riskBadgeCls = (score, compliance) => {
    if (compliance || score >= 85) return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40";
    if (score >= 65) return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/40";
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30";
  };

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-20 right-6 z-[190] px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 ${
            toast.tone === "error"
              ? "bg-rose-600 text-white border-rose-500"
              : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-700 dark:border-slate-200"
          }`}
        >
          {toast.tone === "error" ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} className="text-emerald-400 dark:text-emerald-600" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Clean Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${lightBg} ${borderLight} ${text}`}>
            <ShieldAlert size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                AI Kalite Triyaj & Anomali Merkezi
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Canlı
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Temiz çağrılar otomatik elenir; yalnızca kritik risk, KVKK ihlali ve ani konu sıçramaları gerçek zamanlı önünüze düşer.
            </p>
          </div>
        </div>

        {/* Single Right-Top Filter & Settings Trigger */}
        <div className="flex items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => {
              setDrawerTab("filters");
              setFilterDrawerOpen(true);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border shadow-sm ${
              activeExtraFilterCount > 0
                ? `${lightBg} ${text} ${borderLight}`
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            <Filter size={14} className={text} />
            <span>Filtre</span>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-700 pl-2">
              {activeRangeLabel}
            </span>
            {activeExtraFilterCount > 0 && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black text-white leading-none ${bg}`}>
                {activeExtraFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Clean 4-Card Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Otomatik Elenen (Temiz)</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">%{digest.tier1_clean_pct ?? 0}</span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {(digest.tier1_clean_count || 0).toLocaleString("tr-TR")} çağrı
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Toplam {(digest.total_calls_processed || 0).toLocaleString("tr-TR")} çağrı analiz edildi
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Bekleyen Kritik Vakalar</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{pendingTotal}</span>
            <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
              {inboxCounts.critical_pending || 0} Kritik · {inboxCounts.compliance_pending || 0} KVKK
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {inboxCounts.coached || 0} koçluk · {inboxCounts.callback_scheduled || 0} müşteri kurtarma
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">AI Doğruluk & Tasarruf</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">%{digest.precision_pct ?? 100}</span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">İsabet</span>
          </div>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
            {(digest.estimated_llm_calls_saved || 0).toLocaleString("tr-TR")} analiz tasarrufu (~${digest.estimated_cost_saved_usd || 0})
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Canlı Anomaliler</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{spikes.length}</span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Konu Sıçraması</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {agentOutliers.length} temsilci sapması takip ediliyor
          </p>
        </div>
      </div>

      {/* 2 Clean Main Tabs + Active Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          {[
            { id: "inbox", label: "Triyaj Kuyruğu", icon: ShieldAlert, badge: pendingTotal },
            { id: "radar", label: "Anomali & Kök Neden Radarı", icon: TrendingUp, badge: spikes.length },
            { id: "hybrid", label: "Manuel QA, İtiraz & Kalibrasyon", icon: Award, badge: 0 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isAct = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                  isAct
                    ? `${lightBg} ${text} ${borderLight} shadow-sm`
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white leading-none">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Drill-Down Chips */}
        {(rootCauseFilter || agentFilter || complianceOnly || severityFilter !== "all" || isCustomDateRange) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {rootCauseFilter && (
              <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 ${lightBg} ${borderLight} ${text}`}>
                Konu: {rootCauseFilter}
                <button type="button" onClick={() => setRootCauseFilter("")}><X size={12} /></button>
              </span>
            )}
            {agentFilter && (
              <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 ${lightBg} ${borderLight} ${text}`}>
                Temsilci: {agentFilter}
                <button type="button" onClick={() => setAgentFilter("")}><X size={12} /></button>
              </span>
            )}
            {complianceOnly && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 bg-rose-500/10 text-rose-600 border-rose-500/30">
                Sadece KVKK
                <button type="button" onClick={() => setComplianceOnly(false)}><X size={12} /></button>
              </span>
            )}
            {severityFilter !== "all" && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30">
                Önem: {severityFilter}
                <button type="button" onClick={() => setSeverityFilter("all")}><X size={12} /></button>
              </span>
            )}
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-[11px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-1.5"
            >
              Temizle
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: TRIAGE INBOX (SPLIT-VIEW WORKBENCH)                            */}
      {/* ===================================================================== */}
      {activeSubTab === "inbox" && (
        <div className="space-y-3.5">
          {/* Compact Status + Search Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "open", label: `Bekleyen (${pendingTotal})` },
                { id: "coached", label: `Koçluk (${inboxCounts.coached || 0})` },
                { id: "callback_scheduled", label: `Kurtarma (${inboxCounts.callback_scheduled || 0})` },
                { id: "false_positive", label: `Yanlış Alarm (${inboxCounts.false_positive || 0})` },
                { id: "all", label: `Tümü (${inboxCounts.total_triage || 0})` },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    statusFilter === st.id
                      ? `${bg} text-white`
                      : "bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Numara, temsilci veya alıntı ara..."
                className="pl-8 pr-3 py-1.5 w-60 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none"
              />
            </div>
          </div>

          {/* Equal-Height Resizable Split View */}
          <div
            ref={splitContainerRef}
            style={{ "--qa-left-w": `${leftPanePct}%` }}
            className={`flex flex-col xl:flex-row xl:items-stretch gap-4 xl:gap-0 xl:h-[calc(100vh-320px)] xl:min-h-[580px] xl:max-h-[820px] ${
              isResizingSplit ? "select-none cursor-col-resize" : ""
            }`}
          >
            {/* LEFT: Narrower Resizable Queue List */}
            <div className="w-full xl:w-[var(--qa-left-w)] xl:shrink-0 h-[520px] xl:h-full bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm flex flex-col">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
                  İncelenecek Vakalar ({inboxItems.length})
                </span>
                <span className="text-[10px] text-slate-400 font-semibold shrink-0 ml-2">En Yüksek Risk</span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {inboxItems.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <ShieldCheck size={32} className="mx-auto text-emerald-500/80" />
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Bekleyen kritik vaka bulunmuyor
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Yeni çağrılar tamamlandıkça gerçek zamanlı olarak değerlendirilip riskli olanlar otomatik buraya düşer.
                    </p>
                  </div>
                ) : (
                  inboxItems.map((item) => {
                    const isSel = item.id === selectedCaseId;
                    const stMeta = STATUS_META[item.status] || STATUS_META.pending;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedCaseId(item.id)}
                        className={`w-full text-left p-3.5 transition block border-l-4 ${
                          isSel
                            ? `${lightBg} ${border}`
                            : "border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${riskBadgeCls(item.final_risk_score, item.compliance_breach)}`}>
                              Risk {item.final_risk_score}
                            </span>
                            {item.compliance_breach && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-600 text-white">
                                KVKK
                              </span>
                            )}
                            {item.qa_score !== null && item.qa_score !== undefined && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                QA {item.qa_score}
                              </span>
                            )}
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${stMeta.cls}`}>
                            {stMeta.label}
                          </span>
                        </div>

                        <p className="text-xs font-extrabold text-slate-900 dark:text-white mt-2 truncate">
                          {item.root_cause_tag || "Kritik Çağrı Vakası"}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{item.caller_number || "Bilinmiyor"}</span>
                          <span>• {item.agent_name || "Yapay Zeka / Kuyruk"}</span>
                          <span>• {formatSec(item.call_duration)}</span>
                        </div>

                        {item.evidence_quote && (
                          <p className="mt-1.5 text-[11px] italic text-slate-600 dark:text-slate-400 line-clamp-2 bg-slate-100/70 dark:bg-slate-800/70 rounded-lg px-2.5 py-1.5">
                            &ldquo;{item.evidence_quote}&rdquo;
                          </p>
                        )}

                        <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400">
                          <span>{formatDateTime(item.call_started_at || item.created_at)}</span>
                          <span className={`font-bold flex items-center gap-0.5 ${isSel ? text : ""}`}>
                            İncele <ChevronRight size={12} />
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* INTERACTIVE DRAGGABLE RESIZE HANDLE */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Liste genişliğini ayarla"
              title="Sürükleyerek liste genişliğini ayarlayın (Çift tıklama: varsayılana dön)"
              onPointerDown={handleSplitPointerDown}
              onDoubleClick={() => {
                setLeftPanePct(31);
                try {
                  localStorage.setItem("nornia_qa_triage_split_pct", "31");
                } catch (e) {}
              }}
              className="hidden xl:flex w-3.5 shrink-0 items-center justify-center cursor-col-resize group select-none"
            >
              <div
                className={`w-1 rounded-full transition-all duration-150 ${
                  isResizingSplit
                    ? `h-24 ${bg}`
                    : "h-12 bg-slate-300/80 dark:bg-slate-700/80 group-hover:h-20 group-hover:bg-primary"
                }`}
              />
            </div>

            {/* RIGHT: Equal-Height Decision Workbench */}
            <div className="flex-1 min-w-0 xl:h-full bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden flex flex-col">
              {!activeCase ? (
                <div className="flex-1 flex flex-col items-center justify-center p-14 text-center text-slate-400 space-y-2">
                  <FileText size={30} className="mx-auto opacity-50" />
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                    İncelemek için soldaki listeden bir vaka seçin
                  </p>
                  <p className="text-xs">
                    Ses kaydı doğrudan ihlal saniyesine atlar; tek tıkla koçluk veya geri arama aksiyonu alabilirsiniz.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col flex-1 min-h-0">
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${riskBadgeCls(activeCase.final_risk_score, activeCase.compliance_breach)}`}>
                            Risk: {activeCase.final_risk_score}/100
                          </span>
                          {activeCase.qa_score !== null && activeCase.qa_score !== undefined && (
                            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                              QA: {activeCase.qa_score}/100
                            </span>
                          )}
                          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400">
                            Kayıp Riski: %{activeCase.churn_risk || 0}
                          </span>
                          {activeCase.compliance_breach && (
                            <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-rose-600 text-white">
                              KVKK / MEVZUAT
                            </span>
                          )}
                        </div>
                        <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-2">
                          {activeCase.root_cause_tag || "Kritik Kalite Vakası"} — {activeCase.caller_number}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Temsilci: <strong className="text-slate-700 dark:text-slate-200">{activeCase.agent_name || "Bilinmiyor"}</strong>
                          {activeCase.agent_ext ? ` (${activeCase.agent_ext})` : ""}
                          {" · "}Süre: <strong>{formatSec(activeCase.call_duration)}</strong>
                          {" · "}Tarih: <strong>{formatDateTime(activeCase.call_started_at)}</strong>
                        </p>
                      </div>

                      {canWrite && (
                        <button
                          type="button"
                          disabled={actionBusy === "reanalyze_ai"}
                          onClick={() => handleAction("reanalyze_ai")}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition flex items-center gap-1.5"
                        >
                          <Sparkles size={13} className={text} />
                          {actionBusy === "reanalyze_ai" ? "Analiz Ediliyor..." : "AI Derin Analiz"}
                        </button>
                      )}
                    </div>

                    {/* Audio Jump Player */}
                    <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                      {caseDetail?.recording_url ? (
                        <>
                          <audio
                            ref={audioRef}
                            controls
                            src={
                              caseDetail.recording_url.startsWith("http")
                                ? caseDetail.recording_url
                                : `${API_BASE}${caseDetail.recording_url}`
                            }
                            className="h-9 flex-1 min-w-0"
                          />
                          <button
                            type="button"
                            onClick={() => jumpAudioTo(activeCase.evidence_offset_sec || 0)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold text-white shrink-0 flex items-center gap-1.5 ${bg} ${hover}`}
                          >
                            <Play size={13} />
                            Olay Anına Atla ({formatSec(activeCase.evidence_offset_sec || 0)})
                          </button>
                        </>
                      ) : (
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <Volume2 size={14} />
                          Ses kaydı bulunamadı — transkript ve AI delilleri üzerinden değerlendirebilirsiniz.
                        </div>
                      )}
                    </div>

                    {/* Attached Screen Captures (Screenshots & Videos) */}
                    {caseScreenCaptures.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Ekran Görüntüleri &amp; Video Kayıtları ({caseScreenCaptures.length})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {caseScreenCaptures.map((cap) => (
                            <div
                              key={cap.id}
                              className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900"
                            >
                              <div className="aspect-video flex items-center justify-center">
                                {cap.capture_type === "video" ? (
                                  <video controls src={`${API_BASE}${cap.media_url}`} className="w-full h-full object-contain" />
                                ) : (
                                  <a href={`${API_BASE}${cap.media_url}`} target="_blank" rel="noreferrer" className="w-full h-full block">
                                    <img src={`${API_BASE}${cap.media_url}`} alt="Ekran Kaydı" className="w-full h-full object-cover" />
                                  </a>
                                )}
                              </div>
                              <div className="px-2 py-1 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-500 flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  {cap.capture_type === "video" ? <Film size={10} /> : <ImageIcon size={10} />}
                                  {cap.source === "auto" ? "Otomatik" : "Manuel"}
                                </span>
                                <span>{(cap.file_size_bytes / 1024).toFixed(0)} KB</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeCase.compliance_breach && activeCase.compliance_reason && (
                      <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-start gap-2">
                        <ShieldAlert size={15} className="shrink-0 mt-0.5 text-rose-500" />
                        <span>{activeCase.compliance_reason}</span>
                      </div>
                    )}

                    {/* Risk Flags + Summary */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Tespit Edilen Risk Sinyalleri
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(activeCase.risk_flags || []).length > 0 ? (
                            activeCase.risk_flags.map((fl, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                              >
                                {fl.label} <span className="text-rose-500">+{fl.weight}</span>
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">AI değerlendirmesi ile bayraklandı.</span>
                          )}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          AI Çağrı Özeti
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {activeCase.ai_summary || "Özet henüz oluşturulmadı."}
                        </p>
                        {activeCase.evidence_quote && (
                          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-lg px-2.5 py-1.5 mt-1">
                            Delil ({formatSec(activeCase.evidence_offset_sec)}): &ldquo;{activeCase.evidence_quote}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    {Array.isArray(activeCase.qa_breakdown) && activeCase.qa_breakdown.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Kalite Kriterleri
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeCase.qa_breakdown.map((br, i) => (
                            <div
                              key={i}
                              className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 font-bold">
                                <span className="text-slate-800 dark:text-slate-100 truncate">{br.question}</span>
                                <span className={br.satisfied ? "text-emerald-600" : "text-rose-600"}>
                                  {br.satisfied ? "Uygun" : `-${br.penalty}p`}
                                </span>
                              </div>
                              {br.reason && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{br.reason}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Highlighted Transcript */}
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        Görüşme Transkripti ({(caseDetail?.transcript || []).length})
                      </span>
                      <span className="text-[10px] text-slate-400">Satıra tıklayarak o saniyeye atlayın</span>
                    </div>

                    <div className="space-y-1.5 pr-1">
                      {loadingDetail ? (
                        <p className="text-xs text-slate-400 py-4 text-center">Yükleniyor...</p>
                      ) : (caseDetail?.transcript || []).length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">Transkript kaydı bulunmuyor.</p>
                      ) : (
                        caseDetail.transcript.map((tr) => {
                          const isCust = tr.speaker === "customer";
                          return (
                            <div
                              key={tr.id}
                              onClick={() => jumpAudioTo(tr.offset_sec)}
                              className={`p-2.5 rounded-xl text-xs cursor-pointer transition border ${
                                tr.is_flagged
                                  ? "bg-rose-500/10 border-rose-500/40 text-slate-900 dark:text-white"
                                  : isCust
                                  ? "bg-slate-50 dark:bg-slate-800/50 border-slate-200/60 dark:border-slate-800 text-slate-700 dark:text-slate-200"
                                  : "bg-white dark:bg-slate-900 border-slate-200/50 dark:border-slate-800/70 text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-0.5">
                                <span className={`text-[10px] font-black uppercase ${isCust ? "text-amber-600 dark:text-amber-400" : text}`}>
                                  {isCust ? "Müşteri" : tr.speaker === "human" ? "Temsilci" : "Yapay Zeka"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {tr.matched_keywords?.map((kw) => (
                                    <span key={kw} className="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-500 text-white">
                                      {kw}
                                    </span>
                                  ))}
                                  <span className="font-mono text-[10px] text-slate-400">{formatSec(tr.offset_sec)}</span>
                                </div>
                              </div>
                              <p className="leading-relaxed">{tr.text}</p>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                  </div>

                  {/* Sticky Bottom Action Bar (Always aligned flush with bottom of left pane) */}
                  <div className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                    <div>
                      <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 block mb-1.5">
                        Koçluk / Karar Notu
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canWrite}
                        value={coachingText}
                        onChange={(e) => setCoachingText(e.target.value)}
                        placeholder="Temsilciye iletilecek koçluk notunu düzenleyebilirsiniz..."
                        className="w-full rounded-xl p-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                    </div>

                    {callbackPopoverOpen && (
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-200">Ne zaman aransın?</span>
                          {[15, 30, 60, 180].map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setCallbackMinutes(m)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                callbackMinutes === m
                                  ? `${bg} text-white border-transparent`
                                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {m < 60 ? `+${m} dk` : `+${m / 60} Saat`}
                            </button>
                          ))}
                          <label className="flex items-center gap-1.5 ml-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={callbackTeamPool}
                              onChange={(e) => setCallbackTeamPool(e.target.checked)}
                            />
                            Ekip Havuzuna Ata
                          </label>
                        </div>
                        <button
                          type="button"
                          disabled={actionBusy === "callback"}
                          onClick={() =>
                            handleAction("callback", {
                              callback_minutes_from_now: callbackMinutes,
                              callback_assign_team: callbackTeamPool,
                              callback_priority: "urgent",
                            })
                          }
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white ${bg} ${hover}`}
                        >
                          {actionBusy === "callback" ? "Planlanıyor..." : "Onayla"}
                        </button>
                      </div>
                    )}

                    {canWrite ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!!actionBusy}
                          onClick={() => handleAction("coach")}
                          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 shadow-sm disabled:opacity-50 ${bg} ${hover}`}
                        >
                          <Send size={14} />
                          {actionBusy === "coach" ? "Gönderiliyor..." : "Onayla & Koçluk Gönder"}
                        </button>

                        <button
                          type="button"
                          disabled={!!actionBusy}
                          onClick={() => setCallbackPopoverOpen((v) => !v)}
                          className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <PhoneCall size={14} />
                          Müşteriyi Kurtar (Geri Ara)
                        </button>

                        <button
                          type="button"
                          disabled={!!actionBusy}
                          onClick={() => handleAction("false_positive")}
                          className="px-3.5 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <XCircle size={14} />
                          Yanlış Alarm
                        </button>

                        <button
                          type="button"
                          disabled={!!actionBusy}
                          onClick={() => handleAction("dismiss")}
                          className="px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition ml-auto flex items-center gap-1"
                        >
                          Kapat <ArrowRight size={13} />
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">Salt okunur görünüm.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeSubTab === "hybrid" && (
        <QAHybridCalibrationPanel
          apiBase={API_BASE}
          buildHeaders={buildHeaders}
          currentUser={currentUser}
          canWrite={canWrite}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ANOMALY & ROOT CAUSE RADAR                                     */}
      {/* ===================================================================== */}
      {activeSubTab === "radar" && (
        <div className="space-y-5">
          {/* Executive Summary Banner */}
          <div className={`rounded-2xl p-5 border ${lightBg} ${borderLight} space-y-1.5`}>
            <div className="flex items-center gap-2">
              <Award size={17} className={text} />
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Dönem Özeti ({activeRangeLabel})
              </h2>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {digest.summary_text || "Özet hazırlanıyor..."}
            </p>
          </div>

          {/* Live Topic Spikes */}
          <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame size={17} className="text-rose-500" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Ani Konu Sıçramaları
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-semibold">
                Son {config?.spike_window_minutes || 60} dk vs geçmiş ortalama
              </span>
            </div>

            {spikes.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                Şu anda olağandışı bir konu patlaması tespit edilmedi.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {spikes.map((sp) => (
                  <div
                    key={sp.id}
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      sp.severity === "critical"
                        ? "bg-rose-500/5 border-rose-500/40"
                        : "bg-amber-500/5 border-amber-500/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black text-white ${sp.severity === "critical" ? "bg-rose-600" : "bg-amber-600"}`}>
                          {sp.multiplier}x SIÇRAMA
                        </span>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1.5">
                          {sp.root_cause_tag}
                        </h4>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-black text-rose-600 dark:text-rose-400">{sp.recent_count} çağrı</p>
                        <p className="text-[10px] text-slate-500">Beklenen: ~{sp.baseline_expected}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 rounded-lg p-2.5 border border-slate-200/60 dark:border-slate-800">
                      <strong>Öneri:</strong> {sp.recommended_action}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRootCauseFilter(sp.root_cause_tag);
                          setStatusFilter("all");
                          setActiveSubTab("inbox");
                        }}
                        className={`text-xs font-bold flex items-center gap-1 ${text} hover:underline`}
                      >
                        Bu konudaki vakaları aç <ArrowRight size={13} />
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() =>
                            setSpikeBroadcastPrefill({
                              title: `Kriz Uyarısı: ${sp.root_cause_tag}`,
                              message: `${sp.root_cause_tag} çağrılarında son ${sp.window_minutes} dk içinde ${sp.multiplier}x artış tespit edildi (${sp.recent_count} çağrı). ${sp.recommended_action}`,
                              severity: sp.severity === "critical" ? "critical" : "warning",
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 ${bg} ${hover}`}
                        >
                          <Megaphone size={12} />
                          Ekibe Duyuru Gönder
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Agent Outlier Radar */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users size={17} className={text} />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Temsilci Sapma Radarı</h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Ekip Risk Ort: {radarData?.team_baselines?.avg_risk ?? 0} · Kısa Kapatma: %{radarData?.team_baselines?.short_call_pct ?? 0}
                </span>
              </div>

              {agentOutliers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Seçili dönemde ortalamadan belirgin sapma gösteren temsilci yok.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[10px] uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-2 pr-3">Temsilci</th>
                        <th className="py-2 px-2">Çağrı</th>
                        <th className="py-2 px-2">Risk Ort.</th>
                        <th className="py-2 px-2">Kısa Kapatma</th>
                        <th className="py-2 px-2">Sapma Nedeni</th>
                        <th className="py-2 pl-2 text-right">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {agentOutliers.map((ag) => (
                        <tr key={ag.agent_name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 pr-3 font-bold text-slate-800 dark:text-slate-100">
                            {ag.agent_name}
                            {ag.agent_ext ? <span className="text-[10px] text-slate-400 ml-1">({ag.agent_ext})</span> : null}
                          </td>
                          <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">{ag.total_calls}</td>
                          <td className="py-2.5 px-2 font-black text-rose-600 dark:text-rose-400">{ag.avg_risk}</td>
                          <td className="py-2.5 px-2 text-slate-700 dark:text-slate-300">%{ag.short_call_pct}</td>
                          <td className="py-2.5 px-2">
                            <div className="flex flex-wrap gap-1">
                              {ag.reasons.slice(0, 2).map((r, i) => (
                                <span key={i} className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-bold">
                                  {r}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setAgentFilter(ag.agent_name);
                                setStatusFilter("all");
                                setActiveSubTab("inbox");
                              }}
                              className={`text-[11px] font-bold ${text} hover:underline`}
                            >
                              Vakalar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Top Root Causes */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2">
                <Activity size={17} className={text} />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">En Sık Kök Nedenler</h3>
              </div>
              {topRootCauses.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">Henüz kök neden verisi oluşmadı.</p>
              ) : (
                <div className="space-y-3">
                  {topRootCauses.map((rc) => (
                    <div key={rc.tag} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setRootCauseFilter(rc.tag);
                            setStatusFilter("all");
                            setActiveSubTab("inbox");
                          }}
                          className="font-bold text-slate-800 dark:text-slate-100 hover:underline text-left truncate"
                        >
                          {rc.tag}
                        </button>
                        <span className="text-[11px] font-bold text-slate-500 shrink-0 ml-2">
                          {rc.count} (%{rc.share_pct}) · Risk {rc.avg_risk}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${rc.avg_risk >= 70 ? "bg-rose-500" : bg}`}
                          style={{ width: `${Math.max(4, Math.min(100, rc.share_pct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* CENTERED MODAL POPUP: FİLTRE, TARİH & ELEME HUNİSİ AYARLARI           */}
      {/* ===================================================================== */}
      {filterDrawerOpen && (
        <div
          onClick={() => setFilterDrawerOpen(false)}
          className="fixed inset-0 z-[170] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
          >
            {/* Popup Header */}
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Filter size={17} className={text} />
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Detaylı Filtre & Huni Ayarları
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Drawer Inner Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerTab("filters")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                  drawerTab === "filters"
                    ? `${lightBg} ${text} ${borderLight}`
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent"
                }`}
              >
                <Calendar size={14} />
                Zaman & Vaka Filtresi
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab("rules")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                  drawerTab === "rules"
                    ? `${lightBg} ${text} ${borderLight}`
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent"
                }`}
              >
                <Sliders size={14} />
                Eleme Hunisi & Ölçek Ayarları
              </button>
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {drawerTab === "filters" && (
                <>
                  {/* Quick Time Presets */}
                  <div className="space-y-2">
                    <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      Hızlı Zaman Aralığı
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {QUICK_RANGES.map((opt) => {
                        const isSel = !isCustomDateRange && hoursWindow === opt.v;
                        return (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => {
                              setStartDate("");
                              setEndDate("");
                              setHoursWindow(opt.v);
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                              isSel
                                ? `${bg} text-white border-transparent shadow-sm`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            {opt.label.replace("Son ", "")}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Date Range Picker */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        Özel Tarih Aralığı Seçimi
                      </label>
                      {isCustomDateRange && (
                        <button
                          type="button"
                          onClick={() => {
                            setStartDate("");
                            setEndDate("");
                          }}
                          className="text-[11px] font-bold text-rose-500 hover:underline"
                        >
                          Tarihi Temizle
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                          Başlangıç Tarihi
                        </span>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                          Bitiş Tarihi
                        </span>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Severity & KVKK Filters */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                        Önem Düzeyi
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          { id: "all", label: "Tümü" },
                          { id: "critical", label: "Kritik" },
                          { id: "high", label: "Yüksek" },
                          { id: "medium", label: "Orta" },
                        ].map((sv) => (
                          <button
                            key={sv.id}
                            type="button"
                            onClick={() => setSeverityFilter(sv.id)}
                            className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition ${
                              severityFilter === sv.id
                                ? `${bg} text-white border-transparent`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {sv.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 cursor-pointer">
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Sadece KVKK / Mevzuat İhlalleri
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Kart paylaşımı, zorunlu ifade eksikliği ve yasal tehdit vakalarını ayırır.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={complianceOnly}
                        onChange={(e) => setComplianceOnly(e.target.checked)}
                        className="h-4 w-4"
                      />
                    </label>
                  </div>
                </>
              )}

              {drawerTab === "rules" && config && (
                <div className="space-y-5">
                  {/* Toggles */}
                  <div className="space-y-2.5">
                    {[
                      { key: "enabled", title: "Otomatik Kalite Triyaj Aktif", desc: "Biten her çağrıyı gerçek zamanlı analiz eder." },
                      { key: "tier1_fast_filter_enabled", title: "Sıfır Maliyetli Hızlı Ön Eleme", desc: "Temiz çağrıları AI maliyeti oluşturmadan eler." },
                      { key: "unified_single_pass_llm", title: "Tek Geçişli Birleşik AI Analiz", desc: "Özet, duygu, QA ve KVKK analizini tek seferde yapar." },
                      { key: "auto_coach_medium_enabled", title: "Otomatik Temsilci Mikro-Koçluğu", desc: "Orta/düşük hataları süpervizörü meşgul etmeden temsilciye iletir." },
                    ].map((t) => (
                      <label
                        key={t.key}
                        className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{t.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={Boolean(config[t.key])}
                          onChange={(e) => setConfig({ ...config, [t.key]: e.target.checked })}
                          className="mt-1 h-4 w-4"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Numeric Thresholds */}
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {[
                      { key: "tier2_ai_threshold", label: "AI İnceleme Eşiği (Risk ≥)", min: 0, max: 100 },
                      { key: "tier3_triage_threshold", label: "Triyaj Kuyruk Eşiği (Risk ≥)", min: 10, max: 100 },
                      { key: "tier3_qa_threshold", label: "Düşük QA Eşiği (QA ≤)", min: 0, max: 100 },
                      { key: "critical_alert_threshold", label: "Canlı Zil Alarm Eşiği (Risk ≥)", min: 50, max: 100 },
                      { key: "calibration_sample_rate_pct", label: "Kalibrasyon Örnekleme (%)", min: 0, max: 100, step: 0.5 },
                      { key: "short_call_avoidance_sec", label: "Kapat-Kaç Süre Eşiği (sn)", min: 3, max: 120 },
                      { key: "repeat_caller_min_count", label: "Tekrar Arama Eşiği (Adet)", min: 2, max: 20 },
                      { key: "llm_rate_limit_per_min", label: "AI Hız Limiti (Çağrı/Dk)", min: 10, max: 10000 },
                      { key: "spike_window_minutes", label: "Sıçrama Penceresi (Dk)", min: 10, max: 360 },
                      { key: "spike_multiplier_threshold", label: "Sıçrama Çarpanı (x)", min: 1.5, max: 20, step: 0.5 },
                      { key: "spike_min_volume", label: "Min. Sıçrama Hacmi", min: 2, max: 500 },
                      { key: "worker_concurrency", label: "Paralel İşçi Sayısı", min: 1, max: 32 },
                    ].map((f) => (
                      <div key={f.key} className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">{f.label}</label>
                        <input
                          type="number"
                          disabled={!canWrite}
                          min={f.min}
                          max={f.max}
                          step={f.step || 1}
                          value={config[f.key] ?? ""}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              [f.key]: f.step ? parseFloat(e.target.value || "0") : parseInt(e.target.value || "0", 10),
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Keyword & Required Phrase Lists */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {[
                      {
                        field: "critical_keywords",
                        title: "Kritik Risk / Yasal Kelimeler",
                        val: newCritKw,
                        setVal: setNewCritKw,
                        placeholder: "Örn: cimer, savcılık, iptal...",
                        pillCls: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30",
                      },
                      {
                        field: "warning_keywords",
                        title: "Uyarı / Şikayet Kelimeleri",
                        val: newWarnKw,
                        setVal: setNewWarnKw,
                        placeholder: "Örn: çözülmedi, 3d secure...",
                        pillCls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
                      },
                      {
                        field: "required_opening_phrases",
                        title: "Zorunlu Açılış / KVKK İfadeleri",
                        val: newReqPhrase,
                        setVal: setNewReqPhrase,
                        placeholder: "Örn: kayıt altına alınmaktadır",
                        pillCls: `${lightBg} ${lightText} ${borderLight}`,
                      },
                    ].map((grp) => (
                      <div key={grp.field} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2">
                        <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{grp.title}</p>
                        {canWrite && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={grp.val}
                              onChange={(e) => grp.setVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addKeywordItem(grp.field, grp.val, grp.setVal);
                                }
                              }}
                              placeholder={grp.placeholder}
                              className="flex-1 px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => addKeywordItem(grp.field, grp.val, grp.setVal)}
                              title="İfade Ekle"
                              className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white ${bg} ${hover}`}
                            >
                              <Plus size={16} />
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {(config[grp.field] || []).map((kw) => (
                            <span key={kw} className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 ${grp.pillCls}`}>
                              {kw}
                              {canWrite && (
                                <button type="button" onClick={() => removeKeywordItem(grp.field, kw)}>
                                  <X size={11} />
                                </button>
                              )}
                            </span>
                          ))}
                          {(config[grp.field] || []).length === 0 && (
                            <span className="text-[11px] text-slate-400">Tanımlı ifade yok (opsiyonel).</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/40">
              {drawerTab === "filters" ? (
                <>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                  >
                    Sıfırla
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterDrawerOpen(false)}
                    className={`px-5 py-2 rounded-xl text-xs font-extrabold text-white transition ${bg} ${hover}`}
                  >
                    Uygula
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setFilterDrawerOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                  >
                    Kapat
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={handleSaveConfig}
                      className={`px-5 py-2 rounded-xl text-xs font-extrabold text-white transition ${bg} ${hover} disabled:opacity-50`}
                    >
                      {savingConfig ? "Kaydediliyor..." : "Ayarları Kaydet"}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <SupervisorBroadcastModal
        isOpen={Boolean(spikeBroadcastPrefill)}
        onClose={() => setSpikeBroadcastPrefill(null)}
        backendHost={backendHost}
        currentUser={currentUser}
        prefill={spikeBroadcastPrefill}
      />
    </div>
  );
}
