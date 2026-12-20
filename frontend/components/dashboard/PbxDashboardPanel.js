import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Activity,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Users,
  Cable,
  Server,
  Cpu,
  HardDrive,
  RefreshCw,
  Pause,
  Play,
  Radio,
  Wifi,
  ShieldCheck,
  Clock,
  Search,
  Headphones,
  Bot,
  Globe,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowUpRight,
  Layers,
  Gauge,
  Smartphone,
  Monitor
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { tenantFetch, getApiBaseUrl } from "../../utils/apiHost";
import { AnimatedNumber, AnimatedMetricText } from "../../utils/uiMotion";

function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

/**
 * Reusable crisp SVG Donut / Multi-Segment Ring Chart
 */
function RingChart({ segments, centerTop, centerBottom, size = 148, strokeWidth = 15 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((acc, s) => acc + Math.max(0, Number(s.value) || 0), 0);
  let offset = 0;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-slate-800/80"
        />
        {total > 0 &&
          segments.map((seg, idx) => {
            const val = Math.max(0, Number(seg.value) || 0);
            if (val <= 0) return null;
            const ratio = val / total;
            const dash = ratio * circumference;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={seg.key || idx}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap={segments.filter((s) => s.value > 0).length === 1 ? "round" : "butt"}
                className="transition-all duration-700 ease-out"
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-2xl font-black text-slate-900 dark:text-white leading-none tracking-tight">
          {centerTop}
        </span>
        {centerBottom && (
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 mt-1 uppercase tracking-wider">
            {centerBottom}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Live Concurrent Calls Rolling Area Sparkline Chart
 */
function ConcurrentTrafficChart({ samples, capacity }) {
  const width = 560;
  const height = 148;
  const padX = 12;
  const padY = 16;
  const maxVal = Math.max(capacity || 4, ...samples.map((s) => s.used || 0), 2);
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const capY = padY + innerH - ((capacity || 0) / maxVal) * innerH;

  const pts = samples.map((s, idx) => {
    const x = samples.length > 1 ? padX + (idx / (samples.length - 1)) * innerW : padX + innerW;
    const y = padY + innerH - ((s.used || 0) / maxVal) * innerH;
    return { x, y, ...s };
  });

  const linePath =
    pts.length > 1
      ? `M ${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ")}`
      : pts.length === 1
      ? `M ${padX},${pts[0].y.toFixed(1)} L ${width - padX},${pts[0].y.toFixed(1)}`
      : "";

  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)},${height - padY} L ${pts[0].x.toFixed(1)},${height - padY} Z`
      : pts.length === 1
      ? `${linePath} L ${width - padX},${height - padY} L ${padX},${height - padY} Z`
      : "";

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        <defs>
          <linearGradient id="pbxTrafficGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-primary))" stopOpacity="0.34" />
            <stop offset="100%" stopColor="rgb(var(--color-primary))" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal subtle grid lines */}
        {[0, 0.5, 1].map((g, i) => {
          const gy = padY + innerH * g;
          return (
            <line
              key={i}
              x1={padX}
              y1={gy}
              x2={width - padX}
              y2={gy}
              stroke="currentColor"
              strokeDasharray="3 4"
              className="text-slate-200/80 dark:text-slate-800"
            />
          );
        })}

        {/* Licensed Capacity Dashed Limit Line */}
        {capacity > 0 && (
          <g>
            <line
              x1={padX}
              y1={capY}
              x2={width - padX}
              y2={capY}
              stroke="#f43f5e"
              strokeWidth="1.25"
              strokeDasharray="5 4"
              opacity="0.7"
            />
            <text
              x={width - padX - 4}
              y={Math.max(11, capY - 4)}
              textAnchor="end"
              fill="#f43f5e"
              fontSize="9.5"
              fontWeight="700"
            >
              Kapasite Limiti ({capacity})
            </text>
          </g>
        )}

        {/* Area & Line */}
        {areaPath && <path d={areaPath} fill="url(#pbxTrafficGrad)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="rgb(var(--color-primary))"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Latest Data Point */}
        {pts.length > 0 && (
          <g>
            <circle
              cx={pts[pts.length - 1].x}
              cy={pts[pts.length - 1].y}
              r="5.5"
              fill="rgb(var(--color-primary))"
              opacity="0.22"
            />
            <circle
              cx={pts[pts.length - 1].x}
              cy={pts[pts.length - 1].y}
              r="3"
              fill="rgb(var(--color-primary))"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

export default function PbxDashboardPanel({ backendHost = "localhost:8000", onNavigate }) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();

  const [loading, setLoading] = useState(true);

  const [systemInfo, setSystemInfo] = useState(null);
  const [licenseStatus, setLicenseStatus] = useState(null);
  const [systemStats, setSystemStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [trunks, setTrunks] = useState([]);
  const [trunkStatuses, setTrunkStatuses] = useState({});
  const [realtimeCalls, setRealtimeCalls] = useState([]);
  const [trafficHistory, setTrafficHistory] = useState([]);

  const [subFilter, setSubFilter] = useState("all"); // all | active | passive | busy
  const [subSearch, setSubSearch] = useState("");

  const fetchAll = useCallback(async () => {
    try {
      const apiBase = getApiBaseUrl() || `${window.location.protocol}//${backendHost}`;
      const [infoRes, licRes, statsRes, usersRes, trunksRes, trunkStatusRes, rtRes] = await Promise.all([
        tenantFetch(`${apiBase}/api/system/overview`).catch(() => null),
        tenantFetch(`${apiBase}/api/settings/license/status`).catch(() => null),
        tenantFetch(`${apiBase}/api/system/stats`).catch(() => null),
        tenantFetch(`${apiBase}/api/settings/users`).catch(() => null),
        tenantFetch(`${apiBase}/api/settings/trunks`).catch(() => null),
        tenantFetch(`${apiBase}/api/settings/trunks/status`).catch(() => null),
        tenantFetch(`${apiBase}/api/calls/realtime-monitor`).catch(() => null),
      ]);

      const [infoData, licData, statsData, usersData, trunksData, trunkStatusData, rtData] = await Promise.all([
        infoRes && infoRes.ok ? infoRes.json().catch(() => null) : null,
        licRes && licRes.ok ? licRes.json().catch(() => null) : null,
        statsRes && statsRes.ok ? statsRes.json().catch(() => null) : null,
        usersRes && usersRes.ok ? usersRes.json().catch(() => null) : null,
        trunksRes && trunksRes.ok ? trunksRes.json().catch(() => null) : null,
        trunkStatusRes && trunkStatusRes.ok ? trunkStatusRes.json().catch(() => null) : null,
        rtRes && rtRes.ok ? rtRes.json().catch(() => null) : null,
      ]);

      const usedFromInfo = infoData
        ? Number(infoData?.device?.used_concurrent_calls ?? infoData?.license?.used_channels ?? 0) || 0
        : 0;
      const rtCallsArr = rtData
        ? Array.isArray(rtData?.calls)
          ? rtData.calls
          : Array.isArray(rtData)
          ? rtData
          : []
        : [];

      if (infoData) setSystemInfo(infoData);
      if (licData) setLicenseStatus(licData);
      if (statsData) setSystemStats(statsData);
      if (usersData) {
        setUsers(Array.isArray(usersData) ? usersData : Array.isArray(usersData?.users) ? usersData.users : []);
      }
      if (trunksData) {
        setTrunks(Array.isArray(trunksData) ? trunksData : Array.isArray(trunksData?.trunks) ? trunksData.trunks : []);
      }
      if (trunkStatusData && typeof trunkStatusData === "object") {
        setTrunkStatuses(trunkStatusData);
      }
      if (rtData) setRealtimeCalls(rtCallsArr);

      const effectiveUsed = Math.max(usedFromInfo, rtCallsArr.length);
      const nowLabel = new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setTrafficHistory((prev) => {
        const next = [...prev, { time: nowLabel, used: effectiveUsed }];
        return next.length > 24 ? next.slice(next.length - 24) : next;
      });
    } catch (err) {
      console.error("Santral panosu verileri alınamadı:", err);
    } finally {
      setLoading(false);
    }
  }, [backendHost]);

  useEffect(() => {
    fetchAll();
    const timer = setInterval(() => {
      fetchAll();
    }, 4000);
    return () => clearInterval(timer);
  }, [fetchAll]);

  // 1. Concurrent Call Capacity Metrics
  const capacityMetrics = useMemo(() => {
    const rawMax =
      licenseStatus?.limits?.max_concurrent_calls ??
      licenseStatus?.limits?.max_channels ??
      systemInfo?.license?.max_concurrent_calls ??
      systemInfo?.device?.max_concurrent_calls;
    const baseMax = loading ? 0 : Number(rawMax ?? 4) || 0;
    const tolerance = Number(
      licenseStatus?.limits?.tolerance_concurrent_calls ??
        systemInfo?.license?.tolerance_concurrent_calls ??
        systemInfo?.device?.tolerance_concurrent_calls ??
        0
    ) || 0;
    const effectiveMax = baseMax + tolerance;
    const reportedUsed = Number(
      systemInfo?.device?.used_concurrent_calls ??
        systemInfo?.license?.used_channels ??
        licenseStatus?.usage?.max_concurrent_calls ??
        0
    ) || 0;
    const used = Math.max(reportedUsed, realtimeCalls.length);
    const available = Math.max(0, effectiveMax - used);
    const utilPct = effectiveMax > 0 ? Math.min(100, Math.round((used / effectiveMax) * 100)) : 0;

    let inbound = 0;
    let outbound = 0;
    let internal = 0;
    let aiCount = 0;
    let waitingCount = 0;

    realtimeCalls.forEach((c) => {
      const dir = String(c.direction || "").toLowerCase();
      const stage = String(c.stage || "").toLowerCase();
      if (dir.includes("in") || dir.includes("gelen")) inbound += 1;
      else if (dir.includes("out") || dir.includes("giden")) outbound += 1;
      else internal += 1;
      if (stage === "ai_talking" || c.is_ai) aiCount += 1;
      if (stage === "queue_waiting") waitingCount += 1;
    });

    const peakInSession = trafficHistory.reduce((mx, pt) => Math.max(mx, pt.used || 0), used);

    const ringColor =
      utilPct >= 90 ? "#f43f5e" : utilPct >= 70 ? "#f59e0b" : "rgb(var(--color-primary))";

    return {
      baseMax,
      tolerance,
      effectiveMax,
      used,
      available,
      utilPct,
      inbound,
      outbound,
      internal,
      aiCount,
      waitingCount,
      peakInSession,
      ringColor,
    };
  }, [systemInfo, licenseStatus, realtimeCalls, trafficHistory, loading]);

  // Set of extensions currently busy in an active call
  const busyExtensionsSet = useMemo(() => {
    const s = new Set();
    realtimeCalls.forEach((c) => {
      [c.caller_number, c.callee_number, c.agent_extension, c.extension].forEach((v) => {
        const clean = String(v || "").trim();
        if (clean) s.add(clean);
      });
    });
    return s;
  }, [realtimeCalls]);

  // 2. Subscribers Metrics (exclude built-in system admin account, match UserSettings.js)
  const subscriberMetrics = useMemo(() => {
    const subs = (Array.isArray(users) ? users : []).filter((u) => {
      if (!u) return false;
      const uname = String(u.username || "").trim().toLowerCase();
      const uext = String(u.extension || "").trim().toLowerCase();
      const uid = String(u.id || "").trim().toLowerCase();
      if (uname === "admin" || uext === "admin" || uid === "admin") return false;
      return uext !== "";
    });

    const enriched = subs.map((u) => {
      const ext = String(u.extension || "").trim();
      const devices = Array.isArray(u.sip_devices) ? u.sip_devices : [];
      const anyDevOnline = devices.some(
        (d) => d && d.is_active !== false && (d.is_online || (d.device_type === "virtual_subscriber" && d.trunk))
      );
      const isOnline = Boolean(u.is_registered || u.sip_status === "online" || u.is_online || anyDevOnline);
      const isBusy = Boolean(ext && busyExtensionsSet.has(ext));
      const agStatus = String(u.agent_status || u.status || "").toLowerCase();
      const isOnBreak = agStatus.includes("break") || agStatus.includes("mola");

      let deviceLabel = "WebPhone";
      if (devices.some((d) => d && d.is_online && String(d.device_type || "").includes("ip"))) {
        deviceLabel = "IP Telefon";
      } else if (devices.some((d) => d && d.is_online && String(d.device_type || "").includes("mobile"))) {
        deviceLabel = "Mobil";
      } else if (devices.length > 0 && devices[0]?.device_type) {
        const dt = String(devices[0].device_type).toLowerCase();
        if (dt.includes("ip") || dt.includes("sccp") || dt.includes("sip")) deviceLabel = "IP Telefon";
        else if (dt.includes("mobile")) deviceLabel = "Mobil";
      }

      return {
        id: u.id || ext || u.username,
        extension: ext || "-",
        fullName: String(u.full_name || u.name || u.username || `Dahili ${ext}`).trim(),
        isOnline,
        isBusy,
        isOnBreak,
        deviceLabel,
        ipAddress: String(u.ip_address || "").trim(),
      };
    });

    enriched.sort((a, b) => {
      if (a.isBusy !== b.isBusy) return a.isBusy ? -1 : 1;
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return String(a.extension).localeCompare(String(b.extension), "tr", { numeric: true });
    });

    const total = enriched.length;
    const active = enriched.filter((u) => u.isOnline).length;
    const passive = Math.max(0, total - active);
    const busy = enriched.filter((u) => u.isBusy).length;
    const onBreak = enriched.filter((u) => u.isOnBreak).length;
    const activePct = total > 0 ? Math.round((active / total) * 100) : 0;
    const rawMaxLicensed =
      licenseStatus?.limits?.max_users ??
      licenseStatus?.limits?.users ??
      systemInfo?.device?.max_extensions ??
      systemInfo?.license?.max_users ??
      0;
    const maxLicensed = Number(rawMaxLicensed) || 0;
    // Note: license.is_unlimited indicates perpetual license duration (no expiry date), NOT unlimited subscriber quota.
    // Subscriber quota is unlimited only when maxLicensed >= 9999 (or unset while license is unlimited).
    const isUnlimited =
      maxLicensed >= 9999 ||
      (maxLicensed <= 0 && Boolean(systemInfo?.license?.is_unlimited || licenseStatus?.is_unlimited));
    const remainingLicensed = !isUnlimited && maxLicensed > 0 ? Math.max(0, maxLicensed - total) : 0;
    const quotaPct = !isUnlimited && maxLicensed > 0 ? Math.min(100, Math.round((total / maxLicensed) * 100)) : activePct;

    return {
      list: enriched,
      total,
      active,
      passive,
      busy,
      onBreak,
      activePct,
      maxLicensed,
      isUnlimited,
      remainingLicensed,
      quotaPct,
    };
  }, [users, busyExtensionsSet, systemInfo, licenseStatus]);

  // 3. Trunks (Dış Hat) Metrics
  const trunkMetrics = useMemo(() => {
    const list = (Array.isArray(trunks) ? trunks : []).map((t) => {
      const idKey = t.id;
      const rawStatus = String(
        trunkStatuses?.[idKey] ?? trunkStatuses?.[String(idKey)] ?? (t.is_active === false ? "passive" : "inactive")
      )
        .trim()
        .toLowerCase();

      const isActive = rawStatus === "registered" || rawStatus === "active" || rawStatus === "online";
      const isTrying = rawStatus === "trying" || rawStatus === "attempting";
      const isDisabled = t.is_active === false || rawStatus === "passive";

      const tName = String(t.trunk_name || t.name || `Trunk #${t.id}`).trim();
      const activeCallsOnTrunk = realtimeCalls.filter((c) => {
        const ct = String(c.trunk_name || c.trunk || "").toLowerCase();
        return ct && tName && ct.includes(tName.toLowerCase());
      }).length;

      return {
        id: t.id || tName,
        name: tName,
        host: String(t.host || "-").trim(),
        port: t.port || 5060,
        type: String(t.trunk_type || "register").toLowerCase(),
        statusKey: isActive ? "active" : isTrying ? "trying" : "passive",
        statusLabel: isActive
          ? rawStatus === "registered"
            ? "Kayıtlı (Aktif)"
            : "Erişilebilir (Aktif)"
          : isTrying
          ? "Bağlanıyor..."
          : isDisabled
          ? "Devre Dışı"
          : "Pasif / Erişilemez",
        activeCallsOnTrunk,
      };
    });

    list.sort((a, b) => {
      const rank = { active: 0, trying: 1, passive: 2 };
      return (rank[a.statusKey] ?? 3) - (rank[b.statusKey] ?? 3);
    });

    const total = list.length;
    const active = list.filter((t) => t.statusKey === "active").length;
    const trying = list.filter((t) => t.statusKey === "trying").length;
    const passive = Math.max(0, total - active - trying);
    const activePct = total > 0 ? Math.round((active / total) * 100) : 0;
    const trunkActiveCalls = list.reduce((sum, t) => sum + t.activeCallsOnTrunk, 0);

    return { list, total, active, trying, passive, activePct, trunkActiveCalls };
  }, [trunks, trunkStatuses, realtimeCalls]);

  const filteredSubscribers = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return subscriberMetrics.list.filter((u) => {
      if (subFilter === "active" && !u.isOnline) return false;
      if (subFilter === "passive" && u.isOnline) return false;
      if (subFilter === "busy" && !u.isBusy) return false;
      if (q) {
        return (
          u.extension.toLowerCase().includes(q) ||
          u.fullName.toLowerCase().includes(q) ||
          u.ipAddress.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [subscriberMetrics.list, subFilter, subSearch]);

  const cpuPct = Math.min(100, Math.max(0, Math.round(Number(systemStats?.cpu_usage ?? 0))));
  const ramPct = Math.min(100, Math.max(0, Math.round(Number(systemStats?.ram_usage ?? 0))));
  const diskPct = Math.min(100, Math.max(0, Math.round(Number(systemStats?.disk_usage ?? 0))));
  const netQuality = systemInfo?.network_quality || null;

  return (
    <div className="w-full space-y-5">
      {/* Header Bar */}
      <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`w-11 h-11 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
            <Server size={21} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              Santral Panosu
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Eş zamanlı çağrı kapasitesi, aktif/pasif abone ve dış hat durumu ile anlık santral sağlığı.
            </p>
          </div>
        </div>
      </div>

      {/* ROW 1: 3 Core Real-Time Visual Cards (Capacity, Subscribers, Trunks) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 1. Eş Zamanlı Çağrı Kapasitesi */}
        <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col justify-between gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                <Gauge size={16} />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                  Eş Zamanlı Çağrı Kapasitesi
                </h3>
                <p className="text-[10px] text-slate-400">Anlık kanal kullanımı &amp; lisans sınırı</p>
              </div>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("realtime-calls")}
                title="Canlı Çağrı İzleme Ekranına Git"
                className={`text-[10px] font-extrabold ${text} hover:underline flex items-center gap-0.5 cursor-pointer`}
              >
                <span>Detay</span>
                <ArrowUpRight size={12} />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
            <RingChart
              segments={[
                { key: "used", value: capacityMetrics.used, color: capacityMetrics.ringColor },
                { key: "free", value: Math.max(0, capacityMetrics.available), color: "rgba(148,163,184,0.18)" },
              ]}
              centerTop={<AnimatedMetricText value={`%${capacityMetrics.utilPct}`} />}
              centerBottom={<AnimatedMetricText value={`${capacityMetrics.used} / ${capacityMetrics.effectiveMax} Kanal`} />}
            />

            <div className="flex-1 w-full space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Şu An Kullanılan</span>
                <span className={`text-sm font-black ${text}`}>
                  <AnimatedNumber value={capacityMetrics.used} />
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Toplam Kapasite</span>
                <span className="text-sm font-black text-slate-800 dark:text-white">
                  <AnimatedNumber value={capacityMetrics.baseMax} />
                  {capacityMetrics.tolerance > 0 && (
                    <span className="text-[10px] font-bold text-amber-500 ml-1">
                      +<AnimatedNumber value={capacityMetrics.tolerance} /> Tol.
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Boş Kanal</span>
                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                  <AnimatedNumber value={capacityMetrics.available} />
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50">
              <div className="text-[10px] font-bold text-slate-400">Gelen</div>
              <div className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                <AnimatedNumber value={capacityMetrics.inbound} />
              </div>
            </div>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50">
              <div className="text-[10px] font-bold text-slate-400">Giden</div>
              <div className="text-xs font-black text-sky-600 dark:text-sky-400">
                <AnimatedNumber value={capacityMetrics.outbound} />
              </div>
            </div>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50">
              <div className="text-[10px] font-bold text-slate-400">AI</div>
              <div className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                <AnimatedNumber value={capacityMetrics.aiCount} />
              </div>
            </div>
            <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50">
              <div className="text-[10px] font-bold text-slate-400">Kuyruk</div>
              <div className="text-xs font-black text-amber-600 dark:text-amber-400">
                <AnimatedNumber value={capacityMetrics.waitingCount} />
              </div>
            </div>
          </div>
        </div>

        {/* 2. Abone Durumu (Aktif / Pasif Grafik) */}
        <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col justify-between gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                <Users size={16} />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                  Abone Durumu
                </h3>
                <p className="text-[10px] text-slate-400">Kayıtlı / Çevrimdışı dahili dağılımı</p>
              </div>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("users")}
                title="Kullanıcılar Ekranına Git"
                className={`text-[10px] font-extrabold ${text} hover:underline flex items-center gap-0.5 cursor-pointer`}
              >
                <span>Yönet</span>
                <ArrowUpRight size={12} />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
            <RingChart
              segments={[
                { key: "busy", value: subscriberMetrics.busy, color: "#f59e0b" },
                { key: "active", value: Math.max(0, subscriberMetrics.active - subscriberMetrics.busy), color: "#10b981" },
                { key: "passive", value: subscriberMetrics.passive, color: "#64748b" },
                ...(!subscriberMetrics.isUnlimited && subscriberMetrics.remainingLicensed > 0
                  ? [{ key: "free_license", value: subscriberMetrics.remainingLicensed, color: "rgba(148,163,184,0.18)" }]
                  : []),
              ]}
              centerTop={
                <AnimatedMetricText
                  value={
                    !subscriberMetrics.isUnlimited && subscriberMetrics.maxLicensed > 0
                      ? `${subscriberMetrics.total}/${subscriberMetrics.maxLicensed}`
                      : subscriberMetrics.total
                  }
                />
              }
              centerBottom={
                !subscriberMetrics.isUnlimited && subscriberMetrics.maxLicensed > 0
                  ? `Lisans (%${subscriberMetrics.quotaPct})`
                  : "Toplam Abone"
              }
            />

            <div className="flex-1 w-full space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/40">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Aktif (Çevrimiçi)
                </span>
                <span className="text-sm font-black text-emerald-700 dark:text-emerald-300">
                  <AnimatedNumber value={subscriberMetrics.active} />
                  <span className="text-[10px] font-bold ml-1 opacity-75">
                    (<AnimatedNumber value={subscriberMetrics.activePct} prefix="%" />)
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span className="w-2 h-2 rounded-full bg-slate-400" /> Pasif (Çevrimdışı)
                </span>
                <span className="text-sm font-black text-slate-700 dark:text-slate-200">
                  <AnimatedNumber value={subscriberMetrics.passive} />
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> Görüşmede
                </span>
                <span className="text-sm font-black text-amber-700 dark:text-amber-300">
                  <AnimatedNumber value={subscriberMetrics.busy} />
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
            <span className="font-semibold text-slate-500">
              Lisans Kotası:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={subscriberMetrics.total} /> /{" "}
                {!subscriberMetrics.isUnlimited && subscriberMetrics.maxLicensed > 0 ? (
                  <AnimatedNumber value={subscriberMetrics.maxLicensed} />
                ) : (
                  "∞"
                )}
              </strong>
              {!subscriberMetrics.isUnlimited && subscriberMetrics.maxLicensed > 0 && (
                <span className="ml-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  ({subscriberMetrics.remainingLicensed} boş)
                </span>
              )}
            </span>
            <span className="font-semibold text-slate-500">
              Molada:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={subscriberMetrics.onBreak} />
              </strong>
            </span>
          </div>
        </div>

        {/* 3. Dış Hat (SIP Trunk) Durumu (Aktif / Pasif Grafik) */}
        <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col justify-between gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                <Cable size={16} />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                  Dış Hat (SIP Trunk) Durumu
                </h3>
                <p className="text-[10px] text-slate-400">Operatör hatları canlı kayıt sağlığı</p>
              </div>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("trunks")}
                title="Dış Hat Tanımı Ekranına Git"
                className={`text-[10px] font-extrabold ${text} hover:underline flex items-center gap-0.5 cursor-pointer`}
              >
                <span>Yönet</span>
                <ArrowUpRight size={12} />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
            <RingChart
              segments={[
                { key: "active", value: trunkMetrics.active, color: "#10b981" },
                { key: "trying", value: trunkMetrics.trying, color: "#f59e0b" },
                { key: "passive", value: trunkMetrics.passive, color: "#f43f5e" },
              ]}
              centerTop={<AnimatedMetricText value={trunkMetrics.total} />}
              centerBottom="Toplam Dış Hat"
            />

            <div className="flex-1 w-full space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/40">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Aktif / Kayıtlı
                </span>
                <span className="text-sm font-black text-emerald-700 dark:text-emerald-300">
                  <AnimatedNumber value={trunkMetrics.active} />
                  <span className="text-[10px] font-bold ml-1 opacity-75">
                    (<AnimatedNumber value={trunkMetrics.activePct} prefix="%" />)
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Pasif / Erişilemez
                </span>
                <span className="text-sm font-black text-rose-700 dark:text-rose-300">
                  <AnimatedNumber value={trunkMetrics.passive} />
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> Bağlanıyor
                </span>
                <span className="text-sm font-black text-amber-700 dark:text-amber-300">
                  <AnimatedNumber value={trunkMetrics.trying} />
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
            <span className="font-semibold text-slate-500">
              Dış Hat Aktif Çağrı:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                <AnimatedNumber value={trunkMetrics.trunkActiveCalls} />
              </strong>
            </span>
            <span className="font-semibold text-slate-500">
              NAT:{" "}
              <strong className={systemInfo?.network?.nat?.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500"}>
                {systemInfo?.network?.nat?.enabled ? "Aktif" : "Pasif"}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* ROW 2: Live Concurrent Traffic Chart + Server & Network Quality Telemetry */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Live Traffic Timeline */}
        <div className={`xl:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col justify-between gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Activity size={15} className={text} />
                Anlık Eş Zamanlı Çağrı Trafiği (Canlı Akış)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Son 24 ölçüm aralığında eş zamanlı aktif kanal yoğunluğu
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                Zirve: <strong className={text}><AnimatedNumber value={capacityMetrics.peakInSession} /></strong>
              </span>
            </div>
          </div>

          <ConcurrentTrafficChart
            samples={trafficHistory}
            capacity={capacityMetrics.effectiveMax}
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>{trafficHistory[0]?.time || "-"}</span>
            <span>Ölçüm Aralığı: 4 sn</span>
            <span>{trafficHistory[trafficHistory.length - 1]?.time || "-"}</span>
          </div>
        </div>

        {/* Server Resources & VoIP Network Quality */}
        <div className={`xl:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col justify-between gap-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Cpu size={15} className={text} />
              Sunucu &amp; VoIP Ağ Sağlığı
            </h3>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("system-status")}
                className={`text-[10px] font-extrabold ${text} hover:underline flex items-center gap-0.5 cursor-pointer`}
              >
                <span>Sistem Panosu</span>
                <ArrowUpRight size={12} />
              </button>
            )}
          </div>

          <div className="space-y-3">
            {[
              { label: "CPU Kullanımı", val: cpuPct, icon: Cpu },
              { label: "Bellek (RAM)", val: ramPct, icon: Layers },
              { label: "Disk Doluluğu", val: diskPct, icon: HardDrive },
            ].map((res) => {
              const ResIcon = res.icon;
              const barColor =
                res.val >= 85 ? "bg-rose-500" : res.val >= 65 ? "bg-amber-500" : bg;
              return (
                <div key={res.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <ResIcon size={13} className="text-slate-400" /> {res.label}
                    </span>
                    <span className="font-mono text-slate-800 dark:text-white">
                      <AnimatedNumber value={res.val} prefix="%" />
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${barColor}`}
                      style={{ width: `${Math.max(2, res.val)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* VoIP Network Quality & License Strip */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                <Wifi size={11} /> Gecikme
              </div>
              <div className="text-xs font-black text-slate-800 dark:text-white mt-0.5 font-mono">
                {netQuality?.rtt_ms != null ? (
                  <AnimatedNumber value={Math.round(netQuality.rtt_ms)} suffix=" ms" />
                ) : (
                  "Normal"
                )}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                <Globe size={11} /> Dış IP
              </div>
              {(() => {
                const candidates = [
                  systemInfo?.network?.wan?.public_ip,
                  systemInfo?.network?.nat?.extern_ip,
                  systemInfo?.network?.wan?.ip,
                  systemInfo?.network?.lan?.ip,
                ];
                const resolvedIp = candidates.find((v) => v && String(v).trim() && String(v).trim() !== "-") || "-";
                return (
                  <div className="text-xs font-black text-slate-800 dark:text-white mt-0.5 font-mono truncate" title={resolvedIp}>
                    {resolvedIp}
                  </div>
                );
              })()}
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                <ShieldCheck size={11} /> Lisans
              </div>
              <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                {systemInfo?.license?.is_unlimited ? (
                  "Limitsiz"
                ) : systemInfo?.license?.days_left != null ? (
                  <AnimatedNumber value={systemInfo.license.days_left} suffix=" gün" />
                ) : (
                  "Aktif"
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: Live Trunk Health Grid + Live Subscribers Status List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Dış Hatlar Canlı Durum */}
        <div className={`xl:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col gap-3`}>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Cable size={15} className={text} />
              Dış Hatlar Canlı Durumu (<AnimatedNumber value={trunkMetrics.total} />)
            </h3>
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              <AnimatedNumber value={trunkMetrics.active} /> Aktif
            </span>
          </div>

          {trunkMetrics.list.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Tanımlı dış hat (SIP Trunk) bulunmuyor.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
              {trunkMetrics.list.map((tr) => (
                <div
                  key={tr.id}
                  className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        tr.statusKey === "active"
                          ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]"
                          : tr.statusKey === "trying"
                          ? "bg-amber-500 animate-pulse"
                          : "bg-rose-500"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                        {tr.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {tr.host}:{tr.port} • {tr.type.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {tr.activeCallsOnTrunk > 0 && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${lightBg} ${text}`}>
                        {tr.activeCallsOnTrunk} çağrı
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                        tr.statusKey === "active"
                          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                          : tr.statusKey === "trying"
                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                          : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                      }`}
                    >
                      {tr.statusLabel}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Aboneler Canlı Durum */}
        <div className={`xl:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Users size={15} className={text} />
              Abone Canlı Durum Listesi (<AnimatedNumber value={filteredSubscribers.length} />)
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all", label: `Tümü (${subscriberMetrics.total})` },
                { id: "active", label: `Aktif (${subscriberMetrics.active})` },
                { id: "passive", label: `Pasif (${subscriberMetrics.passive})` },
                { id: "busy", label: `Görüşmede (${subscriberMetrics.busy})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSubFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                    subFilter === f.id
                      ? `${bg} text-white shadow-xs`
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Dahili / Ad..."
                  className={`w-32 pl-7 pr-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                />
              </div>
            </div>
          </div>

          {filteredSubscribers.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Seçili filtreyle eşleşen abone bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
              {filteredSubscribers.map((sub) => (
                <div
                  key={sub.id}
                  className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        sub.isBusy
                          ? "bg-amber-500 animate-pulse"
                          : sub.isOnline
                          ? "bg-emerald-500"
                          : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-800 dark:text-white truncate flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{sub.extension}</span>
                        <span className="truncate">{sub.fullName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5 truncate">
                        {sub.deviceLabel === "Mobil" ? <Smartphone size={10} /> : <Monitor size={10} />}
                        <span>{sub.deviceLabel}</span>
                        {sub.ipAddress && <span className="font-mono">• {sub.ipAddress}</span>}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
                      sub.isBusy
                        ? "bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                        : sub.isOnline
                        ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {sub.isBusy ? "Görüşmede" : sub.isOnline ? "Aktif" : "Pasif"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ROW 4: Active Live Calls Snapshot */}
      <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Radio size={15} className={realtimeCalls.length > 0 ? "text-emerald-500 animate-pulse" : text} />
            Şu An Devam Eden Çağrılar (<AnimatedNumber value={realtimeCalls.length} />)
          </h3>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("realtime-calls")}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold ${lightBg} ${text} border ${borderLight} hover:opacity-90 flex items-center gap-1 cursor-pointer`}
            >
              <span>Canlı Çağrı İzlemeye Geç</span>
              <ArrowUpRight size={13} />
            </button>
          )}
        </div>

        {realtimeCalls.length === 0 ? (
          <div className="py-6 rounded-xl bg-slate-50/70 dark:bg-slate-950/40 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400 font-semibold">
            <CheckCircle2 size={15} className="text-emerald-500" />
            <span>Şu anda devam eden aktif çağrı bulunmuyor. Tüm kanallar müsait.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-400">
                  <th className="py-2 px-3">Yön</th>
                  <th className="py-2 px-3">Arayan</th>
                  <th className="py-2 px-3">Aranan / Hedef</th>
                  <th className="py-2 px-3">Aşama</th>
                  <th className="py-2 px-3 text-right">Süre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {realtimeCalls.slice(0, 10).map((c, idx) => (
                  <tr key={c.id || c.channel || idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-bold">
                      {String(c.direction || "").toLowerCase().includes("in") ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <PhoneIncoming size={12} /> Gelen
                        </span>
                      ) : String(c.direction || "").toLowerCase().includes("out") ? (
                        <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                          <PhoneOutgoing size={12} /> Giden
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <PhoneCall size={12} /> Dahili
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-100">
                      {c.caller_name ? `${c.caller_name} (${c.caller_number})` : c.caller_number || "-"}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-600 dark:text-slate-300">
                      {c.callee_name ? `${c.callee_name} (${c.callee_number})` : c.callee_number || "-"}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${text}`}>
                        {c.stage === "ai_talking" ? <Bot size={11} /> : <Headphones size={11} />}
                        {c.stage_label || c.stage || "Aktif"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-700 dark:text-slate-200">
                      {fmtDuration(c.duration_seconds ?? c.duration ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
