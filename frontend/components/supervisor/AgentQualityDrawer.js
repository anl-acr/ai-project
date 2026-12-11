import React, { useEffect, useState, useCallback } from "react";
import {
  Activity,
  Coffee,
  Headphones,
  LogOut,
  Mic,
  Monitor,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  RefreshCw,
  Shield,
  Shuffle,
  X,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import DualLegCallQualityCard, { QualityGradeBadge } from "../common/DualLegCallQualityCard";

function formatShortDate(iso) {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

export default function AgentQualityDrawer({
  isOpen,
  agent,
  agentState = {},
  backendHost = "localhost:8000",
  breaks = [],
  isSupervisor = false,
  monitorPerms = {},
  onClose,
  onTriggerMonitor,
  onSupervisorAction,
  onOpenRebalance,
  onOpenWatchScreen,
}) {
  const { bg, hover, text, border, lightBg, lightText, borderLight } = useTheme();
  const [activeTab, setActiveTab] = useState("phone"); // "phone" | "manage"
  const [loading, setLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const ext = String(agent?.extension || "").trim();
  const API_BASE = getApiBaseUrl(backendHost);

  const loadQualityHistory = useCallback(async () => {
    if (!ext) return;
    setLoading(true);
    try {
      const res = await tenantFetch(
        `${API_BASE}/api/supervisor/agents/${encodeURIComponent(ext)}/quality-history?limit=15&t=${Date.now()}`
      );
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
      }
    } catch (e) {
      console.error("Agent quality history fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, ext]);

  useEffect(() => {
    if (isOpen && ext) {
      setConfirmLogout(false);
      loadQualityHistory();
    }
  }, [isOpen, ext, loadQualityHistory]);

  if (!isOpen || !agent) return null;

  const calls = Array.isArray(historyData?.calls) ? historyData.calls : [];
  const summary = historyData?.summary || {};
  const isBusy = agentState?.status === "Görüşmede";
  const canListen = !!monitorPerms?.listen;
  const canWhisper = !!monitorPerms?.whisper;
  const canBarge = !!monitorPerms?.barge;

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/50 backdrop-blur-sm flex justify-end animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
      >
        {/* Top Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight truncate uppercase">
                {agent.full_name || `Dahili ${ext}`}
              </h3>
              {agentState?.status && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${lightBg} ${lightText} ${borderLight}`}>
                  {agentState.status}
                </span>
              )}
            </div>
            <p className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 mt-0.5">
              Dahili: {ext}
              {agentState?.caller ? ` • Aktif: ${agentState.caller}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadQualityHistory}
              title="Ses Kalitesi Verilerini Yenile"
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Kapat"
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={() => setActiveTab("phone")}
            className={`py-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === "phone"
                ? `${border} ${text} bg-white dark:bg-slate-900`
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Activity size={14} />
            <span>Telefon & Ses Kalitesi</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("manage")}
            className={`py-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === "manage"
                ? `${border} ${text} bg-white dark:bg-slate-900`
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Shield size={14} />
            <span>Yönetim</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40 dark:bg-slate-950/20">
          {activeTab === "phone" ? (
            <>
              {/* Mini Summary Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
                  <p className="text-[9px] font-bold uppercase text-slate-400">Son Çağrılar</p>
                  <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">{summary.total_calls ?? calls.length}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
                  <p className="text-[9px] font-bold uppercase text-slate-400">Agent Sorunu</p>
                  <p className={`text-sm font-black mt-0.5 ${(summary.agent_leg_issues || 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {summary.agent_leg_issues || 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
                  <p className="text-[9px] font-bold uppercase text-slate-400">Dış Hat Sorunu</p>
                  <p className={`text-sm font-black mt-0.5 ${(summary.trunk_leg_issues || 0) > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {summary.trunk_leg_issues || 0}
                  </p>
                </div>
              </div>

              {loading && calls.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                  <Activity size={20} className="animate-spin" />
                  <span>Temsilci çağrıları ve hat kalitesi yükleniyor...</span>
                </div>
              ) : calls.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                  Bu dahili için yakın tarihli çağrı kaydı bulunamadı.
                </div>
              ) : (
                calls.map((c) => (
                  <div
                    key={c.call_id}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {c.direction === "outbound" ? (
                            <PhoneOutgoing size={12} className={`${text} shrink-0`} />
                          ) : (
                            <PhoneIncoming size={12} className="text-emerald-500 shrink-0" />
                          )}
                          <span className="text-sm font-black font-mono text-slate-900 dark:text-white truncate">
                            {c.remote_number || "-"}
                          </span>
                        </div>
                        <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                          {formatShortDate(c.start_time)}
                          {c.queue_tag ? ` · ${c.queue_tag}` : ""}
                          {c.talk_duration > 0 ? ` · ${c.talk_duration} sn` : ""}
                        </p>
                      </div>
                      <QualityGradeBadge grade={c.overall_grade} label={c.overall_label} />
                    </div>

                    <DualLegCallQualityCard qualityData={c} compact showPathDiagram={false} />
                  </div>
                ))
              )}
            </>
          ) : (
            <div className="space-y-3">
              {!isSupervisor ? (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-center">
                  Durum müdahalesi için süpervizör yetkisi gereklidir.
                </div>
              ) : (
                <>
                  {(agentState?.status === "Molada" || agentState?.status === "ACW / İşlemde") && (
                    <button
                      type="button"
                      onClick={() => onSupervisorAction && onSupervisorAction(agent, "online")}
                      className="w-full p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 hover:bg-emerald-100 transition-colors cursor-pointer"
                    >
                      <Play size={14} />
                      <span>{agentState.status === "ACW / İşlemde" ? "ACW Bitir (Müsait)" : "Moladan Döndür (Müsait)"}</span>
                    </button>
                  )}

                  <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Molaya Çıkar</p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {(breaks && breaks.length > 0
                        ? breaks
                        : [
                            { id: "default_1", name: "Kısa Mola" },
                            { id: "default_2", name: "Yemek Molası" },
                            { id: "default_3", name: "İhtiyaç Molası" },
                          ]
                      ).map((b) => (
                        <button
                          key={b.id || b.name}
                          type="button"
                          onClick={() => onSupervisorAction && onSupervisorAction(agent, "break", { id: b.id || b.name, name: b.name })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-300 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 text-left text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Coffee size={13} className="text-amber-500 shrink-0" />
                          <span className="truncate">{b.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Canlı Süpervizör Araçları</p>
                    {onOpenRebalance && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose && onClose();
                          onOpenRebalance(agent);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Shuffle size={13} className={text} />
                        <span>Kuyruk Kaydır (Destek)</span>
                      </button>
                    )}
                    {onOpenWatchScreen && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose && onClose();
                          onOpenWatchScreen(agent);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Monitor size={13} className={text} />
                        <span>Ekranı İzle (Canlı)</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Supervisor Action Bar */}
        {(canListen || canWhisper || canBarge || isSupervisor) && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shrink-0">
            {(canListen || canWhisper || canBarge) && (
              <div className={`grid gap-2 ${canListen && canWhisper && canBarge ? "grid-cols-3" : "grid-cols-2"}`}>
                {canListen && (
                  <button
                    type="button"
                    disabled={!isBusy}
                    onClick={() =>
                      onTriggerMonitor &&
                      onTriggerMonitor({
                        mode: "listen",
                        callId: agentState?.call_id || "active",
                        targetExt: ext,
                        callerNumber: agentState?.caller || "",
                        label: `${agent.full_name} (${ext})`,
                      })
                    }
                    title={isBusy ? "Aktif çağrıyı sessizce dinle" : "Canlı dinleme yalnızca görüşme sırasında aktiftir"}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      isBusy
                        ? `${bg} ${hover} text-white shadow-sm cursor-pointer`
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <Headphones size={14} />
                    <span>Canlı Dinle</span>
                  </button>
                )}
                {canWhisper && (
                  <button
                    type="button"
                    disabled={!isBusy}
                    onClick={() =>
                      onTriggerMonitor &&
                      onTriggerMonitor({
                        mode: "whisper",
                        callId: agentState?.call_id || "active",
                        targetExt: ext,
                        callerNumber: agentState?.caller || "",
                        label: `${agent.full_name} (${ext})`,
                      })
                    }
                    title={isBusy ? "Temsilciye fısılda (müşteri duymaz)" : "Sufle yalnızca görüşme sırasında aktiftir"}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-all ${
                      isBusy
                        ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
                        : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <Mic size={14} />
                    <span>Sufle</span>
                  </button>
                )}
                {canBarge && (
                  <button
                    type="button"
                    disabled={!isBusy}
                    onClick={() =>
                      onTriggerMonitor &&
                      onTriggerMonitor({
                        mode: "barge",
                        callId: agentState?.call_id || "active",
                        targetExt: ext,
                        callerNumber: agentState?.caller || "",
                        label: `${agent.full_name} (${ext})`,
                      })
                    }
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-all ${
                      isBusy
                        ? "bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                        : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <PhoneCall size={14} />
                    <span>Araya Gir</span>
                  </button>
                )}
              </div>
            )}

            {isSupervisor && (
              !confirmLogout ? (
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Çıkışa Zorla</span>
                </button>
              ) : (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                    {ext} oturumu kapatılsın mı?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmLogout(false)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmLogout(false);
                        onSupervisorAction && onSupervisorAction(agent, "logout");
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Onayla
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
