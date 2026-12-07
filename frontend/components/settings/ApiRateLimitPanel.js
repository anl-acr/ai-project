import React, { useState, useEffect, useCallback } from "react";
import {
  Gauge,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Plus,
  Trash2,
  Edit3,
  RefreshCw,
  Save,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Ban,
  Unlock,
  Play,
  Sliders,
  X,
  ListFilter,
  Globe
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import TablePagination from "../ui/TablePagination";
import InfoTooltip from "../common/InfoTooltip";

function buildApiBase(backendHost) {
  if (typeof window === "undefined") return `http://${backendHost || "localhost:8000"}`;
  const proto = window.location.protocol || "http:";
  const host = backendHost || window.location.host;
  if (host.startsWith("http://") || host.startsWith("https://")) return host.replace(/\/+$/, "");
  return `${proto}//${host}`;
}

const STRATEGY_OPTIONS = [
  { value: "user_or_ip", label: "Kullanıcı veya IP (Önerilen)" },
  { value: "ip", label: "Sadece İstemci IP Adresi" },
  { value: "tenant_ip", label: "Müşteri (Tenant) + IP" }
];

const HTTP_METHODS = ["ALL", "GET", "POST", "PUT", "PATCH", "DELETE"];

const EMPTY_RULE = {
  id: "",
  name: "",
  path_prefix: "/api/",
  methods: ["ALL"],
  max_requests: 60,
  window_seconds: 60,
  scope: "user_or_ip",
  action: "block",
  enabled: true,
  description: ""
};

export default function ApiRateLimitPanel({ backendHost = "localhost:8000", userPermissions = [] }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const apiBase = buildApiBase(backendHost);

  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("*") ||
    userPermissions.includes("api_rate_limit:write");
  const canDelete =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("*") ||
    userPermissions.includes("api_rate_limit:delete");

  const [activeTab, setActiveTab] = useState("general"); // general | rules | violations | simulator
  const [loading, setLoading] = useState(true);
  const [rulePage, setRulePage] = useState(1);
  const [rulePageSize, setRulePageSize] = useState(25);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [config, setConfig] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [whitelistInput, setWhitelistInput] = useState("");
  const [exemptInput, setExemptInput] = useState("");

  // Rule modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(EMPTY_RULE);

  // Manual block IP form
  const [manualBlockIp, setManualBlockIp] = useState("");
  const [manualBlockMinutes, setManualBlockMinutes] = useState(30);
  const [manualBlockReason, setManualBlockReason] = useState("Şüpheli yoğun API trafiği");

  // Simulator
  const [simPath, setSimPath] = useState("/api/auth/login");
  const [simMethod, setSimMethod] = useState("POST");
  const [simIp, setSimIp] = useState("203.0.113.45");
  const [simUser, setSimUser] = useState("");
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  // Custom Delete Confirmation Modal state
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type: 'rule'|'violations', id?, title, desc }

  const showToast = (msg, kind = "success") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/system/rate-limit/config?violations_limit=150`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setConfig(data.config);
      setTelemetry(data.telemetry);
      setWhitelistInput((data.config?.whitelist_ips || []).join("\n"));
      setExemptInput((data.config?.exempt_prefixes || []).join("\n"));
    } catch (err) {
      showToast(`Hız limiti verileri yüklenemedi: ${err.message}`, "error");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveGeneral = async () => {
    if (!canWrite || !config) return;
    setSaving(true);
    try {
      const payload = {
        ...config,
        whitelist_ips: whitelistInput
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        exempt_prefixes: exemptInput
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      };
      const res = await fetch(`${apiBase}/api/system/rate-limit/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Kaydedilemedi");
      }
      const data = await res.json();
      setConfig(data.config);
      showToast("API hız limiti politikası kaydedildi ve anında devreye alındı.");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const openNewRuleModal = () => {
    setEditingRule({ ...EMPTY_RULE });
    setRuleModalOpen(true);
  };

  const openEditRuleModal = (rule) => {
    setEditingRule({
      ...EMPTY_RULE,
      ...rule,
      methods: Array.isArray(rule.methods) && rule.methods.length ? rule.methods : ["ALL"]
    });
    setRuleModalOpen(true);
  };

  const toggleRuleMethod = (method) => {
    setEditingRule((prev) => {
      const cur = Array.isArray(prev.methods) ? prev.methods : ["ALL"];
      if (method === "ALL") {
        return { ...prev, methods: ["ALL"] };
      }
      const withoutAll = cur.filter((m) => m !== "ALL");
      if (withoutAll.includes(method)) {
        const next = withoutAll.filter((m) => m !== method);
        return { ...prev, methods: next.length ? next : ["ALL"] };
      }
      return { ...prev, methods: [...withoutAll, method] };
    });
  };

  const handleSaveRule = async () => {
    if (!canWrite) return;
    if (!editingRule.name.trim() || !editingRule.path_prefix.trim()) {
      showToast("Kural adı ve yol öneki (path prefix) zorunludur.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/api/system/rate-limit/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editingRule,
          max_requests: Number(editingRule.max_requests) || 60,
          window_seconds: Number(editingRule.window_seconds) || 60
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Kural kaydedilemedi");
      }
      const data = await res.json();
      setConfig(data.config);
      setRuleModalOpen(false);
      showToast("Hız limiti kuralı kaydedildi.");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRuleEnabled = async (rule) => {
    if (!canWrite) return;
    try {
      const res = await fetch(`${apiBase}/api/system/rate-limit/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...rule, enabled: !rule.enabled })
      });
      if (res.ok) {
        const data = await res.json();
        setConfig(data.config);
        showToast(rule.enabled ? "Kural pasif edildi." : "Kural aktif edildi.");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm || !canDelete) return;
    try {
      if (deleteConfirm.type === "rule") {
        const res = await fetch(`${apiBase}/api/system/rate-limit/rules/${encodeURIComponent(deleteConfirm.id)}`, {
          method: "DELETE"
        });
        if (!res.ok) throw new Error("Kural silinemedi");
        const data = await res.json();
        setConfig(data.config);
        showToast("Özel hız limiti kuralı silindi.");
      } else if (deleteConfirm.type === "violations") {
        const res = await fetch(`${apiBase}/api/system/rate-limit/violations`, {
          method: "DELETE"
        });
        if (!res.ok) throw new Error("İhlal geçmişi temizlenemedi");
        await fetchData(true);
        showToast("İhlal kayıtları temizlendi.");
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleteConfirm(null);
    }
  };

  const handleManualBlockIp = async () => {
    if (!canWrite || !manualBlockIp.trim()) return;
    try {
      const res = await fetch(`${apiBase}/api/system/rate-limit/block`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ip: manualBlockIp.trim(),
          minutes: Number(manualBlockMinutes) || 30,
          reason: manualBlockReason.trim() || "Yönetici tarafından manuel engellendi"
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "IP engellenemedi");
      }
      setManualBlockIp("");
      await fetchData(true);
      showToast("IP geçici karantinaya alındı.");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleUnblockIp = async (ip) => {
    if (!canWrite) return;
    try {
      const res = await fetch(`${apiBase}/api/system/rate-limit/unblock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip })
      });
      if (res.ok) {
        await fetchData(true);
        showToast(`${ip} engeli kaldırıldı.`);
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleSimulate = async () => {
    setSimLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/system/rate-limit/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: simPath,
          method: simMethod,
          client_ip: simIp,
          user_id: simUser
        })
      });
      if (!res.ok) throw new Error("Simülasyon çalıştırılamadı");
      const data = await res.json();
      setSimResult(data.simulation);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSimLoading(false);
    }
  };

  if (loading && !config) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        API Hız Limiti verileri yükleniyor...
      </div>
    );
  }

  const counters = telemetry?.counters || {};
  const blockedIps = telemetry?.blocked_ips || [];
  const violations = telemetry?.recent_violations || [];
  const timeline = telemetry?.timeline || [];
  const maxBar = Math.max(1, ...timeline.map((t) => (t.allowed || 0) + (t.blocked || 0)));

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[130] px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2.5 ${
            toast.kind === "error"
              ? "bg-rose-950/95 border-rose-500/40 text-rose-100"
              : "bg-emerald-950/95 border-emerald-500/40 text-emerald-100"
          }`}
        >
          {toast.kind === "error" ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header Card */}
      <div className={"p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm " + borderLight}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={"w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 " + lightBg + " " + text}>
              <Gauge size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Global API Hız Limiti (Rate Limit) Yönetimi
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                    config?.enabled
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {config?.enabled ? "Aktif Koruma" : "Devre Dışı"}
                </span>
                <InfoTooltip
                  title="Global API Rate Limit"
                  text="Tüm /api/* uç noktalarını kayan pencere (sliding window) algoritması ile DDoS, brute-force ve aşırı istek yüküne karşı korur. Asterisk dialplan ve IP telefon oto-provizyon yolları varsayılan olarak muaf tutulur."
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dakikalık genel limit, ani trafik (burst) koruması, endpoint bazlı özel kurallar ve geçici IP karantinası.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchData(true)}
              title="Verileri Yenile"
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} />
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={openNewRuleModal}
                title="Yeni Hız Limiti Kuralı Ekle"
                className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition-colors"
              >
                <Plus size={16} />
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Anlık İstek / Dk</span>
              <Activity size={14} className={text} />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {telemetry?.current_rpm ?? 0}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Toplam izin verilen: {(counters.allowed || 0).toLocaleString("tr-TR")}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Engellenen (429)</span>
              <ShieldAlert size={14} className="text-rose-500" />
            </div>
            <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {(counters.blocked || 0).toLocaleString("tr-TR")}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Son 1 dk: {telemetry?.current_blocked_rpm ?? 0} | İzleme: {counters.logged_only || 0}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Karantinadaki IP</span>
              <Ban size={14} className="text-amber-500" />
            </div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
              {blockedIps.length}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Aktif pencere kovası: {telemetry?.active_buckets ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Aktif Kural</span>
              <ShieldCheck size={14} className="text-emerald-500" />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {(config?.custom_rules || []).filter((r) => r.enabled).length} / {(config?.custom_rules || []).length}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Genel limit: {config?.default_requests_per_minute || 300} / dk
            </div>
          </div>
        </div>

        {/* 15-Minute Mini Traffic Sparkline */}
        {timeline.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Son 15 Dakika API Trafik & 429 Dağılımı (UTC)
              </span>
              <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500">
                <span className="flex items-center gap-1">
                  <span className={"w-2 h-2 rounded-full " + bg} /> İzin Verilen
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Engellenen (429)
                </span>
              </div>
            </div>
            <div className="flex items-end gap-1.5 h-14">
              {timeline.map((pt, i) => {
                const total = (pt.allowed || 0) + (pt.blocked || 0);
                const hPct = Math.max(8, Math.round((total / maxBar) * 100));
                const bPct = total > 0 ? Math.round(((pt.blocked || 0) / total) * 100) : 0;
                return (
                  <div
                    key={i}
                    title={`${pt.minute} — İzin: ${pt.allowed}, Engellenen: ${pt.blocked}`}
                    className="flex-1 flex flex-col justify-end items-center h-full group"
                  >
                    <div
                      style={{ height: `${hPct}%` }}
                      className="w-full rounded-t-md overflow-hidden flex flex-col justify-end bg-slate-200 dark:bg-slate-800"
                    >
                      {bPct > 0 && (
                        <div style={{ height: `${bPct}%` }} className="w-full bg-rose-500" />
                      )}
                      <div style={{ height: `${100 - bPct}%` }} className={"w-full opacity-80 " + bg} />
                    </div>
                    <span className="text-[9px] text-slate-400 mt-1 hidden sm:block">
                      {i % 3 === 0 ? pt.minute : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "general", label: "Genel Politika & Muafiyetler", icon: Sliders },
          { id: "rules", label: `Özel Endpoint Kuralları (${(config?.custom_rules || []).length})`, icon: ListFilter },
          { id: "violations", label: `Canlı İhlaller & Karantina (${violations.length})`, icon: ShieldAlert },
          { id: "simulator", label: "Kural Simülatörü", icon: Play }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={
                "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border " +
                (active
                  ? `${bg} text-white border-transparent shadow-sm`
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800")
              }
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: GENERAL POLICY */}
      {activeTab === "general" && config && (
        <div className={"p-6 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-6 " + borderLight}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Global Hız Limiti Motoru
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Özel bir kurala eşleşmeyen tüm /api/* isteklerine uygulanan temel hız sınırı ayarları.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {config.enabled ? "Motor Aktif" : "Motor Pasif"}
              </span>
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={Boolean(config.enabled)}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className={"w-11 h-6 rounded-full bg-slate-300 dark:bg-slate-700 peer-checked:" + bg + " relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5"} />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Genel Limit (İstek / Dakika)
              </label>
              <input
                type="number"
                min={10}
                max={50000}
                disabled={!canWrite}
                value={config.default_requests_per_minute}
                onChange={(e) =>
                  setConfig({ ...config, default_requests_per_minute: Number(e.target.value) })
                }
                className={"w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " + ring}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Çok sekmeli panel kullanımı için 240–400 arası önerilir.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Ani Trafik Limiti (10 sn Burst)
              </label>
              <input
                type="number"
                min={5}
                max={10000}
                disabled={!canWrite}
                value={config.burst_limit_10s}
                onChange={(e) => setConfig({ ...config, burst_limit_10s: Number(e.target.value) })}
                className={"w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " + ring}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                10 saniyelik mikro pencerede ani bot/flood yükünü keser.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Sayaç Kapsam Stratejisi
              </label>
              <select
                disabled={!canWrite}
                value={config.strategy}
                onChange={(e) => setConfig({ ...config, strategy: e.target.value })}
                className={"w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " + ring}
              >
                {STRATEGY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Aynı ofis NAT arkasındaki temsilcileri ayırmak için Kullanıcı+IP önerilir.
              </p>
            </div>
          </div>

          {/* Auto Quarantine Settings */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h5 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  Otomatik Geçici IP Karantinası
                </h5>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Aynı IP 5 dakika içinde belirlenen eşik kadar 429 ihlali yaparsa otomatik olarak geçici engellenir.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canWrite}
                  checked={Boolean(config.auto_block_enabled)}
                  onChange={(e) => setConfig({ ...config, auto_block_enabled: e.target.checked })}
                  className="rounded"
                />
                <span>Aktif</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  İhlal Eşiği (5 dk içinde)
                </label>
                <input
                  type="number"
                  min={3}
                  max={1000}
                  disabled={!canWrite || !config.auto_block_enabled}
                  value={config.auto_block_threshold}
                  onChange={(e) =>
                    setConfig({ ...config, auto_block_threshold: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Karantina Süresi (Dakika)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  disabled={!canWrite || !config.auto_block_enabled}
                  value={config.auto_block_minutes}
                  onChange={(e) =>
                    setConfig({ ...config, auto_block_minutes: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    checked={Boolean(config.include_headers)}
                    onChange={(e) => setConfig({ ...config, include_headers: e.target.checked })}
                    className="rounded"
                  />
                  <span>X-RateLimit-* HTTP başlıklarını yanıtla</span>
                </label>
              </div>
            </div>
          </div>

          {/* Whitelist & Exempt Prefixes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Beyaz Liste IP / CIDR Adresleri (Her satıra bir adet)
              </label>
              <textarea
                rows={6}
                disabled={!canWrite}
                value={whitelistInput}
                onChange={(e) => setWhitelistInput(e.target.value)}
                placeholder={"127.0.0.1\n::1\n10.0.0.0/8"}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Bu listedeki IP veya CIDR alt ağları hız limitinden tamamen muaf tutulur.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Muaf Endpoint Önekleri (Asterisk, Sağlık, Provizyon)
              </label>
              <textarea
                rows={6}
                disabled={!canWrite}
                value={exemptInput}
                onChange={(e) => setExemptInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Santral çağrı kayıt ve IP telefon kurulum yollarını çıkarmamanız önerilir.
              </p>
            </div>
          </div>

          {canWrite && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveGeneral}
                className={"inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm transition-all disabled:opacity-50 " + bg + " " + hover}
              >
                <Save size={15} />
                <span>{saving ? "Kaydediliyor..." : "Politikayı Kaydet ve Uygula"}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CUSTOM ENDPOINT RULES */}
      {activeTab === "rules" && config && (
        <div className={"p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-4 " + borderLight}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Özel Endpoint Hız Limiti Kuralları
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                En uzun eşleşen yol öneki (longest prefix match) öncelikli olarak uygulanır.
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={openNewRuleModal}
                title="Yeni Hız Limiti Kuralı Ekle"
                className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition-colors"
              >
                <Plus size={16} />
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Durum</th>
                  <th className="py-2.5 px-3">Kural Adı & Yol</th>
                  <th className="py-2.5 px-3">Metod</th>
                  <th className="py-2.5 px-3">Limit / Pencere</th>
                  <th className="py-2.5 px-3">Kapsam</th>
                  <th className="py-2.5 px-3">Aksiyon</th>
                  <th className="py-2.5 px-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {(() => {
                  const allRlRules = config.custom_rules || [];
                  const safeRlPage = Math.min(rulePage, Math.max(1, Math.ceil(allRlRules.length / rulePageSize)));
                  const pagedRlRules = allRlRules.slice((safeRlPage - 1) * rulePageSize, safeRlPage * rulePageSize);
                  return pagedRlRules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => handleToggleRuleEnabled(rule)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          rule.enabled
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {rule.enabled ? "Aktif" : "Pasif"}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">{rule.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{rule.path_prefix}</div>
                      {rule.description && (
                        <div className="text-[10px] text-slate-400 mt-0.5">{rule.description}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {(rule.methods || ["ALL"]).map((m) => (
                          <span
                            key={m}
                            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                      {rule.max_requests} istek / {rule.window_seconds} sn
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                      {rule.scope === "ip"
                        ? "Sadece IP"
                        : rule.scope === "tenant_ip"
                          ? "Tenant + IP"
                          : "Kullanıcı / IP"}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          rule.action === "log_only"
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {rule.action === "log_only" ? "Sadece Logla" : "429 Engelle"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditRuleModal(rule)}
                            title="Düzenle"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 size={14} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                type: "rule",
                                id: rule.id,
                                title: "Hız Limiti Kuralını Sil",
                                desc: `"${rule.name}" (${rule.path_prefix}) kuralı kalıcı olarak silinecektir. Devam etmek istiyor musunuz?`
                              })
                            }
                            title="Sil"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ));
                })()}
                {(config.custom_rules || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                      Henüz özel endpoint kuralı eklenmemiş.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {(config.custom_rules || []).length > 0 && (
            <TablePagination
              currentPage={Math.min(rulePage, Math.max(1, Math.ceil((config.custom_rules || []).length / rulePageSize)))}
              totalItems={(config.custom_rules || []).length}
              pageSize={rulePageSize}
              onPageChange={setRulePage}
              onPageSizeChange={(sz) => {
                setRulePageSize(sz);
                setRulePage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="kural"
              className="-mx-5 -mb-5 mt-3"
            />
          )}
        </div>
      )}

      {/* TAB 3: LIVE VIOLATIONS & QUARANTINED IPS */}
      {activeTab === "violations" && (
        <div className="space-y-5">
          {/* Quarantined IPs + Manual Block */}
          <div className={"p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-4 " + borderLight}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Ban size={15} className="text-rose-500" />
                  Geçici Karantinadaki IP Adresleri ({blockedIps.length})
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Otomatik eşiği aşan veya yönetici tarafından geçici engellenen IP&apos;ler.
                </p>
              </div>
              {canWrite && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={manualBlockIp}
                    onChange={(e) => setManualBlockIp(e.target.value)}
                    placeholder="IP (örn. 198.51.100.24)"
                    className="px-3 py-1.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    value={manualBlockMinutes}
                    onChange={(e) => setManualBlockMinutes(Number(e.target.value))}
                    className="w-20 px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    title="Engel süresi (dakika)"
                  />
                  <button
                    type="button"
                    onClick={handleManualBlockIp}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                  >
                    IP Engelle (dk)
                  </button>
                </div>
              )}
            </div>

            {blockedIps.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 text-center">
                Şu anda geçici karantinada bekleyen IP adresi yok.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {blockedIps.map((b) => (
                  <div
                    key={b.ip}
                    className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black text-rose-600 dark:text-rose-400">
                          {b.ip}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold">
                          {Math.ceil((b.remaining_seconds || 0) / 60)} dk kaldı
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                        {b.reason}
                      </div>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => handleUnblockIp(b.ip)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0"
                      >
                        <Unlock size={12} />
                        <span>Kaldır</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Violations Table */}
          <div className={"p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-4 " + borderLight}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Son Hız Limiti İhlalleri (429 / İzleme)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  En son 500 ihlal gerçek zamanlı bellekte tutulur.
                </p>
              </div>
              {canDelete && violations.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteConfirm({
                      type: "violations",
                      title: "İhlal Geçmişini Temizle",
                      desc: "Bellekteki tüm hız limiti ihlal kayıtları temizlenecektir. Devam etmek istiyor musunuz?"
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold"
                >
                  <Trash2 size={13} />
                  <span>Geçmişi Temizle</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-500">
                    <th className="py-2 px-3">Zaman</th>
                    <th className="py-2 px-3">IP / Kullanıcı</th>
                    <th className="py-2 px-3">İstek</th>
                    <th className="py-2 px-3">Kural</th>
                    <th className="py-2 px-3">Aksiyon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {violations.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                        {v.timestamp ? new Date(v.timestamp).toLocaleString("tr-TR") : "-"}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-200">{v.client_ip}</div>
                        <div className="text-[10px] text-slate-400">
                          Kullanıcı: {v.user_id} | {v.tenant_id}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <span className="font-bold text-slate-700 dark:text-slate-200 mr-1.5">{v.method}</span>
                        <span className="text-slate-600 dark:text-slate-400">{v.path}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{v.rule_name}</div>
                        <div className="text-[10px] text-slate-400">
                          {v.limit} / {v.window_seconds} sn
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            v.action === "log_only"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {v.action === "log_only"
                            ? "Loglandı"
                            : v.action === "temp_blocked"
                              ? "Karantina"
                              : `429 (${v.retry_after}s)`}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {violations.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                        Henüz hız limiti ihlali kaydedilmedi. Tüm trafik normal sınırlar içinde.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RULE SIMULATOR */}
      {activeTab === "simulator" && (
        <div className={"p-6 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-5 " + borderLight}>
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe size={16} className={text} />
              Canlı Kural Eşleşme Simülatörü (Dry-Run)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Herhangi bir API yolu, HTTP metodu ve IP adresi için hangi hız limiti kuralının devreye gireceğini sayaçları etkilemeden test edin.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                HTTP Metodu
              </label>
              <select
                value={simMethod}
                onChange={(e) => setSimMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                API Yolu (Path)
              </label>
              <input
                type="text"
                value={simPath}
                onChange={(e) => setSimPath(e.target.value)}
                placeholder="/api/auth/login"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Test IP Adresi
              </label>
              <input
                type="text"
                value={simIp}
                onChange={(e) => setSimIp(e.target.value)}
                placeholder="203.0.113.45"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              value={simUser}
              onChange={(e) => setSimUser(e.target.value)}
              placeholder="Opsiyonel Kullanıcı ID (boş bırakılırsa anonim/IP)"
              className="max-w-xs w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={simLoading}
              onClick={handleSimulate}
              className={"inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm " + bg + " " + hover}
            >
              <Play size={14} />
              <span>{simLoading ? "Test Ediliyor..." : "Simülasyonu Çalıştır"}</span>
            </button>
          </div>

          {simResult && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 dark:text-white">
                  Eşleşen Kural: {simResult.rule_name}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    simResult.allowed
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {simResult.allowed ? "İZİN VERİLİR" : "429 ENGELLENİR"}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">{simResult.reason}</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-[11px] font-mono">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                  Limit: <b>{simResult.limit}</b>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                  Kalan: <b>{simResult.remaining}</b>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                  Pencere: <b>{simResult.window_seconds}s</b>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70 truncate">
                  Anahtar: <b>{simResult.scope_key || "-"}</b>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT RULE MODAL */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield size={18} className={text} />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {editingRule.id ? "Hız Limiti Kuralını Düzenle" : "Yeni Hız Limiti Kuralı"}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Kural Adı *
                </label>
                <input
                  type="text"
                  value={editingRule.name}
                  onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                  placeholder="Örn: AI Asistan Üretim Koruması"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Endpoint Yol Öneki (Path Prefix) *
                </label>
                <input
                  type="text"
                  value={editingRule.path_prefix}
                  onChange={(e) => setEditingRule({ ...editingRule, path_prefix: e.target.value })}
                  placeholder="/api/ai/"
                  className="w-full px-3 py-2 rounded-xl font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  HTTP Metodları
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {HTTP_METHODS.map((m) => {
                    const selected = (editingRule.methods || []).includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleRuleMethod(m)}
                        className={
                          "px-2.5 py-1 rounded-lg font-mono font-bold text-[11px] border transition-colors " +
                          (selected
                            ? `${bg} text-white border-transparent`
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700")
                        }
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Maksimum İstek
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={editingRule.max_requests}
                    onChange={(e) =>
                      setEditingRule({ ...editingRule, max_requests: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Pencere Süresi (Saniye)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3600}
                    value={editingRule.window_seconds}
                    onChange={(e) =>
                      setEditingRule({ ...editingRule, window_seconds: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sayaç Kapsamı
                  </label>
                  <select
                    value={editingRule.scope}
                    onChange={(e) => setEditingRule({ ...editingRule, scope: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {STRATEGY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Limit Aşımında Aksiyon
                  </label>
                  <select
                    value={editingRule.action}
                    onChange={(e) => setEditingRule({ ...editingRule, action: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="block">429 Too Many Requests Engelle</option>
                    <option value="log_only">Sadece İzle & Logla (Engelleme)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Açıklama
                </label>
                <input
                  type="text"
                  value={editingRule.description}
                  onChange={(e) => setEditingRule({ ...editingRule, description: e.target.value })}
                  placeholder="Kuralın amacı hakkında kısa not..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveRule}
                className={"px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm " + bg + " " + hover}
              >
                {saving ? "Kaydediliyor..." : "Kuralı Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION MODAL */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 transition-opacity">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-center space-y-4 transform transition-all">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center relative">
              <span className="absolute inset-0 rounded-2xl bg-rose-500/20 animate-ping opacity-30" />
              <AlertTriangle size={28} className="text-rose-600 dark:text-rose-400 relative" />
            </div>
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                {deleteConfirm.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                {deleteConfirm.desc}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-colors"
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
