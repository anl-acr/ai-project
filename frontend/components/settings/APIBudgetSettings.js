import React, { useState, useEffect, useMemo } from "react";
import {
  Database,
  DollarSign,
  Plus,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  TrendingUp,
  CreditCard,
  Activity,
  Volume2,
  MessageSquare,
  Cpu,
  Mic,
  AlertTriangle,
  Sliders,
  RotateCcw,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Bot,
  X,
  Check,
  Calendar,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Table as TableIcon,
  Radio,
} from "lucide-react";
import { useTheme } from "../../utils/theme";

const PROVIDERS_META = [
  {
    key: "elevenlabs",
    name: "ElevenLabs",
    shortName: "ElevenLabs",
    subtitle: "Canlı Çeviri & Premium TTS",
    desc: "Canlı çeviri (Scribe Realtime STT + Flash v2.5 TTS) ve doğal Türkçe ses sentezi.",
    icon: Volume2,
    category: "Ses & Canlı Çeviri",
    unitHint: "Canlı API Kotası • Flash v2.5: 0.5 kredi / karakter",
  },
  {
    key: "google",
    name: "Google Gemini",
    shortName: "Google Gemini",
    subtitle: "Live Ses, LLM & QA Analiz",
    desc: "Gemini 2.5 Flash Multimodal Live sesli asistan, çağrı özetleme, duygu ve kalite kontrol.",
    icon: Sparkles,
    category: "Ana AI Motoru",
    unitHint: "~$0.0022 / dk ses • $0.10 / 1M giriş token",
  },
  {
    key: "whatsapp",
    name: "WhatsApp Cloud API",
    shortName: "WhatsApp Cloud",
    subtitle: "Omnichannel Mesajlaşma",
    desc: "0850 işletme hattı, kaçan çağrı otomatik yanıtlayıcı ve toplu kampanya gönderimleri.",
    icon: MessageSquare,
    category: "Mesajlaşma",
    unitHint: "24s Servis Yanıtı: $0.00 (Ücretsiz)",
  },
  {
    key: "openai",
    name: "OpenAI",
    shortName: "OpenAI GPT-4o",
    subtitle: "Alternatif LLM & Whisper STT",
    desc: "GPT-4o dil modelleri, Whisper konuşma tanıma ve alternatif sesli asistan.",
    icon: Bot,
    category: "Alternatif LLM",
    unitHint: "~$0.15 / 1M giriş token • $0.006 / dk STT",
  },
  {
    key: "anthropic",
    name: "Anthropic Claude",
    shortName: "Anthropic Claude",
    subtitle: "Alternatif LLM",
    desc: "İleri düzey mantıksal akıl yürütme ve kurumsal metin analitiği.",
    icon: Cpu,
    category: "Alternatif LLM",
    unitHint: "~$0.80 / 1M giriş token",
  },
  {
    key: "groq",
    name: "Groq LPU",
    shortName: "Groq LPU",
    subtitle: "Düşük Gecikmeli Llama 3",
    desc: "Milisaniye seviyesinde düşük gecikmeli açık kaynak LLM çıkarım motoru.",
    icon: Activity,
    category: "Hızlı Çıkarım",
    unitHint: "~$0.59 / 1M token",
  },
  {
    key: "deepgram",
    name: "Deepgram Nova-2",
    shortName: "Deepgram STT",
    subtitle: "Gerçek Zamanlı STT",
    desc: "Yüksek doğruluklu ve düşük gecikmeli Türkçe konuşma tanıma servisi.",
    icon: Mic,
    category: "Konuşma Tanıma",
    unitHint: "~$0.0043 / dk ses",
  },
];

