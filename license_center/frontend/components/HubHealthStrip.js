import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  Cpu,
  HardDrive,
  MemoryStick,
  Network,
  RefreshCw,
  Server,
  ShieldCheck,
  Wifi,
  X,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Clock
} from "lucide-react";

function formatShortUptime(sec) {
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  if (!s) return "—";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}g ${h}s`;
  if (h > 0) return `${h}s ${m}dk`;
  return `${m}dk`;
}

function getMetricTone(val, warn, crit) {
  const n = Number(val || 0);
  if (n > crit) return "critical";
  if (n >= warn) return "warning";
  return "healthy";
}

function toneTextClass(tone) {
  if (tone === "critical") return "text-rose-600 dark:text-rose-400";
  if (tone === "warning") return "text-amber-600 dark:text-amber-400";
  return "text-emerald-600 dark:text-emerald-400";
}

function toneBarClass(tone) {
  if (tone === "critical") return "bg-rose-500";
  if (tone === "warning") return "bg-amber-500";
  return "bg-emerald-500";
}

function JitterSparkline({ history = [], width = 160, height = 38, showThreshold = true }) {
  const valid = Array.isArray(history) ? history : [];
  if (valid.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-[10px] font-mono text-slate-400"
        style={{ width, height }}
      >
        Ölçülüyor...
      </div>
    );
  }
  const pts = valid.length === 1 ? [valid[0], valid[0]] : valid;
  const values = pts.map((p) => Number(p?.jitter ?? 0));
  const maxVal = Math.max(35, ...values.map((v) => v * 1.15));
  const stepX = width / Math.max(1, pts.length - 1);
  const coords = values.map((v, idx) => {
    const x = Math.round(idx * stepX * 10) / 10;
    const y = Math.round((height - 4 - (Math.min(maxVal, Math.max(0, v)) / maxVal) * (height - 8)) * 10) / 10;
    return { x, y, v, ok: pts[idx]?.ok !== false };
  });
  const lastVal = values[values.length - 1] || 0;
  const stroke = lastVal > 30 ? "#f43f5e" : lastVal >= 15 ? "#f59e0b" : "#10b981";
  const lineD = `M ${coords.map((c) => `${c.x},${c.y}`).join(" L ")}`;
  const areaD = `${lineD} L ${width},${height} L 0,${height} Z`;
  const threshY = Math.round((height - 4 - (30 / maxVal) * (height - 8)) * 10) / 10;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
      <defs>
        <linearGradient id={`hubJitGrad-${width}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {showThreshold && threshY > 2 && threshY < height - 2 && (
        <line
          x1="0"
          y1={threshY}
          x2={width}
          y2={threshY}
          stroke="#f43f5e"
          strokeOpacity="0.35"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
      )}
      <path d={areaD} fill={`url(#hubJitGrad-${width})`} />
      <path d={lineD} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map(
        (c, i) =>
          !c.ok && (
            <circle key={i} cx={c.x} cy={height - 4} r="2.5" fill="#f43f5e" />
          )
      )}
      {coords.length > 0 && (
        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r="2.8"
          fill={stroke}
        />
      )}
    </svg>
  );
}

