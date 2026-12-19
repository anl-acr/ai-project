import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Activity,
  X,
  Play,
  Pause,
  RotateCcw,
  RefreshCw,
  PhoneCall,
  PhoneOutgoing,
  PhoneMissed,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Voicemail,
  Search,
  Download,
  Minus,
  Plus,
  Volume2,
  Gauge,
  AlertTriangle,
  Radio
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import StudioAudioPlayerModal from "../common/StudioAudioPlayerModal";
import * as XLSX from "../../utils/excelHelper";

function formatSec(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function getCategoryBadge(cat, rawStatus) {
  switch (cat) {
    case "answered":
      return { label: "Ulaşıldı", cls: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60" };
    case "dialing":
      return { label: rawStatus === "InCall" ? "Konuşuyor" : "Çalıyor", cls: "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60 animate-pulse" };
    case "pending":
      return { label: "Bekliyor", cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700" };
    case "retry":
      return { label: "Yeniden Dene", cls: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60" };
    case "no_answer":
      return { label: "Cevapsız", cls: "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60" };
    case "busy":
      return { label: "Meşgul", cls: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60" };
    case "voicemail":
      return { label: "Telesekreter (AMD)", cls: "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60" };
    case "dnc":
      return { label: "Kara Liste (DNC)", cls: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60" };
    default:
      return { label: rawStatus || "Başarısız", cls: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60" };
  }
}

export default function DialerCampaignDashboardModal({
  campaignId,
  backendHost = "localhost:8000",
  onClose,
  onCampaignChanged
}) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [liveRefresh, setLiveRefresh] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [audioTarget, setAudioTarget] = useState(null);

  const fetchLive = useCallback(async (silent = false) => {
    if (!campaignId) return;
    if (!silent) setLoading(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${encodeURIComponent(campaignId)}/live-dashboard`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.detail || "Kampanya canlı verisi alınamadı.");
      } else {
        const json = await res.json();
        setData(json);
        setError("");
      }
    } catch (e) {
      setError("Sunucuya bağlanılamadı.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [API_BASE, campaignId]);

  useEffect(() => {
    fetchLive(false);
  }, [fetchLive]);

  useEffect(() => {
    if (!liveRefresh || !campaignId) return;
    const iv = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchLive(true);
      }
    }, 2500);
    return () => clearInterval(iv);
  }, [liveRefresh, campaignId, fetchLive]);

  const handleControl = async (action) => {
    setBusyAction(action);
    setActionNotice("");
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${encodeURIComponent(campaignId)}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.detail || "Kampanya işlemi başarısız.");
      } else {
        setActionNotice(action === "start" ? "Kampanya başlatıldı." : action === "pause" ? "Kampanya duraklatıldı." : "Kampanya sıfırlandı.");
        setTimeout(() => setActionNotice(""), 3000);
        await fetchLive(true);
        if (onCampaignChanged) onCampaignChanged();
      }
    } catch {
      setError("İşlem sırasında bağlantı hatası oluştu.");
    } finally {
      setBusyAction("");
    }
  };

  const handlePacingChange = async (delta) => {
    const cur = Number(data?.campaign?.concurrent_calls || 1);
    const next = Math.max(1, cur + delta);
    setBusyAction("pacing");
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${encodeURIComponent(campaignId)}/pacing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ concurrent_calls: next })
      });
      if (res.ok) {
        await fetchLive(true);
        if (onCampaignChanged) onCampaignChanged();
      }
    } finally {
      setBusyAction("");
    }
  };

  const handleRetryFailed = async () => {
    setBusyAction("retry");
    setActionNotice("");
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${encodeURIComponent(campaignId)}/retry-failed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setActionNotice(json.message || "Ulaşılamayan kayıtlar yeniden sıraya alındı.");
        setTimeout(() => setActionNotice(""), 3500);
        await fetchLive(true);
        if (onCampaignChanged) onCampaignChanged();
      } else {
        setError(json.detail || "Yeniden deneme işlemi başarısız.");
      }
    } finally {
      setBusyAction("");
    }
  };

  const filteredRecords = useMemo(() => {
    const recs = data?.records || [];
    const q = searchQuery.trim().toLowerCase();
    return recs.filter((r) => {
      if (statusFilter !== "all") {
        if (statusFilter === "unreachable") {
          if (!["no_answer", "busy", "failed"].includes(r.category)) return false;
        } else if (r.category !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        String(r.phone || "").toLowerCase().includes(q) ||
        String(r.name || "").toLowerCase().includes(q) ||
        String(r.agent_name || "").toLowerCase().includes(q) ||
        String(r.disposition || "").toLowerCase().includes(q)
      );
    });
  }, [data, statusFilter, searchQuery]);

  const handleExportExcel = () => {
    const rows = filteredRecords.map((r, i) => ({
      "#": i + 1,
      "Müşteri Adı": r.name || "-",
      "Telefon": r.phone || "-",
      "Durum": getCategoryBadge(r.category, r.status).label,
      "Deneme": r.retries,
      "Konuşma Süresi (sn)": r.talk_duration || 0,
      "Temsilci / AI": r.agent_name || "-",
      "Sonuç Kodu": r.disposition || "-",
      "Son Arama": r.last_call || "-",
      "Not / Hata": r.error || ""
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Kampanya Detay");
    const safeName = String(data?.campaign?.name || "kampanya").replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.writeFile(wb, `nornia_dialer_${safeName}.xlsx`);
  };

  const camp = data?.campaign || {};
  const kpis = data?.kpis || {};
  const activeCalls = data?.active_calls || [];
  const breakdown = data?.status_breakdown || [];
  const totalLeads = Math.max(1, Number(kpis.total_leads || 0));
  const isRunning = camp.status === "running";
  const retryableCount =
    Number(kpis.no_answer_leads || 0) +
    Number(kpis.busy_leads || 0) +
    Number(kpis.voicemail_leads || 0) +
    Number(kpis.failed_leads || 0);

  return (
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`h-10 w-10 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
              <Activity size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black text-slate-900 dark:text-white truncate">
                  {camp.name || "Kampanya Canlı Panosu"}
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 border ${
                    isRunning
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                      : camp.status === "completed"
                      ? "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60"
                      : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? "bg-emerald-500 animate-pulse" : camp.status === "completed" ? "bg-sky-500" : "bg-amber-500"}`} />
                  {isRunning ? "ÇALIŞIYOR" : camp.status === "completed" ? "TAMAMLANDI" : "DURAKLATILDI"}
                </span>
                {camp.schedule_state && camp.schedule_state !== "active" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                    {camp.schedule_state === "outside_hours" ? `Mesai Saati Dışı (${camp.allowed_hours})` : "İzinli Gün Dışı"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                <span className="uppercase font-bold">{camp.dial_mode || "progressive"} Dialer</span>
                <span>•</span>
                <span>Hedef: <strong className="text-slate-700 dark:text-slate-200">{camp.route_destination_type}:{camp.route_destination || "-"}</strong></span>
                <span>•</span>
                <span>Saat: <strong className="font-mono">{data?.server_time_tr || "--:--:--"}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Live Pacing Adjuster */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
              <Gauge size={13} className="text-slate-400" />
              <span className="text-[10px] font-bold text-slate-500 uppercase">Kanal:</span>
              <button
                type="button"
                disabled={busyAction === "pacing" || (camp.concurrent_calls || 1) <= 1}
                onClick={() => handlePacingChange(-1)}
                className="h-5 w-5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Eşzamanlı Kanalı Azalt"
              >
                <Minus size={11} />
              </button>
              <span className="font-mono font-extrabold text-slate-800 dark:text-white min-w-[20px] text-center">
                {camp.concurrent_calls || 1}
              </span>
              <button
                type="button"
                disabled={busyAction === "pacing"}
                onClick={() => handlePacingChange(1)}
                className="h-5 w-5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Eşzamanlı Kanalı Artır"
              >
                <Plus size={11} />
              </button>
            </div>

            {/* Start / Pause */}
            {isRunning ? (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleControl("pause")}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
              >
                <Pause size={13} /> Duraklat
              </button>
            ) : (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleControl("start")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${bg} ${hover} text-white inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition`}
              >
                <Play size={13} /> Başlat
              </button>
            )}

            {/* Retry Failed */}
            {retryableCount > 0 && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleRetryFailed}
                title="Cevapsız, meşgul, telesekreter ve hatalı kayıtları yeniden arama kuyruğuna al"
                className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw size={13} /> Ulaşılamayanları Tekrar Dene ({retryableCount})
              </button>
            )}

            {/* Live Polling Toggle */}
            <button
              type="button"
              onClick={() => setLiveRefresh((v) => !v)}
              title={liveRefresh ? "Canlı yenilemeyi durdur (2.5 sn)" : "Canlı yenilemeyi başlat"}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                liveRefresh
                  ? `${lightBg} ${text} ${borderLight}`
                  : "border-slate-200 dark:border-slate-700 text-slate-500"
              }`}
            >
              <Radio size={13} className={liveRefresh ? "animate-pulse" : ""} />
              {liveRefresh ? "Canlı" : "Durgun"}
            </button>

            <button
              type="button"
              onClick={() => fetchLive(false)}
              title="Şimdi Yenile"
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer transition"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Alerts */}
        {(error || actionNotice) && (
          <div className="px-5 pt-3 shrink-0 space-y-2">
            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between">
                <span className="inline-flex items-center gap-2"><AlertTriangle size={14} /> {error}</span>
                <button type="button" onClick={() => setError("")} className="p-1"><X size={13} /></button>
              </div>
            )}
            {actionNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 size={14} /> {actionNotice}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col p-5 gap-4 overflow-hidden">
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 shrink-0">
            <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                <span>Anlık Aktif Arama</span>
                <PhoneCall size={13} className={text} />
              </div>
              <div className="mt-1.5 text-xl font-black text-slate-900 dark:text-white font-mono">
                {kpis.active_calls_count || 0} <span className="text-xs font-bold text-slate-400">/ {kpis.concurrent_limit || 1}</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Sistem Kanal: {data?.tenant_capacity?.used_concurrent_calls || 0}/{data?.tenant_capacity?.max_concurrent_calls || "-"}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                <span>İlerleme</span>
                <PhoneOutgoing size={13} className={text} />
              </div>
              <div className="mt-1.5 text-xl font-black text-slate-900 dark:text-white font-mono">
                %{kpis.penetration_pct || 0}
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full ${bg} rounded-full transition-all`} style={{ width: `${Math.min(100, kpis.penetration_pct || 0)}%` }} />
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {kpis.dialed_leads || 0} / {kpis.total_leads || 0} arandı
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                <span>Ulaşım (Hit Rate)</span>
                <CheckCircle2 size={13} className="text-emerald-500" />
              </div>
              <div className="mt-1.5 text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                %{kpis.hit_rate_pct || 0}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {kpis.answered_leads || 0} cevaplanan çağrı
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                <span>Bekleyen & Retry</span>
                <PhoneMissed size={13} className="text-amber-500" />
              </div>
              <div className="mt-1.5 text-xl font-black text-slate-900 dark:text-white font-mono">
                {(kpis.pending_leads || 0) + (kpis.retry_leads || 0)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Bekleyen: {kpis.pending_leads || 0} • Retry: {kpis.retry_leads || 0}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                <span>AMD & Kara Liste</span>
                <Voicemail size={13} className="text-violet-500" />
              </div>
              <div className="mt-1.5 text-xl font-black text-slate-900 dark:text-white font-mono">
                {(kpis.voicemail_leads || 0) + (kpis.dnc_leads || 0)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Telesekreter: {kpis.voicemail_leads || 0} • DNC: {kpis.dnc_leads || 0}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                <span>Hız & Tahmini Bitiş</span>
                <Clock size={13} className={text} />
              </div>
              <div className="mt-1.5 text-xl font-black text-slate-900 dark:text-white font-mono">
                {kpis.calls_per_min || 0} <span className="text-[11px] font-bold text-slate-400">/dk</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                ETA: {kpis.eta_minutes > 0 ? `~${Math.ceil(kpis.eta_minutes)} dk` : "-"} • Ort: {formatSec(kpis.avg_talk_sec)}
              </div>
            </div>
          </div>

          {/* 2-Column Live Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0 overflow-hidden">
            {/* Left 4 cols: Live Active Calls + Status Breakdown */}
            <div className="lg:col-span-4 flex flex-col gap-4 min-h-0 overflow-hidden">
              {/* Live Active Calls */}
              <div className="flex-1 min-h-0 flex flex-col border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-950/30">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between shrink-0">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${activeCalls.length > 0 ? "bg-emerald-500 animate-ping" : "bg-slate-300"}`} />
                    Şu An Devam Eden Aramalar
                  </span>
                  <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${lightBg} ${text}`}>
                    {activeCalls.length} Aktif
                  </span>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                  {activeCalls.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-8 text-slate-400 text-xs">
                      <PhoneCall size={22} className="mb-2 opacity-40" />
                      <p className="font-semibold">Şu an aktif çağrı yok</p>
                      <p className="text-[10px] mt-0.5">Kampanya çalıştığında çalan ve konuşulan aramalar anlık burada görünür.</p>
                    </div>
                  ) : (
                    activeCalls.map((ac) => (
                      <div key={ac.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shadow-2xs">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {ac.name || ac.phone}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">{ac.phone}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                            Hedef: {ac.agent_name} • Deneme #{ac.retries}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            ac.raw_status === "InCall"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800 animate-pulse"
                          }`}>
                            {ac.status}
                          </span>
                          <div className="text-xs font-mono font-extrabold text-slate-700 dark:text-slate-200 mt-1">
                            {formatSec(ac.duration_sec)}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Outcome Breakdown */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 bg-white dark:bg-slate-900 shrink-0">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                  Sonuç Dağılımı
                </h4>
                <div className="space-y-2">
                  {breakdown.filter((b) => b.count > 0 || ["answered", "pending", "no_answer"].includes(b.key)).map((b) => {
                    const pct = Math.round((b.count / totalLeads) * 100);
                    return (
                      <div key={b.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{b.label}</span>
                          <span className="font-mono font-bold text-slate-800 dark:text-white">
                            {b.count} <span className="text-slate-400 font-normal">(%{pct})</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              b.key === "answered"
                                ? "bg-emerald-500"
                                : b.key === "pending"
                                ? "bg-slate-400"
                                : b.key === "retry" || b.key === "busy"
                                ? "bg-amber-500"
                                : b.key === "voicemail"
                                ? "bg-violet-500"
                                : b.key === "dnc" || b.key === "failed"
                                ? "bg-rose-500"
                                : "bg-orange-500"
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 8 cols: Live Filterable Lead Table */}
            <div className="lg:col-span-8 flex flex-col min-h-0 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900">
              {/* Filter Bar */}
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/60 dark:bg-slate-950/40">
                <div className="flex items-center gap-1 flex-wrap">
                  {[
                    { key: "all", label: `Tümü (${kpis.total_leads || 0})` },
                    { key: "answered", label: `Ulaşıldı (${kpis.answered_leads || 0})` },
                    { key: "pending", label: `Bekliyor (${kpis.pending_leads || 0})` },
                    { key: "retry", label: `Retry (${kpis.retry_leads || 0})` },
                    { key: "unreachable", label: `Ulaşılamadı (${(kpis.no_answer_leads || 0) + (kpis.busy_leads || 0) + (kpis.failed_leads || 0)})` },
                    { key: "voicemail", label: `AMD (${kpis.voicemail_leads || 0})` },
                    { key: "dnc", label: `DNC (${kpis.dnc_leads || 0})` }
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                        statusFilter === tab.key
                          ? `${bg} text-white shadow-xs`
                          : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={12} className="absolute left-2.5 top-2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Numara veya kişi ara..."
                      className={`pl-7 pr-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} w-44`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    title="Filtrelenen Listeyi Excel Olarak İndir"
                    className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download size={12} /> Excel
                  </button>
                </div>
              </div>

              {/* Lead Rows */}
              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Müşteri / Numara</th>
                      <th className="py-2.5 px-3">Durum</th>
                      <th className="py-2.5 px-3 text-center">Deneme</th>
                      <th className="py-2.5 px-3">Temsilci / AI</th>
                      <th className="py-2.5 px-3">Süre</th>
                      <th className="py-2.5 px-3">Son Arama</th>
                      <th className="py-2.5 px-3 text-right">Kayıt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                          Bu filtrede kayıt bulunmuyor.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.slice(0, 300).map((r) => {
                        const badge = getCategoryBadge(r.category, r.status);
                        return (
                          <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-800 dark:text-white">{r.name || "-"}</div>
                              <div className="text-[11px] font-mono text-slate-500">{r.phone}</div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                                {badge.label}
                              </span>
                              {r.disposition && r.disposition !== "-" && (
                                <div className="text-[10px] text-slate-500 mt-0.5">{r.disposition}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                              {r.retries}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                              {r.agent_name}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-slate-700 dark:text-slate-200">
                              {r.talk_duration > 0 ? formatSec(r.talk_duration) : "-"}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                              {r.last_call}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {r.recording_path ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAudioTarget({
                                      src: r.recording_path.startsWith("http") ? r.recording_path : `${API_BASE}${r.recording_path}`,
                                      title: `${r.name || r.phone} (${camp.name || "Dialer"})`,
                                      subtitle: `${r.phone} • ${r.last_call}`,
                                      durationSeconds: r.talk_duration || 0
                                    })
                                  }
                                  className={`h-7 w-7 rounded-lg ${lightBg} ${text} hover:opacity-90 inline-flex items-center justify-center cursor-pointer`}
                                  title="Ses Kaydını Dinle"
                                >
                                  <Volume2 size={13} />
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-300 dark:text-slate-600">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {audioTarget && (
        <StudioAudioPlayerModal
          open={true}
          onClose={() => setAudioTarget(null)}
          src={audioTarget.src}
          title={audioTarget.title}
          subtitle={audioTarget.subtitle}
          initialDuration={audioTarget.durationSeconds}
        />
      )}
    </div>
  );
}