export default function APIBudgetSettings({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();

  const [budgets, setBudgets] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [hasWritePermission, setHasWritePermission] = useState(true);

  const [viewMode, setViewMode] = useState("cards"); // "cards" | "table"
  const [expandedCards, setExpandedCards] = useState({});
  const [showInactive, setShowInactive] = useState(false);

  // Modal states
  const [addModalProvider, setAddModalProvider] = useState(null);
  const [addAmount, setAddAmount] = useState("10");
  const [addMode, setAddMode] = useState("new_topup");
  const [addInitialSpent, setAddInitialSpent] = useState("0");

  const [editModalProvider, setEditModalProvider] = useState(null);
  const [editLoadedCredit, setEditLoadedCredit] = useState("0");
  const [editSpentCredit, setEditSpentCredit] = useState("0");
  const [editAlertThreshold, setEditAlertThreshold] = useState(80);
  const [editResetPeriod, setEditResetPeriod] = useState(false);

  const [resetConfirmProvider, setResetConfirmProvider] = useState(null);

  // Hard budget guard
  const [hardStopEnabled, setHardStopEnabled] = useState(false);
  const [monthlyLimitUsd, setMonthlyLimitUsd] = useState("100");
  const [monthSpentUsd, setMonthSpentUsd] = useState(0);
  const [guardSaving, setGuardSaving] = useState(false);

  const getProtocol = () =>
    typeof window !== "undefined" && window.location.protocol === "https:" ? "https:" : "http:";

  const showToast = (type, message) => {
    setStatusMsg({ type, text: message });
    setTimeout(() => setStatusMsg(null), 4500);
  };

  const fetchBudgets = async ({ silent = false, forceRefresh = false } = {}) => {
    if (!silent && !forceRefresh) setLoading(true);
    if (forceRefresh) setRefreshing(true);
    try {
      const protocol = getProtocol();
      const qs = forceRefresh ? `refresh=1&t=${Date.now()}` : `t=${Date.now()}`;
      const res = await fetch(`${protocol}//${backendHost}/api/settings/api-budgets?${qs}`);
      if (res.ok) {
        const data = await res.json();
        setBudgets(data || {});
        if (forceRefresh) {
          const elLive = data?.elevenlabs?.live_quota;
          if (elLive) {
            showToast(
              "success",
              `Canlı veriler yenilendi • ElevenLabs (${String(elLive.tier || "").toUpperCase()}): ${Number(
                elLive.remaining || 0
              ).toLocaleString("tr-TR")} / ${Number(elLive.limit || 0).toLocaleString("tr-TR")} Kredi kaldı.`
            );
          } else {
            showToast("success", "Servis kotaları ve tüketim verileri yenilendi.");
          }
        }
      }
    } catch (err) {
      console.error("API budgets fetch error:", err);
      if (forceRefresh) showToast("error", "Canlı veriler alınırken bağlantı hatası oluştu.");
    } finally {
      if (!silent && !forceRefresh) setLoading(false);
      if (forceRefresh) setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchBudgets();
    const protocol = getProtocol();
    fetch(`${protocol}//${backendHost}/api/settings/ai-budget-guard`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setHardStopEnabled(Boolean(d.budget_hard_stop_enabled));
        setMonthlyLimitUsd(String(d.monthly_limit_usd || 100));
        setMonthSpentUsd(Number(d.current_month_spent_usd || 0));
      })
      .catch(() => {});

    const checkPermissions = async () => {
      try {
        const savedUserId =
          typeof window !== "undefined"
            ? localStorage.getItem("current_user_id") || sessionStorage.getItem("current_user_id")
            : null;
        if (!savedUserId || savedUserId === "admin") {
          setHasWritePermission(true);
          return;
        }
        const [usersRes, rolesRes] = await Promise.all([
          fetch(`${protocol}//${backendHost}/api/settings/users`),
          fetch(`${protocol}//${backendHost}/api/settings/roles`),
        ]);
        if (usersRes.ok && rolesRes.ok) {
          const usersData = await usersRes.json();
          const rolesData = await rolesRes.json();
          const currentUser = (usersData || []).find(
            (u) => String(u.id) === String(savedUserId) || String(u.extension) === String(savedUserId)
          );
          if (!currentUser || currentUser.role === "admin" || currentUser.role === "superadmin") {
            setHasWritePermission(true);
            return;
          }
          const userRole = (rolesData || []).find((r) => r.role_code === currentUser.role);
          const perms = userRole?.permissions || [];
          const canWrite =
            perms.includes("api_budgets:write") ||
            perms.includes("api_budgets:access") ||
            perms.includes("api_budgets:read");
          setHasWritePermission(canWrite);
        }
      } catch {
        setHasWritePermission(true);
      }
    };

    checkPermissions();

    const interval = setInterval(() => {
      fetchBudgets({ silent: true });
    }, 30000);
    return () => clearInterval(interval);
  }, [backendHost]);

  const enrichedProviders = useMemo(() => {
    return PROVIDERS_META.map((meta) => {
      const b = budgets[meta.key] || {};
      const loaded = Number(b.loaded_credit || 0);
      const spentExact = Number(b.spent_credit_exact ?? b.spent_credit ?? 0);
      const allTimeCost = Number(b.all_time_cost ?? spentExact);
      const remaining = loaded > 0 ? Math.max(0, loaded - spentExact) : 0;
      const threshold = Number(b.alert_threshold || 80);
      const liveQuota = b.live_quota || null;
      const liveQuotaError = b.live_quota_error || null;

      // Live quota takes visual priority when available (e.g. ElevenLabs real-time subscription API)
      const hasLiveQuota = Boolean(liveQuota && Number(liveQuota.limit || 0) > 0);
      let rawPct = 0;
      if (hasLiveQuota) {
        rawPct = Number(liveQuota.pct || 0);
      } else if (loaded > 0) {
        rawPct = (spentExact / loaded) * 100;
      }
      const usagePct = Math.min(100, Math.round(rawPct * 10) / 10);

      const isQuotaDepleted = Boolean(hasLiveQuota && Number(liveQuota.remaining || 0) <= 0);
      const isBudgetDepleted = loaded > 0 && remaining <= 0.0001;
      const isDepleted = hasLiveQuota ? isQuotaDepleted : isBudgetDepleted;
      const isCritical = !isDepleted && rawPct >= threshold && (hasLiveQuota || loaded > 0);
      const isUnbudgetedUsage = !hasLiveQuota && loaded <= 0 && spentExact > 0;
      const isActive =
        Boolean(b.configured) ||
        Boolean(b.api_key_defined) ||
        hasLiveQuota ||
        loaded > 0 ||
        spentExact > 0 ||
        allTimeCost > 0 ||
        (b.active_agents && b.active_agents.length > 0);

      return {
        ...meta,
        loaded,
        spentExact,
        allTimeCost,
        remaining,
        threshold,
        rawPct,
        usagePct,
        hasLiveQuota,
        isDepleted,
        isCritical,
        isUnbudgetedUsage,
        isActive,
        userConfigured: Boolean(b.user_configured),
        lastTopupAt: b.last_topup_at || null,
        lastTopupDisplay: b.last_topup_display || null,
        configured: Boolean(b.configured),
        apiKeyDefined: Boolean(b.api_key_defined),
        activeAgents: Array.isArray(b.active_agents) ? b.active_agents : [],
        dailyBurnRate: Number(b.daily_burn_rate || 0),
        estimatedDaysLeft: Number(b.estimated_days_left ?? 999),
        lastUpdated: b.last_updated || null,
        liveQuota,
        liveQuotaError,
        metrics: b.metrics || {},
        breakdown: Array.isArray(b.breakdown) ? b.breakdown : [],
      };
    });
  }, [budgets]);

  const activeProviders = useMemo(
    () => enrichedProviders.filter((p) => p.isActive),
    [enrichedProviders]
  );
  const inactiveProviders = useMemo(
    () => enrichedProviders.filter((p) => !p.isActive),
    [enrichedProviders]
  );

  const summary = useMemo(() => {
    let totalLoaded = 0;
    let totalSpent = 0;
    let totalRemaining = 0;
    let totalDailyBurn = 0;
    let totalCalls = 0;
    let totalAudioMinutes = 0;
    let totalTokens = 0;
    const criticalServices = [];
    const depletedServices = [];

    enrichedProviders.forEach((p) => {
      totalLoaded += p.loaded;
      totalSpent += p.spentExact;
      totalRemaining += p.remaining;
      totalDailyBurn += p.dailyBurnRate;
      if (p.key === "google") {
        totalCalls += Number(p.metrics.call_count || 0);
        totalAudioMinutes += Number(p.metrics.audio_minutes || 0);
      }
      totalTokens += Number(p.metrics.estimated_tokens || 0);

      if (p.isDepleted) depletedServices.push(p);
      else if (p.isCritical) criticalServices.push(p);
    });

    const elProv = enrichedProviders.find((p) => p.key === "elevenlabs");
    return {
      totalLoaded,
      totalSpent,
      totalRemaining,
      totalDailyBurn,
      totalCalls,
      totalAudioMinutes,
      totalTokens,
      criticalServices,
      depletedServices,
      alertCount: depletedServices.length + criticalServices.length,
      elevenlabsLive: elProv?.hasLiveQuota ? elProv.liveQuota : null,
    };
  }, [enrichedProviders]);

  const formatSpendDisplay = (exactVal) => {
    const num = Number(exactVal || 0);
    if (num === 0) return "$0.00";
    if (num < 1) return `$${num.toFixed(4)}`;
    return `$${num.toFixed(2)}`;
  };

  const formatBalanceDisplay = (loadedVal, remVal, spentVal) => {
    const ld = Number(loadedVal || 0);
    const rem = Number(remVal || 0);
    const sp = Number(spentVal || 0);
    if (ld <= 0) return "$0.00";
    if (sp > 0 && sp < 0.05) return `$${rem.toFixed(4)}`;
    return `$${rem.toFixed(2)}`;
  };

  const toggleExpand = (key) => {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenAddModal = (prov) => {
    setAddModalProvider(prov);
    setAddAmount(prov.loaded > 0 ? String(prov.loaded) : prov.key === "elevenlabs" ? "6" : "10");
    setAddMode("new_topup");
    setAddInitialSpent("0");
  };

  const handleConfirmAddCredit = async () => {
    if (!addModalProvider) return;
    const val = parseFloat(addAmount);
    const initSpentVal = parseFloat(addInitialSpent || "0");
    if (isNaN(val) || val <= 0) {
      showToast("error", "Lütfen geçerli bir paket / ücret yükleme tutarı girin.");
      return;
    }
    setSaving(true);
    try {
      const protocol = getProtocol();
      const res = await fetch(`${protocol}//${backendHost}/api/settings/api-budgets/service`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: addModalProvider.key,
          action: addMode,
          loaded_credit: addMode === "new_topup" ? val : undefined,
          add_amount: addMode === "add_credit" ? val : undefined,
          spent_credit: addMode === "new_topup" ? (isNaN(initSpentVal) ? 0 : initSpentVal) : undefined,
          reset_period: addMode === "new_topup",
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setBudgets(updated.budgets || {});
        showToast(
          "success",
          addMode === "new_topup"
            ? `${addModalProvider.shortName} için $${val.toFixed(2)} yeni yükleme kaydedildi.`
            : `${addModalProvider.shortName} paketine +$${val.toFixed(2)} eklendi.`
        );
        setAddModalProvider(null);
      } else {
        showToast("error", "Yükleme kaydedilirken hata oluştu.");
      }
    } catch {
      showToast("error", "Sunucuya bağlanılamadı.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenEditModal = (prov) => {
    setEditModalProvider(prov);
    setEditLoadedCredit(String(prov.loaded));
    setEditSpentCredit(String(Number(prov.spentExact.toFixed(4))));
    setEditAlertThreshold(prov.threshold);
    setEditResetPeriod(false);
  };

  const handleConfirmEditBudget = async () => {
    if (!editModalProvider) return;
    const loadedVal = parseFloat(editLoadedCredit);
    const spentVal = parseFloat(editSpentCredit);
    if (isNaN(loadedVal) || loadedVal < 0 || isNaN(spentVal) || spentVal < 0) {
      showToast("error", "Lütfen geçerli bütçe ve tüketim değerleri girin.");
      return;
    }
    setSaving(true);
    try {
      const protocol = getProtocol();
      const res = await fetch(`${protocol}//${backendHost}/api/settings/api-budgets/service`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: editModalProvider.key,
          action: "set_budget",
          loaded_credit: loadedVal,
          spent_credit: spentVal,
          alert_threshold: Number(editAlertThreshold) || 80,
          reset_period: editResetPeriod,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setBudgets(updated.budgets || {});
        showToast("success", `${editModalProvider.shortName} bütçe ve eşik ayarları güncellendi.`);
        setEditModalProvider(null);
      } else {
        showToast("error", "Bütçe güncellenemedi.");
      }
    } catch {
      showToast("error", "Sunucuya bağlanılamadı.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmResetSpent = async () => {
    if (!resetConfirmProvider) return;
    setSaving(true);
    try {
      const protocol = getProtocol();
      const res = await fetch(`${protocol}//${backendHost}/api/settings/api-budgets/service`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: resetConfirmProvider.key,
          action: "reset_spent",
          reset_period: true,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setBudgets(updated.budgets || {});
        showToast("success", `${resetConfirmProvider.shortName} tüketim sayacı $0.00 olarak sıfırlandı.`);
        setResetConfirmProvider(null);
      } else {
        showToast("error", "Tüketim sıfırlanamadı.");
      }
    } catch {
      showToast("error", "Sunucuya bağlanılamadı.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHardGuard = async () => {
    setGuardSaving(true);
    try {
      const protocol = getProtocol();
      const r = await fetch(`${protocol}//${backendHost}/api/settings/ai-budget-guard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          budget_hard_stop_enabled: hardStopEnabled,
          monthly_limit_usd: Number(monthlyLimitUsd) || 0,
        }),
      });
      if (r.ok) showToast("success", "Aylık sert AI bütçe koruması kaydedildi.");
      else showToast("error", "Ayar kaydedilemedi.");
    } catch {
      showToast("error", "Sunucuya bağlanılamadı.");
    } finally {
      setGuardSaving(false);
    }
  };

  const getStatusMeta = (prov) => {
    if (prov.isDepleted) {
      return {
        label: "Kota / Paket Bitti",
        cls: "bg-rose-600 text-white border-rose-600 animate-pulse",
      };
    }
    if (prov.isCritical) {
      return {
        label: `Kritik (%${prov.usagePct})`,
        cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      };
    }
    if (prov.hasLiveQuota) {
      return {
        label: `${String(prov.liveQuota.tier || "aktif").toUpperCase()} • Canlı API`,
        cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
      };
    }
    if (prov.loaded > 0) {
      return {
        label: "Paket Aktif",
        cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
      };
    }
    if (prov.apiKeyDefined || prov.configured) {
      return {
        label: "API Bağlı",
        cls: `${lightBg} ${text} ${borderLight}`,
      };
    }
    return {
      label: "Pasif",
      cls: "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700",
    };
  };

  if (loading) {
    return (
      <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
        <div className={`w-8 h-8 border-4 ${border} border-t-transparent rounded-full animate-spin`} />
        <span className="text-xs font-bold uppercase tracking-wider">
          Canlı API Kotaları ve Tüketim Verileri Yükleniyor...
        </span>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      {/* Compact Header + Live Refresh & View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-2xl ${lightBg} ${text} border ${borderLight} shadow-sm`}>
            <Database size={20} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              API Bütçe ve Tüketim
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aktif AI ve iletişim servislerinin canlı kredi kotaları, kalan bakiyeleri ve bütçe koruması.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => fetchBudgets({ forceRefresh: true })}
            title="ElevenLabs ve tüm servislerin canlı kotalarını anında yeniden sorgula"
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            <span>Canlı Yenile</span>
          </button>

          <div className="flex items-center bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "cards"
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <LayoutGrid size={13} />
              <span>Kartlar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "table"
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <TableIcon size={13} />
              <span>Özet Tablo</span>
            </button>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {statusMsg && (
        <div
          className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 ${
            statusMsg.type === "success"
              ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            {statusMsg.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{statusMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Critical / Depleted Banner (Only shown when action is needed) */}
      {summary.alertCount > 0 && (
        <div
          className={`px-4 py-3.5 rounded-2xl border flex items-center gap-3 ${
            summary.depletedServices.length > 0
              ? "bg-rose-50/90 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
              : "bg-amber-50/90 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800"
          }`}
        >
          <div
            className={`p-2 rounded-xl shrink-0 text-white ${
              summary.depletedServices.length > 0 ? "bg-rose-600 animate-pulse" : "bg-amber-500"
            }`}
          >
            <AlertTriangle size={18} />
          </div>
          <div className="text-xs leading-relaxed">
            {summary.depletedServices.length > 0 && (
              <span className="font-extrabold text-rose-700 dark:text-rose-300 mr-2">
                Kotası/Paketi Biten: {summary.depletedServices.map((s) => s.shortName).join(", ")}.
              </span>
            )}
            {summary.criticalServices.length > 0 && (
              <span className="font-bold text-amber-800 dark:text-amber-300">
                Kritik Eşikte:{" "}
                {summary.criticalServices.map((s) => `${s.shortName} (%${s.usagePct})`).join(", ")}.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Top Compact 4-Column Overview Strip (3 KPIs + Monthly Hard Stop Guard) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: ElevenLabs Live Quota (if active) OR Remaining Package Balance */}
        {(() => {
          const elLive = summary.elevenlabsLive;
          const kpi1Pct = elLive
            ? Math.min(100, Math.max(0, Number(elLive.pct || 0)))
            : summary.totalLoaded > 0
            ? Math.min(100, Math.round((summary.totalSpent / summary.totalLoaded) * 1000) / 10)
            : 0;
          const kpi1BarCls =
            kpi1Pct >= 90 ? "bg-rose-500" : kpi1Pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
          return (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    {elLive ? "ElevenLabs Canlı Kota" : "Kalan Paket Bakiyesi"}
                  </span>
                  {elLive ? (
                    <>
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                        {Number(elLive.remaining || 0).toLocaleString("tr-TR")}{" "}
                        <span className="text-xs font-bold text-slate-400">
                          / {Number(elLive.limit || 0).toLocaleString("tr-TR")} Kredi
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
                        {String(elLive.tier || "").toUpperCase()} • ~{elLive.est_flash_minutes || 0} dk Flash
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {formatBalanceDisplay(summary.totalLoaded, summary.totalRemaining, summary.totalSpent)}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Tanımlı bütçe: ${summary.totalLoaded.toFixed(2)}
                      </span>
                    </>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40 shrink-0">
                  {elLive ? <Radio size={18} /> : <DollarSign size={18} />}
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <span>Kullanım Oranı</span>
                  <span className={kpi1Pct >= 80 ? "text-rose-500" : "text-slate-600 dark:text-slate-300"}>
                    %{kpi1Pct}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${kpi1BarCls}`}
                    style={{ width: `${kpi1Pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* KPI 2: Period Spent */}
        {(() => {
          const kpi2Pct =
            summary.totalLoaded > 0
              ? Math.min(100, Math.round((summary.totalSpent / summary.totalLoaded) * 1000) / 10)
              : 0;
          const kpi2BarCls =
            kpi2Pct >= 90 ? "bg-rose-500" : kpi2Pct >= 75 ? "bg-amber-500" : bg;
          return (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    Dönem Harcaması
                  </span>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {formatSpendDisplay(summary.totalSpent)}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
                    {summary.totalLoaded > 0
                      ? `Kalan: ${formatBalanceDisplay(summary.totalLoaded, summary.totalRemaining, summary.totalSpent)} • ~${formatSpendDisplay(summary.totalDailyBurn)}/gün`
                      : `Günlük ort. ~${formatSpendDisplay(summary.totalDailyBurn)} / gün`}
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl ${lightBg} ${text} border ${borderLight} shrink-0`}>
                  <TrendingUp size={18} />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <span>Paket Kullanımı</span>
                  <span className="text-slate-600 dark:text-slate-300">%{kpi2Pct}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${kpi2BarCls}`}
                    style={{ width: `${kpi2Pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* KPI 3: Active Services & AI Traffic */}
        {(() => {
          const kpi3Pct =
            enrichedProviders.length > 0
              ? Math.round((activeProviders.length / enrichedProviders.length) * 100)
              : 0;
          return (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    Aktif Servis & Trafik
                  </span>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {activeProviders.length}{" "}
                    <span className="text-xs font-bold text-slate-400">/ {enrichedProviders.length} Servis</span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
                    {summary.totalCalls} AI Çağrı ({summary.totalAudioMinutes.toFixed(1)} dk)
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl ${lightBg} ${text} border ${borderLight} shrink-0`}>
                  <Sparkles size={18} />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <span>Aktiflik Oranı</span>
                  <span className="text-slate-600 dark:text-slate-300">%{kpi3Pct}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${bg}`}
                    style={{ width: `${kpi3Pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* KPI 4: Compact Monthly Hard Budget Stop */}
        {(() => {
          const limNum = Number(monthlyLimitUsd || 0);
          const kpi4Pct =
            limNum > 0 ? Math.min(100, Math.round((monthSpentUsd / limNum) * 1000) / 10) : 0;
          const kpi4BarCls =
            kpi4Pct >= 90 ? "bg-rose-500" : kpi4Pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
          return (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShieldCheck size={14} className={hardStopEnabled ? text : "text-slate-400"} />
                  <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider truncate">
                    Sert Bütçe Koruması
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!hasWritePermission}
                  onClick={() => hasWritePermission && setHardStopEnabled((v) => !v)}
                  title="Aylık limit aşılınca yeni AI çağrılarını canlı temsilciye aktar"
                  className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer ${
                    hardStopEnabled ? bg : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                      hardStopEnabled ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={monthlyLimitUsd}
                    onChange={(e) => setMonthlyLimitUsd(e.target.value)}
                    disabled={!hasWritePermission}
                    className="w-full pl-6 pr-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                {hasWritePermission && (
                  <button
                    type="button"
                    disabled={guardSaving}
                    onClick={handleSaveHardGuard}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white ${bg} ${hover} disabled:opacity-50 cursor-pointer shrink-0`}
                  >
                    Kaydet
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <span className="truncate">Bu ay: ${monthSpentUsd.toFixed(4)}</span>
                  <span className="text-slate-600 dark:text-slate-300 shrink-0">%{kpi4Pct}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${kpi4BarCls}`}
                    style={{ width: `${kpi4Pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* MAIN VIEW: CARDS MODE */}
      {viewMode === "cards" ? (
        <div className="space-y-5">
          {activeProviders.length === 0 ? (
            <div className="p-8 bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-center space-y-2">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Henüz aktif API servisi bulunamadı
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Yapay Zeka API Ayarları ekranından anahtar tanımlayabilir veya aşağıdaki pasif servislerden bütçe ekleyebilirsiniz.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {activeProviders.map((prov) => {
                const IconComponent = prov.icon || Database;
                const badge = getStatusMeta(prov);
                const isExpanded = Boolean(expandedCards[prov.key]);

                return (
                  <div
                    key={prov.key}
                    className={`p-5 bg-white dark:bg-slate-900 border rounded-2xl shadow-sm flex flex-col gap-4 transition-all ${
                      prov.isDepleted
                        ? "border-rose-400 dark:border-rose-700 ring-2 ring-rose-500/15"
                        : prov.isCritical
                        ? "border-amber-300 dark:border-amber-700/80"
                        : "border-slate-200/80 dark:border-slate-800"
                    }`}
                  >
                    {/* Card Header: Icon, Name, Badge & Compact Actions */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`p-2.5 rounded-xl shrink-0 border ${
                            prov.isDepleted
                              ? "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800"
                              : `${lightBg} ${text} ${borderLight}`
                          }`}
                        >
                          <IconComponent size={19} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                              {prov.name}
                            </h3>
                            <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full border ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {prov.subtitle}
                          </p>
                        </div>
                      </div>

                      {hasWritePermission && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(prov)}
                            title="Bütçe ve Uyarı Eşiğini Düzenle"
                            className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer"
                          >
                            <Sliders size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetConfirmProvider(prov)}
                            title="Dönem Tüketimini Sıfırla ($0.00)"
                            className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 flex items-center justify-center transition-all cursor-pointer"
                          >
                            <RotateCcw size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAddModal(prov)}
                            title={`${prov.shortName} İçin Paket / Bakiye Yükle`}
                            className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition-all cursor-pointer"
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Live Quota Diagnostic Warning (e.g. Missing User: Read permission) */}
                    {prov.liveQuotaError && (
                      <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                        <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                        <span>{prov.liveQuotaError}</span>
                      </div>
                    )}

                    {/* Primary Metrics Block — Live API Quota FIRST (ElevenLabs), otherwise USD Budget */}
                    {prov.hasLiveQuota ? (
                      <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800/80 space-y-3">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              Kalan Kredi
                            </span>
                            <span
                              className={`text-lg font-black mt-0.5 block ${
                                prov.isDepleted
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {Number(prov.liveQuota.remaining || 0).toLocaleString("tr-TR")}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              Kullanılan / Kota
                            </span>
                            <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100 mt-1 block">
                              {Number(prov.liveQuota.used || 0).toLocaleString("tr-TR")}{" "}
                              <span className="text-slate-400 font-semibold">
                                / {Number(prov.liveQuota.limit || 0).toLocaleString("tr-TR")}
                              </span>
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              Tahmini Süre
                            </span>
                            <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100 mt-1 block">
                              ~{prov.liveQuota.est_flash_minutes || 0} dk
                              <span className="text-[10px] font-normal text-slate-400 block">
                                Flash v2.5 (Std: ~{prov.liveQuota.est_std_minutes || 0} dk)
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1.5">
                            <Calendar size={12} className={text} />
                            <span>
                              Yenilenme:{" "}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {prov.liveQuota.next_reset_display || "Belirtilmedi"}
                              </strong>
                            </span>
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Canlı Sorgu{prov.liveQuota.fetched_at ? ` • ${prov.liveQuota.fetched_at.slice(11, 16)}` : ""}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800/80">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            Tanımlı Paket
                          </span>
                          <span className="text-base font-black text-slate-800 dark:text-slate-100 mt-0.5 block">
                            ${prov.loaded.toFixed(2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            Harcanan
                          </span>
                          <span
                            className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5 block"
                            title={`Hassas: $${prov.spentExact.toFixed(6)}`}
                          >
                            {formatSpendDisplay(prov.spentExact)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">
                            Kalan Bakiye
                          </span>
                          <span
                            className={`text-base font-black mt-0.5 block ${
                              prov.isDepleted
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {prov.loaded > 0
                              ? formatBalanceDisplay(prov.loaded, prov.remaining, prov.spentExact)
                              : prov.key === "whatsapp"
                              ? "Ücretsiz"
                              : "—"}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Clean Single Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span
                          className={
                            prov.isDepleted || prov.isCritical
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-slate-600 dark:text-slate-400"
                          }
                        >
                          {prov.hasLiveQuota
                            ? `Canlı Kota Kullanımı: %${prov.usagePct}`
                            : prov.loaded > 0
                            ? `Paket Kullanımı: %${prov.usagePct} (Eşik: %${prov.threshold})`
                            : prov.spentExact > 0
                            ? `Bütçe girilmedi • Harcama: ${formatSpendDisplay(prov.spentExact)}`
                            : "Tüketim bekleniyor"}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Clock size={11} />
                          {prov.isDepleted
                            ? "Tükendi"
                            : prov.hasLiveQuota
                            ? `${Number(prov.liveQuota.remaining || 0).toLocaleString("tr-TR")} Kredi Kaldı`
                            : prov.loaded > 0 && prov.estimatedDaysLeft < 999
                            ? `~${prov.estimatedDaysLeft} Gün Yeterli`
                            : prov.dailyBurnRate > 0
                            ? `~${formatSpendDisplay(prov.dailyBurnRate)}/gün`
                            : "Sabit"}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            prov.isDepleted || prov.rawPct >= 90
                              ? "bg-rose-500"
                              : prov.isCritical || prov.rawPct >= 75
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                          }`}
                          style={{ width: `${prov.usagePct}%` }}
                        />
                      </div>
                    </div>

                    {/* Expandable Details Footer */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => toggleExpand(prov.key)}
                        className="w-full flex items-center justify-between text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <span>Kullanım Detayları & Birimler</span>
                          {prov.lastTopupDisplay && (
                            <span className="text-[10px] font-medium text-slate-400">
                              • Son yükleme: {prov.lastTopupDisplay}
                            </span>
                          )}
                        </span>
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>

                      {isExpanded && (
                        <div className="mt-3 space-y-3 pt-2 border-t border-slate-100/80 dark:border-slate-800/60">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {prov.breakdown.map((item, idx) => (
                              <div
                                key={idx}
                                className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between gap-2"
                              >
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {item.label}
                                </span>
                                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 shrink-0">
                                  {item.value}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold uppercase">Kullananlar:</span>
                              {prov.activeAgents.length > 0 ? (
                                prov.activeAgents.map((agName, idx) => (
                                  <span
                                    key={idx}
                                    className={`px-2 py-0.5 rounded-md font-bold ${lightBg} ${text} border ${borderLight}`}
                                  >
                                    {agName}
                                  </span>
                                ))
                              ) : prov.key === "whatsapp" ? (
                                <span className="px-2 py-0.5 rounded-md font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400">
                                  Ortak Gelen Kutusu
                                </span>
                              ) : prov.key === "elevenlabs" ? (
                                <span className={`px-2 py-0.5 rounded-md font-bold ${lightBg} ${text} border ${borderLight}`}>
                                  Canlı Çeviri & Ses Sentezi
                                </span>
                              ) : (
                                <span className="italic">Atanmış AI temsilci yok</span>
                              )}
                            </div>
                            <span>{prov.unitHint}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsible Inactive / Unconfigured Services Drawer */}
          {inactiveProviders.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowInactive((v) => !v)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    Kurulmamış / Pasif Servisler ({inactiveProviders.length})
                  </span>
                  <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                    {inactiveProviders.map((p) => p.shortName).join(" • ")}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-400 flex items-center gap-1 shrink-0">
                  <span>{showInactive ? "Gizle" : "Göster"}</span>
                  {showInactive ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </span>
              </button>

              {showInactive && (
                <div className="px-5 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {inactiveProviders.map((prov) => {
                    const IconComponent = prov.icon || Database;
                    return (
                      <div
                        key={prov.key}
                        className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800/70 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                              <IconComponent size={16} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
                                {prov.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                API Anahtarı Tanımsız • {prov.unitHint}
                              </div>
                            </div>
                          </div>
                          {hasWritePermission && (
                            <button
                              type="button"
                              onClick={() => handleOpenAddModal(prov)}
                              title={`${prov.shortName} İçin Bütçe Tanımla`}
                              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition-all cursor-pointer"
                            >
                              <Plus size={16} />
                            </button>
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                            <span>Kullanım</span>
                            <span>%{prov.usagePct}</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200/70 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${prov.usagePct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* MAIN VIEW: SUMMARY TABLE MODE */
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider bg-slate-50/60 dark:bg-slate-950/40">
                  <th className="py-3 px-5">Servis</th>
                  <th className="py-3 px-4">Durum</th>
                  <th className="py-3 px-4">Canlı Kota / Trafik</th>
                  <th className="py-3 px-4">Tanımlı Paket</th>
                  <th className="py-3 px-4">Harcanan</th>
                  <th className="py-3 px-4">Kalan</th>
                  {hasWritePermission && <th className="py-3 px-5 text-right">İşlem</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {enrichedProviders.map((p) => {
                  const badge = getStatusMeta(p);
                  return (
                    <tr
                      key={p.key}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors ${
                        !p.isActive ? "opacity-60" : ""
                      }`}
                    >
                      <td className="py-3 px-5 font-bold text-slate-900 dark:text-white">
                        {p.name}
                        <span className="block text-[10px] font-normal text-slate-400">{p.subtitle}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-medium min-w-[200px]">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span>
                              {p.hasLiveQuota ? (
                                <>
                                  {Number(p.liveQuota.used || 0).toLocaleString("tr-TR")} /{" "}
                                  {Number(p.liveQuota.limit || 0).toLocaleString("tr-TR")} Kredi
                                </>
                              ) : p.key === "whatsapp" ? (
                                <>{p.metrics.chat_messages || 0} Mesaj</>
                              ) : (
                                <>
                                  {p.metrics.call_count || 0} Çağrı ({p.metrics.audio_minutes || 0} dk)
                                </>
                              )}
                            </span>
                            <span
                              className={`text-[11px] font-extrabold shrink-0 ${
                                p.isDepleted || p.rawPct >= 90
                                  ? "text-rose-500"
                                  : p.isCritical || p.rawPct >= 75
                                  ? "text-amber-500"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              %{p.usagePct}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                p.isDepleted || p.rawPct >= 90
                                  ? "bg-rose-500"
                                  : p.isCritical || p.rawPct >= 75
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, p.usagePct))}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                        ${p.loaded.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 font-bold text-rose-600 dark:text-rose-400">
                        {formatSpendDisplay(p.spentExact)}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                        {p.hasLiveQuota
                          ? `${Number(p.liveQuota.remaining || 0).toLocaleString("tr-TR")} Kredi`
                          : p.loaded > 0
                          ? formatBalanceDisplay(p.loaded, p.remaining, p.spentExact)
                          : "—"}
                      </td>
                      {hasWritePermission && (
                        <td className="py-3 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(p)}
                              title="Düzenle"
                              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                            >
                              <Sliders size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenAddModal(p)}
                              title={`${p.shortName} İçin Paket / Bakiye Yükle`}
                              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Plus size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: Add Credit / Package Top-up */}
      {addModalProvider && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${bg} text-white`}>
                  <Plus size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {addModalProvider.shortName} — Paket / Bakiye Yükle
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Platforma yüklediğiniz tutarı tanımlayın.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddModalProvider(null)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setAddMode("new_topup")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    addMode === "new_topup"
                      ? `${lightBg} ${border}`
                      : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Yeni Dönem / Paket Başlat (Önerilen)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Sayacı şu andan başlatır, bundan sonraki tüketimleri bu paketten düşer.
                  </div>
                </button>

                {addModalProvider.loaded > 0 && (
                  <button
                    type="button"
                    onClick={() => setAddMode("add_credit")}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      addMode === "add_credit"
                        ? `${lightBg} ${border}`
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Mevcut Pakete Ek Bakiye Ekle
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Mevcut tüketimi sıfırlamadan bütçeyi artırır.
                    </div>
                  </button>
                )}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Hızlı Tutar ($ USD)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {(addModalProvider.key === "elevenlabs"
                    ? ["6", "22", "99", "299", "990"]
                    : ["5", "10", "20", "50", "100"]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAddAmount(preset)}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                        addAmount === preset
                          ? `${bg} text-white border-transparent shadow-sm`
                          : "bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  {addMode === "new_topup" ? "Paket Tutarı ($ USD)" : "Eklenecek Tutar ($ USD)"}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={addAmount}
                  onChange={(e) => setAddAmount(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              {addMode === "new_topup" && (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Başlangıç Harcaması ($ USD — Opsiyonel)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    value={addInitialSpent}
                    onChange={(e) => setAddInitialSpent(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAddModalProvider(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmAddCredit}
                className={`px-5 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold shadow-md flex items-center gap-1.5 disabled:opacity-50 cursor-pointer`}
              >
                <Check size={15} />
                <span>{addMode === "new_topup" ? "Kaydet" : "Ekle"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit Budget & Alert Threshold */}
      {editModalProvider && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                  <Sliders size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {editModalProvider.shortName} — Bütçe & Eşik
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Paket limitini ve kritik uyarı eşiğini düzenleyin.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModalProvider(null)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Toplam Paket Bütçesi ($ USD)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={editLoadedCredit}
                  onChange={(e) => setEditLoadedCredit(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Harcanan Tutar ($ USD)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  value={editSpentCredit}
                  onChange={(e) => setEditSpentCredit(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editResetPeriod}
                  onChange={(e) => setEditResetPeriod(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Son yükleme tarihini şu an olarak güncelle
                </span>
              </label>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Kritik Uyarı Eşiği
                  </label>
                  <span className={`text-xs font-extrabold ${text}`}>%{editAlertThreshold}</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="95"
                  step="5"
                  value={editAlertThreshold}
                  onChange={(e) => setEditAlertThreshold(Number(e.target.value))}
                  className="w-full cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditModalProvider(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmEditBudget}
                className={`px-5 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold shadow-md flex items-center gap-1.5 disabled:opacity-50 cursor-pointer`}
              >
                <Check size={15} />
                <span>Kaydet</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Custom Reset Confirmation Modal (Per AGENTS.md Custom Modal Rule) */}
      {resetConfirmProvider && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[210] flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 text-center space-y-4 animate-in zoom-in-95 duration-150">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400 animate-pulse">
              <ShieldAlert size={28} />
            </div>
            <div className="space-y-1.5">
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                Dönem Tüketimini Sıfırla
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-200">
                  {resetConfirmProvider.shortName}
                </strong>{" "}
                tüketim sayacını şu andan itibaren <strong>$0.00</strong> olarak sıfırlamak istediğinize emin misiniz?
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setResetConfirmProvider(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmResetSpent}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-md transition-all disabled:opacity-50 cursor-pointer"
              >
                Sıfırla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