export default function HubHealthStrip({ apiBase = "" }) {
  const [health, setHealth] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [probing, setProbing] = useState(false);

  const fetchHealth = useCallback(
    async (forceProbe = false) => {
      const base = typeof apiBase === "string" ? apiBase : "";
      if (forceProbe) setProbing(true);
      try {
        const res = await fetch(`${base}/api/v1/hub/health${forceProbe ? "?probe=1" : ""}`, {
          credentials: "include"
        });
        if (res.ok) {
          const json = await res.json();
          setHealth(json);
        }
      } catch (e) {
        // Silent background polling
      } finally {
        if (forceProbe) setProbing(false);
      }
    },
    [apiBase]
  );

  useEffect(() => {
    fetchHealth(false);
    const iv = setInterval(() => fetchHealth(false), 5000);
    return () => clearInterval(iv);
  }, [fetchHealth]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const status = health?.status || "healthy";
  const host = health?.host || {};
  const hubNet = health?.hub_network || {};
  const tunnels = health?.tunnels || {};
  const alerts = Array.isArray(health?.alerts) ? health.alerts : [];
  const clientsQ = Array.isArray(tunnels.clients) ? tunnels.clients : [];

  const cpuPct = Number(host.cpu_percent || 0);
  const ramPct = Number(host.ram_percent || 0);
  const diskPct = Number(host.disk_percent || 0);
  const cpuTone = getMetricTone(cpuPct, 70, 85);
  const ramTone = getMetricTone(ramPct, 75, 88);
  const diskTone = getMetricTone(diskPct, 80, 90);
  const jitVal = hubNet.jitter_ms;
  const jitTone = jitVal == null ? "healthy" : getMetricTone(jitVal, 15, 30);

  const borderTone =
    status === "critical"
      ? "border-rose-400/80 dark:border-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20"
      : status === "warning"
        ? "border-amber-400/80 dark:border-amber-500/60 bg-amber-50/35 dark:bg-amber-950/15"
        : "border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/75";

  const statusBadge =
    status === "critical"
      ? {
          cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35",
          dot: "bg-rose-500 animate-ping",
          label: "KRİTİK YÜK"
        }
      : status === "warning"
        ? {
            cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
            dot: "bg-amber-500",
            label: "YOĞUN / DİKKAT"
          }
        : {
            cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
            dot: "bg-emerald-500",
            label: "HUB SAĞLIKLI"
          };

  const ResourceMini = ({ icon: IconComp, label, pct, sub, tone }) => (
    <div className="min-w-[104px] flex-1">
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <span className="font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <IconComp size={11} className="shrink-0" />
          {label}
        </span>
        <span className={`font-mono font-extrabold ${toneTextClass(tone)}`}>
          %{pct.toFixed(0)}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden mt-1">
        <div
          className={`h-full rounded-full transition-all duration-500 ${toneBarClass(tone)}`}
          style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
        />
      </div>
      <div className="text-[9.5px] font-mono text-slate-400 dark:text-slate-500 mt-0.5 truncate">
        {sub}
      </div>
    </div>
  );

  return (
    <>
      {/* COMPACT ALWAYS-VISIBLE HUB HEALTH & JITTER STRIP */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setModalOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setModalOpen(true);
          }
        }}
        title="Tünel sunucusu detaylarını ve santral bazlı jitter sıralamasını açmak için tıklayın"
        className={`w-full rounded-2xl border px-4 py-3 shadow-xs dark:shadow-none transition-all hover:border-indigo-400/70 dark:hover:border-indigo-500/60 cursor-pointer ${borderTone}`}
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Block 1: Hub Status + CPU / RAM / Disk */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 flex-1 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/15 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Server size={16} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Tünel Sunucusu (Hub)
                  </span>
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[9.5px] font-black tracking-wide ${statusBadge.cls}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                    {statusBadge.label}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                  <span>{host.hostname || "nornia-hub"}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Clock size={9} /> {formatShortUptime(host.uptime_seconds)}
                  </span>
                  {alerts.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-rose-600 dark:text-rose-400 font-bold truncate max-w-[200px]">
                        {alerts[0].text}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-slate-200/80 dark:bg-slate-800 shrink-0" />

            {/* CPU / RAM / DISK Mini Bars */}
            <div className="grid grid-cols-3 gap-3 flex-1 max-w-[420px]">
              <ResourceMini
                icon={Cpu}
                label="CPU"
                pct={cpuPct}
                tone={cpuTone}
                sub={`Load ${(host.load_avg?.[0] ?? 0).toFixed(2)} • ${host.cpu_cores || 1}c`}
              />
              <ResourceMini
                icon={MemoryStick}
                label="RAM"
                pct={ramPct}
                tone={ramTone}
                sub={`${host.ram_used_gb ?? 0}/${host.ram_total_gb ?? 0} GB`}
              />
              <ResourceMini
                icon={HardDrive}
                label="DİSK"
                pct={diskPct}
                tone={diskTone}
                sub={`${host.disk_free_gb ?? 0} GB boş`}
              />
            </div>
          </div>

          <div className="hidden xl:block h-9 w-px bg-slate-200/80 dark:bg-slate-800 shrink-0" />

          {/* Block 2: Live Hub Jitter Sparkline + Metrics */}
          <div className="flex items-center justify-between sm:justify-start gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
                  <Activity size={10} className={toneTextClass(jitTone)} />
                  Hub Jitter / RTT
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className={`text-base font-mono font-black ${toneTextClass(jitTone)}`}>
                    {jitVal != null ? `±${Number(jitVal).toFixed(1)}` : "—"}
                    <span className="text-[10px] font-bold ml-0.5">ms</span>
                  </span>
                  <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
                    {hubNet.rtt_ms != null ? `${hubNet.rtt_ms}ms` : ""}
                  </span>
                </div>
                <div className="text-[9.5px] font-mono text-slate-400 dark:text-slate-500">
                  Kayıp %{hubNet.packet_loss_pct ?? 0}
                  {hubNet.mos_estimate ? ` • MOS ${hubNet.mos_estimate}` : ""}
                </div>
              </div>

              <div className="w-[130px] sm:w-[155px] h-[38px] px-1.5 py-1 rounded-xl bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                <JitterSparkline history={hubNet.history} width={145} height={30} />
              </div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-slate-200/80 dark:bg-slate-800 shrink-0" />

            {/* Block 3: Tunnel Throughput + Fleet Jitter Cue */}
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="flex items-center justify-end gap-1.5 text-[10.5px] font-mono font-extrabold text-slate-700 dark:text-slate-200">
                  <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                    <ArrowDown size={10} />
                    {Number(host.net_rx_mbps || 0).toFixed(2)}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">/</span>
                  <span className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400">
                    <ArrowUp size={10} />
                    {Number(host.net_tx_mbps || 0).toFixed(2)}
                  </span>
                  <span className="text-[9px] text-slate-400">Mbps</span>
                </div>
                <div className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {tunnels.active_count ?? 0} Tünel
                  {tunnels.fleet_max_jitter_ms != null && (
                    <span className={tunnels.fleet_max_jitter_ms > 30 ? " text-rose-600 dark:text-rose-400 font-extrabold" : ""}>
                      {" "}• Filo Max ±{tunnels.fleet_max_jitter_ms}ms
                    </span>
                  )}
                </div>
              </div>
              <div className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0">
                <ChevronRight size={14} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CLICKABLE DETAIL MODAL: HUB HEALTH & FLEET JITTER RANKING */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Activity size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Tünel Sunucusu Canlı Sağlık &amp; Filo Jitter Analizi
                    </h3>
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-black ${statusBadge.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                      {statusBadge.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {host.hostname || "nornia-hub"} • Uptime: {formatShortUptime(host.uptime_seconds)} • Son güncelleme: {health?.server_time || "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={probing}
                  onClick={() => fetchHealth(true)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={12} className={probing ? "animate-spin" : ""} />
                  Anlık Ölç
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Active Threshold Alerts */}
              {alerts.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
                      Kritik / Dikkat Eşiği Aşıldı — Müdahale Önerilir
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {alerts.map((a, i) => (
                        <span
                          key={i}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold border ${
                            a.level === "critical"
                              ? "bg-rose-600 text-white border-rose-600"
                              : "bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40"
                          }`}
                        >
                          {a.text}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 4 Resource KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500">
                    <span>CPU KULLANIMI</span>
                    <Cpu size={13} />
                  </div>
                  <div className={`text-2xl font-mono font-black mt-1 ${toneTextClass(cpuTone)}`}>
                    %{cpuPct.toFixed(1)}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 mt-1">
                    Load: {(host.load_avg || [0, 0, 0]).join(" / ")} ({host.cpu_cores || 1} Çekirdek)
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-0.5">Uyarı %70 • Kritik %85</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500">
                    <span>BELLEK (RAM)</span>
                    <MemoryStick size={13} />
                  </div>
                  <div className={`text-2xl font-mono font-black mt-1 ${toneTextClass(ramTone)}`}>
                    %{ramPct.toFixed(1)}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 mt-1">
                    {host.ram_used_gb ?? 0} GB / {host.ram_total_gb ?? 0} GB
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-0.5">Uyarı %75 • Kritik %88</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500">
                    <span>KÖK DİSK (/)</span>
                    <HardDrive size={13} />
                  </div>
                  <div className={`text-2xl font-mono font-black mt-1 ${toneTextClass(diskTone)}`}>
                    %{diskPct.toFixed(1)}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 mt-1">
                    {host.disk_used_gb ?? 0} / {host.disk_total_gb ?? 0} GB ({host.disk_free_gb ?? 0} GB boş)
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-0.5">Uyarı %80 • Kritik %90</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500">
                    <span>AĞ &amp; TÜNEL YÜKÜ</span>
                    <Network size={13} />
                  </div>
                  <div className="text-lg font-mono font-black text-slate-900 dark:text-white mt-1">
                    ↓{Number(host.net_rx_mbps || 0).toFixed(2)} / ↑{Number(host.net_tx_mbps || 0).toFixed(2)} <span className="text-[10px] text-slate-400">Mbps</span>
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 mt-1">
                    {tunnels.active_count ?? 0} Tünel • {tunnels.open_ws_streams ?? 0} WS • {host.sip_edge?.wg_peers_connected ?? 0} WG
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-0.5">
                    Kamailio: {host.sip_edge?.kamailio_active === true ? "Aktif" : host.sip_edge?.kamailio_active === false ? "Kapalı" : "—"}
                  </div>
                </div>
              </div>

              {/* Hub Outbound Jitter Waveform */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Wifi size={14} className={toneTextClass(jitTone)} />
                      Hub Veri Merkezi Çıkış Jitter &amp; Gecikme Grafiği (Son 30 Örnek)
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      Kırmızı kesikli çizgi 30 ms kritik VoIP jitter eşiğini gösterir.
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className={`font-black ${toneTextClass(jitTone)}`}>
                      Jitter: {jitVal != null ? `±${Number(jitVal).toFixed(2)} ms` : "—"}
                    </span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      RTT: {hubNet.rtt_ms != null ? `${hubNet.rtt_ms} ms` : "—"}
                    </span>
                    <span className="font-bold text-slate-500">
                      Ort: {hubNet.avg_rtt_ms != null ? `${hubNet.avg_rtt_ms} ms` : "—"}
                    </span>
                    <span className="font-bold text-slate-500">
                      Kayıp: %{hubNet.packet_loss_pct ?? 0}
                    </span>
                    {hubNet.mos_estimate && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">
                        MOS {hubNet.mos_estimate}
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-[88px] w-full px-2 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                  <JitterSparkline history={hubNet.history} width={760} height={72} />
                </div>
              </div>

              {/* Per-PBX Fleet Jitter Ranking Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-indigo-500" />
                    Bağlı Santraller — Canlı Jitter Sıralaması (En Yüksek Jitter Üstte)
                  </h4>
                  <span className="text-[10.5px] font-mono text-slate-500">
                    {clientsQ.length} aktif tünel
                    {tunnels.fleet_avg_jitter_ms != null ? ` • Filo Ort: ±${tunnels.fleet_avg_jitter_ms}ms` : ""}
                  </span>
                </div>

                {clientsQ.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                    Şu anda aktif bağlı Nornia Connect tüneli bulunmuyor.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200/80 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-500">
                            <th className="py-2.5 px-3">Santral</th>
                            <th className="py-2.5 px-3">Tünel RTT</th>
                            <th className="py-2.5 px-3">Tünel Jitter</th>
                            <th className="py-2.5 px-3">Santral İnterneti</th>
                            <th className="py-2.5 px-3">Kayıp / MOS</th>
                            <th className="py-2.5 px-3 text-right">Teşhis</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {clientsQ.map((c) => {
                            const cTone = c.jitter_ms == null ? "healthy" : getMetricTone(c.jitter_ms, 15, 30);
                            const inetBad = c.internet_jitter_ms != null && c.internet_jitter_ms >= 15;
                            const tunBad = c.jitter_ms != null && c.jitter_ms >= 15;
                            let diagLabel = "Sağlıklı";
                            let diagCls = "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
                            if (inetBad) {
                              diagLabel = c.internet_jitter_ms > 30 ? "Müşteri Devresi Kritik" : "Müşteri Devresi Dalgalı";
                              diagCls = c.internet_jitter_ms > 30 ? "bg-rose-500/15 text-rose-700 dark:text-rose-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300";
                            } else if (tunBad) {
                              diagLabel = c.jitter_ms > 30 ? "Tünel Rotası Kritik" : "Tünel Rotası Dalgalı";
                              diagCls = c.jitter_ms > 30 ? "bg-rose-500/15 text-rose-700 dark:text-rose-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300";
                            } else if (c.jitter_ms == null) {
                              diagLabel = "Ölçüm Bekleniyor";
                              diagCls = "bg-slate-100 dark:bg-slate-800 text-slate-500";
                            }
                            return (
                              <tr key={`${c.subdomain}-${c.hardware_id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                <td className="py-2.5 px-3">
                                  <div className="font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
                                    {c.subdomain}.nornia.com.tr
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400">
                                    {c.hardware_id} • {c.client_ip || "—"}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-200">
                                  {c.rtt_ms != null ? `${c.rtt_ms} ms` : "—"}
                                </td>
                                <td className={`py-2.5 px-3 font-mono font-black ${toneTextClass(cTone)}`}>
                                  {c.jitter_ms != null ? `±${c.jitter_ms} ms` : "—"}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                                  {c.internet_rtt_ms != null
                                    ? `${c.internet_rtt_ms}ms / ±${c.internet_jitter_ms ?? 0}ms`
                                    : "—"}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                                  %{c.packet_loss_pct ?? 0}
                                  {c.mos_estimate ? ` • MOS ${c.mos_estimate}` : ""}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${diagCls}`}>
                                    {diagLabel}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
