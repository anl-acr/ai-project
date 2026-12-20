import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  X,
  RefreshCw,
  Search,
  Download,
  Copy,
  Check,
  Trash2,
  Radio,
  Pause,
  Play,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Wifi,
  Server,
  PhoneCall,
  Calendar
} from "lucide-react";

function statusColorCls(code, hasError) {
  const c = Number(code || 0);
  if (c >= 400 && c !== 401 && c !== 407) {
    return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
  }
  if (c === 401 || c === 407) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
  }
  if (c >= 200 && c < 300) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
  }
  if (c >= 100 && c < 200) {
    return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30";
  }
  if (hasError) {
    return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
  }
  return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700";
}

export default function HubSipLogsModal({ isOpen, onClose, initialSubdomain = "", knownSubdomains = [] }) {
  const [stats, setStats] = useState(null);
  const [calls, setCalls] = useState([]);
  const [archiveDates, setArchiveDates] = useState([]);
  const [seenSubdomains, setSeenSubdomains] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [subdomain, setSubdomain] = useState(initialSubdomain || "");
  const [channel, setChannel] = useState("all");
  const [method, setMethod] = useState("all");
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [dateFilter, setDateFilter] = useState("live");
  const [search, setSearch] = useState("");
  const [liveRefresh, setLiveRefresh] = useState(true);

  // Detail & Packet Selection
  const [selectedCallId, setSelectedCallId] = useState(null);
  const [callDetail, setCallDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedPktIdx, setSelectedPktIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSubdomain(initialSubdomain || "");
      setDateFilter("live");
      setSelectedCallId(null);
      setCallDetail(null);
      setConfirmClear(false);
    }
  }, [isOpen, initialSubdomain]);

  const fetchListAndStats = useCallback(async (silent = false) => {
    if (!isOpen) return;
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (subdomain && subdomain !== "all") qs.set("subdomain", subdomain);
      if (channel && channel !== "all") qs.set("channel", channel);
      if (method && method !== "all") qs.set("method", method);
      if (onlyErrors) qs.set("only_errors", "1");
      if (search.trim()) qs.set("search", search.trim());
      qs.set("date", dateFilter || "live");
      qs.set("limit", "250");

      const [cRes, sRes] = await Promise.all([
        fetch(`/api/v1/hub/sip-logs/calls?${qs.toString()}`, { credentials: "include" }),
        fetch("/api/v1/hub/sip-logs/stats", { credentials: "include" })
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCalls(Array.isArray(cData.calls) ? cData.calls : []);
        setArchiveDates(Array.isArray(cData.archive_dates) ? cData.archive_dates : []);
        setSeenSubdomains(Array.isArray(cData.subdomains) ? cData.subdomains : []);
      }
      if (sRes.ok) {
        setStats(await sRes.json());
      }
    } catch (e) {
      console.error("[HubSipLogs] fetch error:", e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [isOpen, subdomain, channel, method, onlyErrors, search, dateFilter]);

  const fetchCallDetail = useCallback(async (cid, silent = false) => {
    if (!cid) return;
    if (!silent) setDetailLoading(true);
    try {
      const res = await fetch(`/api/v1/hub/sip-logs/call?call_id=${encodeURIComponent(cid)}`, {
        credentials: "include"
      });
      if (res.ok) {
        const d = await res.json();
        setCallDetail(d);
      } else if (!silent) {
        setCallDetail(null);
      }
    } catch {
      if (!silent) setCallDetail(null);
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchListAndStats(false);
    }
  }, [isOpen, fetchListAndStats]);

  useEffect(() => {
    if (!isOpen || !liveRefresh || dateFilter !== "live") return;
    const iv = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchListAndStats(true);
        if (selectedCallId) fetchCallDetail(selectedCallId, true);
      }
    }, 3000);
    return () => clearInterval(iv);
  }, [isOpen, liveRefresh, dateFilter, fetchListAndStats, selectedCallId, fetchCallDetail]);

  const handleSelectCall = (c) => {
    setSelectedCallId(c.call_id);
    setSelectedPktIdx(0);
    if (dateFilter === "live" || c.has_packets_in_memory) {
      fetchCallDetail(c.call_id, false);
    } else {
      setCallDetail({ ...c, packets: [], archiveOnly: true });
    }
  };

  const handleToggleCapture = async () => {
    const next = !(stats?.enabled ?? true);
    try {
      const res = await fetch("/api/v1/hub/sip-logs/toggle", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next })
      });
      if (res.ok) fetchListAndStats(true);
    } catch {}
  };

  const handleClearMemory = async () => {
    try {
      const res = await fetch("/api/v1/hub/sip-logs/clear", {
        method: "POST",
        credentials: "include"
      });
      if (res.ok) {
        setConfirmClear(false);
        setSelectedCallId(null);
        setCallDetail(null);
        fetchListAndStats(false);
      }
    } catch {}
  };

  const handleCopyRaw = async () => {
    const pkt = callDetail?.packets?.[selectedPktIdx];
    const txt = pkt?.raw || "";
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (!isOpen) return null;

  const allSubdomains = Array.from(
    new Set([
      ...(knownSubdomains || []).filter(Boolean).map((s) => String(s).toLowerCase()),
      ...(seenSubdomains || []).filter(Boolean)
    ])
  ).sort();

  const activePkt = callDetail?.packets?.[selectedPktIdx] || callDetail?.packets?.[0] || null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1440px] h-[92vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25 flex items-center justify-center shrink-0">
              <Activity size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Tünel SIP &amp; Çağrı Logları (Hub sngrep)
                </h2>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                  stats?.enabled !== false
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                }`}>
                  {stats?.enabled !== false ? "YAKALAMA AKTİF" : "DURAKLATILDI"}
                </span>
                {stats?.edge_sniffer_status && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    Edge: {stats.edge_sniffer_status}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                WebRTC/WSS (/ras-sip-ws) ve SIP Edge (Kamailio 5060/5061 + WireGuard) üzerinden geçen tüm müşteri SIP trafiği • 14 gün günlük JSONL arşivli
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleToggleCapture}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                stats?.enabled !== false
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {stats?.enabled !== false ? <Pause size={13} /> : <Play size={13} />}
              {stats?.enabled !== false ? "Duraklat" : "Devam Et"}
            </button>

            <button
              type="button"
              onClick={() => setLiveRefresh((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                liveRefresh && dateFilter === "live"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 dark:border-slate-700 text-slate-500"
              }`}
              title="3 saniyede bir canlı yenile"
            >
              <Radio size={13} className={liveRefresh && dateFilter === "live" ? "animate-pulse" : ""} />
              Canlı
            </button>

            <button
              type="button"
              onClick={() => fetchListAndStats(false)}
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              title="Şimdi Yenile"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>

            {confirmClear ? (
              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-2 py-1 text-[11px]">
                <span className="font-bold text-rose-700 dark:text-rose-300">Tampon silinsin mi?</span>
                <button
                  type="button"
                  onClick={handleClearMemory}
                  className="px-2 py-0.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                >
                  Sil
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  Vazgeç
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center cursor-pointer"
                title="Canlı Bellek Tamponunu Temizle (Disk arşivi korunur)"
              >
                <Trash2 size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* KPI + Filter Bar */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Mini Stats */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-200">
              Oturum: <strong className="font-mono">{stats?.sessions_in_memory || 0}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-bold text-indigo-600 dark:text-indigo-400">
              WSS: <strong className="font-mono">{stats?.total_wss_packets || 0}</strong> pkt
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-bold text-cyan-600 dark:text-cyan-400">
              Edge: <strong className="font-mono">{stats?.total_edge_packets || 0}</strong> pkt
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-bold text-emerald-600 dark:text-emerald-400">
              INVITE: <strong className="font-mono">{stats?.invite_sessions || 0}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-bold text-rose-600 dark:text-rose-400">
              Hata (4xx/5xx): <strong className="font-mono">{stats?.error_sessions || 0}</strong>
            </span>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={subdomain}
              onChange={(e) => setSubdomain(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="">Tüm Santraller</option>
              {allSubdomains.map((s) => (
                <option key={s} value={s}>{s}.nornia.com.tr</option>
              ))}
            </select>

            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="all">Tüm Kanallar</option>
              <option value="wss">WebRTC / Mobil (WSS)</option>
              <option value="edge">Masa Telefonu / Trunk (Edge)</option>
            </select>

            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="all">Tüm Metotlar</option>
              <option value="INVITE">INVITE (Çağrılar)</option>
              <option value="REGISTER">REGISTER (Kayıtlar)</option>
              <option value="OPTIONS">OPTIONS</option>
              <option value="BYE">BYE</option>
            </select>

            <div className="inline-flex items-center gap-1 h-8 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <Calendar size={12} className="text-slate-400" />
              <select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setSelectedCallId(null);
                  setCallDetail(null);
                }}
                className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="live">Canlı (Bellek)</option>
                {archiveDates.map((d) => (
                  <option key={d} value={d}>Arşiv: {d}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOnlyErrors((v) => !v)}
              className={`h-8 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                onlyErrors
                  ? "border-rose-500 bg-rose-600 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              <AlertTriangle size={12} /> Sadece Hatalar
            </button>

            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Numara, IP, Call-ID..."
                className="h-8 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white w-44"
              />
            </div>
          </div>
        </div>

        {/* Main Split View */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Sessions Table */}
          <div className="lg:col-span-6 border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Zaman</th>
                    <th className="py-2.5 px-3">Santral / Kanal</th>
                    <th className="py-2.5 px-3">Metot</th>
                    <th className="py-2.5 px-3">Arayan → Aranan</th>
                    <th className="py-2.5 px-3">Durum</th>
                    <th className="py-2.5 px-3 text-right">Pkt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {calls.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center text-slate-400 text-xs">
                        <PhoneCall size={26} className="mx-auto mb-2 opacity-40" />
                        <p className="font-bold">Seçili filtrede SIP trafiği yok</p>
                        <p className="text-[11px] mt-1">
                          Tünel üzerinden WebPhone/Mobil veya SIP Edge çağrısı/kaydı geçtiğinde otomatik burada listelenir.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    calls.map((c) => {
                      const isSel = selectedCallId === c.call_id;
                      return (
                        <tr
                          key={c.call_id}
                          onClick={() => handleSelectCall(c)}
                          className={`cursor-pointer transition-colors ${
                            isSel
                              ? "bg-indigo-50/80 dark:bg-indigo-950/40"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            <div>{c.last_time_str || c.started_str}</div>
                            <div className="text-[10px] text-slate-400">{c.client_ip}</div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-bold text-slate-800 dark:text-white">{c.subdomain}</div>
                            <span className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                              c.channel_type === "WSS"
                                ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                                : "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
                            }`}>
                              {c.channel_type}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-extrabold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {c.primary_method}
                          </td>
                          <td className="py-2.5 px-3 max-w-[190px]">
                            <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-white truncate">
                              {c.from_user} → {c.to_user}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate" title={c.user_agent || c.call_id}>
                              {c.user_agent || c.call_id}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusColorCls(c.last_status_code, c.has_error)}`}>
                              {c.last_label || c.primary_method}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-600 dark:text-slate-300">
                            {c.packet_count}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Ladder Flow Diagram + Raw SIP Packet Inspector */}
          <div className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-slate-50/40 dark:bg-slate-950/30">
            {!callDetail ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-400">
                <Server size={32} className="mb-3 opacity-30" />
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">SIP Oturumu Seçin</p>
                <p className="text-xs mt-1 max-w-sm">
                  Soldaki listeden bir çağrıya veya REGISTER kaydına tıklayarak İstemci ⇄ Tünel Hub ⇄ Santral merdiven diyagramını, ham SIP/SDP paketlerini ve .pcap çıktısını inceleyebilirsiniz.
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* Detail Sub-Header */}
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{callDetail.from_user} → {callDetail.to_user}</span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                        {callDetail.subdomain}.nornia.com.tr
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                      Call-ID: {callDetail.call_id} • {callDetail.packet_count} Paket • {callDetail.duration_sec} sn
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!callDetail.archiveOnly && (
                      <a
                        href={`/api/v1/hub/sip-logs/pcap?call_id=${encodeURIComponent(callDetail.call_id)}`}
                        download
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                        title="Wireshark ve sngrep uyumlu .pcap dosyası indir"
                      >
                        <Download size={12} /> .PCAP İndir
                      </a>
                    )}
                  </div>
                </div>

                {detailLoading ? (
                  <div className="p-8 text-center text-xs text-slate-400 animate-pulse">Paketler yükleniyor...</div>
                ) : callDetail.archiveOnly ? (
                  <div className="p-6 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <p className="font-bold text-slate-700 dark:text-slate-200">Arşiv Özeti ({dateFilter})</p>
                    <p>Geçmiş gün arşivleri çağrı özet bilgilerini saklar. Detaylı paket merdiveni ve .pcap indirme canlı bellek oturumları için kullanılabilir.</p>
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1">
                      <div>Başlangıç: {callDetail.started_str}</div>
                      <div>İstemci IP: {callDetail.client_ip}</div>
                      <div>User-Agent: {callDetail.user_agent || "-"}</div>
                      <div>Son Durum: {callDetail.last_label}</div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Ladder Flow */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5 border-b border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-12 text-[10px] font-extrabold uppercase text-slate-400 px-2 pb-1 border-b border-slate-200/70 dark:border-slate-800">
                        <div className="col-span-2">Saat</div>
                        <div className="col-span-3 truncate">İstemci ({callDetail.client_ip})</div>
                        <div className="col-span-4 text-center">Tünel Hub ({callDetail.channel_type})</div>
                        <div className="col-span-3 text-right truncate">Santral ({callDetail.subdomain})</div>
                      </div>
                      {(callDetail.packets || []).map((pkt, idx) => {
                        const isC2P = pkt.direction === "client_to_pbx";
                        const isActive = idx === selectedPktIdx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedPktIdx(idx)}
                            className={`w-full text-left grid grid-cols-12 items-center px-2 py-2 rounded-xl border text-[11px] transition cursor-pointer ${
                              isActive
                                ? "bg-white dark:bg-slate-900 border-indigo-500/60 shadow-xs"
                                : "bg-white/60 dark:bg-slate-900/40 border-transparent hover:border-slate-200 dark:hover:border-slate-800"
                            }`}
                          >
                            <div className="col-span-2 font-mono text-[10px] text-slate-400">{pkt.time_str}</div>
                            <div className="col-span-10 flex flex-col gap-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-mono text-[10px] ${isC2P ? "text-indigo-600 dark:text-indigo-400 font-bold" : "text-slate-400"}`}>
                                  {pkt.src_ip}:{pkt.src_port}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 ${statusColorCls(pkt.status_code, pkt.status_code >= 400)}`}>
                                  {isC2P ? <ArrowRight size={10} /> : <ArrowLeft size={10} />}
                                  {pkt.label}
                                </span>
                                <span className={`font-mono text-[10px] ${!isC2P ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-slate-400"}`}>
                                  {pkt.dst_ip}:{pkt.dst_port}
                                </span>
                              </div>
                              {pkt.sdp_summary && (
                                <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400 text-center">
                                  SDP: {pkt.sdp_summary}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Raw SIP Packet Inspector */}
                    <div className="h-[38%] min-h-[160px] flex flex-col bg-slate-950 text-slate-100 shrink-0">
                      <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-emerald-400">
                          Paket #{selectedPktIdx + 1}: {activePkt?.label || "-"} ({activePkt?.channel_type})
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyRaw}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                          {copied ? "Kopyalandı" : "Kopyala"}
                        </button>
                      </div>
                      <pre className="flex-1 min-h-0 overflow-auto p-3 text-[11px] font-mono leading-relaxed text-slate-200 whitespace-pre-wrap break-all">
                        {activePkt?.raw || "Paket verisi yok."}
                      </pre>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
