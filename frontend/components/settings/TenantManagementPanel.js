import React, { useState, useEffect } from "react";
import { Building2, Plus, Trash2, Edit3, Shield, CheckCircle, AlertTriangle, Calendar, Clock, Lock, ShieldAlert, Key, Bot, PhoneCall, Cpu, Network, GitMerge, PhoneOutgoing, Users, Volume2, BookOpen, Ban, MapPin, Briefcase, Zap, Copy, Check } from "lucide-react";
import { getApiBaseUrl } from "../../utils/apiHost";
import { useTheme } from "../../utils/theme";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useLicenseQuotaGuard } from "../../utils/useLicenseQuotaGuard";

const PROVIDER_LABELS = {
  google: "Google Gemini",
  deepgram: "Deepgram Nova-2",
  openai: "OpenAI (Whisper / TTS / GPT-4o)",
  elevenlabs: "ElevenLabs (Scribe / Turbo / ConvAI)",
  anthropic: "Anthropic Claude",
  groq: "Groq (Llama 3 / LPU)"
};

const DEFAULT_TENANTS = [
  { 
    id: "tenant-default", tenant_num_id: 100, name: "Ana Müşteri (Varsayılan)", code: "default", status: "active", license_expires_at: "", license_key: "AIDA-DEFAULT-ENTERPRISE-2026", plan_tier: "enterprise",
    max_concurrent_calls: 4,
    max_agents: 50, max_rag_docs: 500, max_scenarios: 50,
    allowed_stt_providers: ["google", "deepgram", "openai", "elevenlabs"],
    allowed_tts_providers: ["google", "elevenlabs", "openai"],
    allowed_llm_providers: ["google", "elevenlabs", "openai", "anthropic", "groq"],
    max_users: 100, max_announcements: 50, max_queues: 50, max_queue_agents: 25, max_tunnel_users: 9999, max_inbound_rules: 100, max_outbound_rules: 100, max_pickup_groups: 20, max_subscriber_groups: 20, max_phonebook_contacts: 2000, max_trunks: 20, max_conference_rooms: 20, max_emergency_alerts: 50, max_speed_dials: 100, max_blacklist_entries: 500, max_locations: 20, max_departments: 30,
    max_call_flows: 50, max_dialers: 20
  },
  { 
    id: "tenant-test-teknoloji", tenant_num_id: 101, name: "Test Teknoloji", code: "test-teknoloji", status: "active", license_expires_at: "2026-12-31", license_key: "AIDA-78B1-99F4-2026", plan_tier: "professional",
    max_concurrent_calls: 4,
    max_agents: 20, max_rag_docs: 100, max_scenarios: 20,
    allowed_stt_providers: ["google", "deepgram", "openai", "elevenlabs"],
    allowed_tts_providers: ["google", "elevenlabs", "openai"],
    allowed_llm_providers: ["google", "elevenlabs", "openai", "anthropic", "groq"],
    max_users: 50, max_announcements: 20, max_queues: 10, max_queue_agents: 10, max_tunnel_users: 10, max_inbound_rules: 25, max_outbound_rules: 25, max_pickup_groups: 10, max_subscriber_groups: 10, max_phonebook_contacts: 500, max_trunks: 5, max_conference_rooms: 5, max_emergency_alerts: 10, max_speed_dials: 50, max_blacklist_entries: 100, max_locations: 5, max_departments: 10,
    max_call_flows: 10, max_dialers: 5
  }
];

const PLAN_TIERS = {
  trial: { name: "Trial / Deneme Süresi (30 Gün)", color: "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200/50" },
  starter: { name: "Starter / Başlangıç Paket", color: "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200/50" },
  professional: { name: "Professional Paket", color: "bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border-purple-200/50" },
  enterprise: { name: "Enterprise / Kurumsal Özel", color: "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200/50" }
};

const PLAN_PRESETS = {
  trial: {
    max_concurrent_calls: 2,
    max_agents: 1, max_rag_docs: 20, max_scenarios: 5,
    max_users: 5, max_announcements: 5, max_queues: 2, max_queue_agents: 2, max_tunnel_users: 2, max_inbound_rules: 5, max_outbound_rules: 5,
    max_pickup_groups: 2, max_subscriber_groups: 2, max_phonebook_contacts: 100, max_trunks: 2,
    max_conference_rooms: 2, max_emergency_alerts: 2, max_speed_dials: 10, max_blacklist_entries: 50, max_locations: 2, max_departments: 2,
    max_call_flows: 2, max_dialers: 1
  },
  starter: {
    max_concurrent_calls: 4,
    max_agents: 2, max_rag_docs: 50, max_scenarios: 10,
    max_users: 10, max_announcements: 10, max_queues: 5, max_queue_agents: 3, max_tunnel_users: 5, max_inbound_rules: 10, max_outbound_rules: 10,
    max_pickup_groups: 5, max_subscriber_groups: 5, max_phonebook_contacts: 500, max_trunks: 3,
    max_conference_rooms: 5, max_emergency_alerts: 5, max_speed_dials: 25, max_blacklist_entries: 100, max_locations: 3, max_departments: 5,
    max_call_flows: 5, max_dialers: 2
  },
  professional: {
    max_concurrent_calls: 10,
    max_agents: 10, max_rag_docs: 200, max_scenarios: 30,
    max_users: 50, max_announcements: 30, max_queues: 20, max_queue_agents: 10, max_tunnel_users: 15, max_inbound_rules: 50, max_outbound_rules: 50,
    max_pickup_groups: 15, max_subscriber_groups: 15, max_phonebook_contacts: 2000, max_trunks: 10,
    max_conference_rooms: 15, max_emergency_alerts: 15, max_speed_dials: 100, max_blacklist_entries: 500, max_locations: 10, max_departments: 15,
    max_call_flows: 20, max_dialers: 10
  },
  enterprise: {
    max_concurrent_calls: 30,
    max_agents: 50, max_rag_docs: 1000, max_scenarios: 100,
    max_users: 250, max_announcements: 100, max_queues: 50, max_queue_agents: 50, max_tunnel_users: 50, max_inbound_rules: 200, max_outbound_rules: 200,
    max_pickup_groups: 50, max_subscriber_groups: 50, max_phonebook_contacts: 10000, max_trunks: 30,
    max_conference_rooms: 50, max_emergency_alerts: 50, max_speed_dials: 500, max_blacklist_entries: 2000, max_locations: 30, max_departments: 50,
    max_call_flows: 50, max_dialers: 25
  },
  unlimited: {
    max_concurrent_calls: 999,
    max_agents: 999, max_rag_docs: 9999, max_scenarios: 999,
    max_users: 9999, max_announcements: 9999, max_queues: 999, max_queue_agents: 9999, max_tunnel_users: 9999, max_inbound_rules: 9999, max_outbound_rules: 9999,
    max_pickup_groups: 999, max_subscriber_groups: 999, max_phonebook_contacts: 99999, max_trunks: 999,
    max_conference_rooms: 999, max_emergency_alerts: 999, max_speed_dials: 9999, max_blacklist_entries: 99999, max_locations: 999, max_departments: 999,
    max_call_flows: 999, max_dialers: 999
  }
};

function recommendConcurrentCalls(userCount, planTier = "starter") {
  const users = Math.max(1, parseInt(userCount, 10) || 1);
  const tier = String(planTier || "starter").toLowerCase();
  const TIER_PROFILES = {
    starter: { ratio: 0.2, minCalls: 4, ratioLabel: "%20", reason: "Kurumsal IP Santral (5 aboneye 1 eş zamanlı görüşme)" },
    trial: { ratio: 0.25, minCalls: 4, ratioLabel: "%25", reason: "Deneme Paketi (karma ofis + AI test trafiği)" },
    professional: { ratio: 0.35, minCalls: 6, ratioLabel: "%35", reason: "Çağrı Merkezi (ACD kuyruk + temsilciler + dialer)" },
    enterprise: { ratio: 0.45, minCalls: 8, ratioLabel: "%45", reason: "AI Sesli Asistan + Çağrı Merkezi" },
    unlimited: { ratio: 0.5, minCalls: 32, ratioLabel: "%50", reason: "Yüksek Kapasiteli / Limitsiz Kurumsal Trafik" }
  };
  const p = TIER_PROFILES[tier] || TIER_PROFILES.starter;
  const recommendedCalls = Math.ceil(Math.max(p.minCalls, users * p.ratio) / 2) * 2;
  const recommendedTolerance = Math.max(2, Math.ceil((recommendedCalls * 0.2) / 2) * 2);
  return { users, tier, recommendedCalls, recommendedTolerance, ratioLabel: p.ratioLabel, reason: p.reason };
}

export default function TenantManagementPanel({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const { guardQuota, quotaModalProps } = useLicenseQuotaGuard(backendHost, "tenants");
  const [tenants, setTenants] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState(null);

  const API_BASE = getApiBaseUrl(backendHost);

  // General Form states
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("active");
  const [licenseExpiresAt, setLicenseExpiresAt] = useState("");
  const [isUnlimited, setIsUnlimited] = useState(true);
  const [licenseKey, setLicenseKey] = useState("");
  const [planTier, setPlanTier] = useState("professional");

  const [usage, setUsage] = useState({});

  // 1. Yapay Zeka Kotaları & İzinli Motorlar (Read-Only from License Key)
  const [maxAgents, setMaxAgents] = useState(10);
  const [maxRagDocs, setMaxRagDocs] = useState(200);
  const [maxScenarios, setMaxScenarios] = useState(30);
  const [allowedSttProviders, setAllowedSttProviders] = useState(["google", "deepgram", "openai", "elevenlabs"]);
  const [allowedTtsProviders, setAllowedTtsProviders] = useState(["google", "elevenlabs", "openai"]);
  const [allowedLlmProviders, setAllowedLlmProviders] = useState(["google", "elevenlabs", "openai", "anthropic", "groq"]);

  // 2. Santral Kotaları & Eş Zamanlı Çağrı Kanalı Limiti
  const [maxConcurrentCalls, setMaxConcurrentCalls] = useState(4);
  const [toleranceConcurrentCalls, setToleranceConcurrentCalls] = useState(0);
  const [maxUsers, setMaxUsers] = useState(50);
  const [maxAnnouncements, setMaxAnnouncements] = useState(30);
  const [maxQueues, setMaxQueues] = useState(20);
  const [maxQueueAgents, setMaxQueueAgents] = useState(10);
  const [maxTunnelUsers, setMaxTunnelUsers] = useState("");
  const [maxInboundRules, setMaxInboundRules] = useState(50);
  const [maxOutboundRules, setMaxOutboundRules] = useState(50);
  const [maxPickupGroups, setMaxPickupGroups] = useState(15);
  const [maxSubscriberGroups, setMaxSubscriberGroups] = useState(15);
  const [maxPhonebookContacts, setMaxPhonebookContacts] = useState(2000);
  const [maxTrunks, setMaxTrunks] = useState(10);
  const [maxConferenceRooms, setMaxConferenceRooms] = useState(15);
  const [maxEmergencyAlerts, setMaxEmergencyAlerts] = useState(10);
  const [maxSpeedDials, setMaxSpeedDials] = useState(100);
  const [maxBlacklistEntries, setMaxBlacklistEntries] = useState(500);
  const [maxLocations, setMaxLocations] = useState(10);
  const [maxDepartments, setMaxDepartments] = useState(15);

  // 3. Çağrı Yönlendirme & Akış Kotaları
  const [maxCallFlows, setMaxCallFlows] = useState(20);
  const [maxDialers, setMaxDialers] = useState(10);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedSnKey, setCopiedSnKey] = useState(null);

  const handleCopySn = (val, key) => {
    if (!val) return;
    navigator.clipboard.writeText(String(val));
    setCopiedSnKey(key);
    setTimeout(() => setCopiedSnKey((prev) => (prev === key ? null : prev)), 2000);
  };

  // Custom Delete Modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [tenantToDelete, setTenantToDelete] = useState(null);

  // Offline License Key Modal state
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [offlineTargetTenant, setOfflineTargetTenant] = useState(null);
  const [offlinePastedKey, setOfflinePastedKey] = useState("");
  const [offlineLoading, setOfflineLoading] = useState(false);
  const [offlineError, setOfflineError] = useState("");
  const [offlineSuccess, setOfflineSuccess] = useState("");

  const handleOpenOfflineModal = (tenant = null) => {
    setOfflineTargetTenant(tenant || tenants[0] || null);
    setOfflinePastedKey("");
    setOfflineError("");
    setOfflineSuccess("");
    setOfflineModalOpen(true);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setOfflinePastedKey(text.trim());
    } catch (e) {
      console.error("Clipboard paste error:", e);
    }
  };

  const handleApplyOfflineKey = async (e) => {
    e.preventDefault();
    if (!offlineTargetTenant) {
      setOfflineError("Lütfen bir müşteri / kiracı seçiniz.");
      return;
    }
    if (!offlinePastedKey.trim()) {
      setOfflineError("Lütfen lisans sunucusundan kopyaladığınız anahtarı yapıştırınız.");
      return;
    }

    setOfflineLoading(true);
    setOfflineError("");
    setOfflineSuccess("");

    try {
      const targetId = offlineTargetTenant.id || offlineTargetTenant.code || "tenant-default";
      const apiUrl = API_BASE ? `${API_BASE}/api/settings/license/renew` : "/api/settings/license/renew";
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenant_id: targetId,
          license_key: offlinePastedKey.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || data.message || "Lisans anahtarı doğrulanamadı.");
      }

      setOfflineSuccess(data.message || "Lisans anahtarı ve donanım doğrulaması başarıyla tamamlandı! Bitiş tarihi ve kotalar güncellendi.");
      fetchTenants();
    } catch (err) {
      setOfflineError(err.message || "Lisans anahtarı doğrulanırken bir hata oluştu.");
    } finally {
      setOfflineLoading(false);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, [backendHost]);

  const fetchTenants = async () => {
    try {
      let res = await fetch(`${API_BASE}/api/settings/tenants`);
      if (!res.ok) {
        res = await fetch(`${API_BASE}/api/tenants`);
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setTenants(data);
        }
      }
    } catch (e) {
      console.error("Failed to load tenants", e);
    }
  };

  const applyPlanPreset = (tierKey) => {
    setPlanTier(tierKey);
    const p = PLAN_PRESETS[tierKey] || PLAN_PRESETS.professional;
    setMaxConcurrentCalls(p.max_concurrent_calls || 4);
    setToleranceConcurrentCalls(0);
    setMaxAgents(p.max_agents);
    setMaxRagDocs(p.max_rag_docs);
    setMaxScenarios(p.max_scenarios);
    setAllowedSttProviders(["google", "deepgram", "openai", "elevenlabs"]);
    setAllowedTtsProviders(["google", "elevenlabs", "openai"]);
    setAllowedLlmProviders(["google", "elevenlabs", "openai", "anthropic", "groq"]);

    setMaxUsers(p.max_users);
    setMaxAnnouncements(p.max_announcements);
    setMaxQueues(p.max_queues);
    setMaxQueueAgents(p.max_queue_agents ?? 10);
    setMaxTunnelUsers(p.max_tunnel_users !== undefined ? p.max_tunnel_users : "");
    setMaxInboundRules(p.max_inbound_rules);
    setMaxOutboundRules(p.max_outbound_rules);
    setMaxPickupGroups(p.max_pickup_groups);
    setMaxSubscriberGroups(p.max_subscriber_groups);
    setMaxPhonebookContacts(p.max_phonebook_contacts);
    setMaxTrunks(p.max_trunks);
    setMaxConferenceRooms(p.max_conference_rooms);
    setMaxEmergencyAlerts(p.max_emergency_alerts ?? 10);
    setMaxSpeedDials(p.max_speed_dials);
    setMaxBlacklistEntries(p.max_blacklist_entries);
    setMaxLocations(p.max_locations);
    setMaxDepartments(p.max_departments);

    setMaxCallFlows(p.max_call_flows);
    setMaxDialers(p.max_dialers);
  };

  const handleOpenAddModal = () => {
    guardQuota(
      () => {
        setEditingTenant(null);
        setName("");
        setCode("");
        setStatus("active");
        setLicenseExpiresAt("");
        setIsUnlimited(true);
        setLicenseKey("");
        setUsage({});
        applyPlanPreset("professional");

        setErrorMsg("");
        setShowModal(true);
      },
      { currentCount: tenants.length }
    );
  };

  const handleOpenEditModal = (t) => {
    setEditingTenant(t);
    setName(t.name);
    setCode(t.code);
    setStatus(t.status || "active");
    const hasNoDate = !t.license_expires_at || t.license_expires_at === "" || t.license_expires_at.toLowerCase() === "unlimited";
    setIsUnlimited(hasNoDate);
    setLicenseExpiresAt(hasNoDate ? "" : t.license_expires_at.substring(0, 10));
    setLicenseKey(t.license_key || "");
    const tier = t.plan_tier || "professional";
    setPlanTier(tier);
    setUsage(t.usage || {});

    // Load or default quota fields & licensed AI providers
    const p = PLAN_PRESETS[tier] || PLAN_PRESETS.professional;
    setMaxConcurrentCalls(t.max_concurrent_calls || p.max_concurrent_calls || 4);
    setToleranceConcurrentCalls(t.tolerance_concurrent_calls !== undefined ? t.tolerance_concurrent_calls : 0);
    setMaxAgents(t.max_agents || p.max_agents);
    setMaxRagDocs(t.max_rag_docs || p.max_rag_docs);
    setMaxScenarios(t.max_scenarios || p.max_scenarios);
    setAllowedSttProviders(Array.isArray(t.allowed_stt_providers) ? t.allowed_stt_providers : ["google", "deepgram", "openai", "elevenlabs"]);
    setAllowedTtsProviders(Array.isArray(t.allowed_tts_providers) ? t.allowed_tts_providers : ["google", "elevenlabs", "openai"]);
    setAllowedLlmProviders(Array.isArray(t.allowed_llm_providers) ? t.allowed_llm_providers : ["google", "elevenlabs", "openai", "anthropic", "groq"]);

    setMaxUsers(t.max_users || p.max_users);
    setMaxAnnouncements(t.max_announcements || p.max_announcements);
    setMaxQueues(t.max_queues || p.max_queues);
    setMaxQueueAgents(t.max_queue_agents !== undefined && t.max_queue_agents !== null ? t.max_queue_agents : "");
    setMaxTunnelUsers(t.max_tunnel_users !== undefined && t.max_tunnel_users !== null ? t.max_tunnel_users : "");
    setMaxInboundRules(t.max_inbound_rules || p.max_inbound_rules);
    setMaxOutboundRules(t.max_outbound_rules || p.max_outbound_rules);
    setMaxPickupGroups(t.max_pickup_groups || p.max_pickup_groups);
    setMaxSubscriberGroups(t.max_subscriber_groups || p.max_subscriber_groups);
    setMaxPhonebookContacts(t.max_phonebook_contacts || p.max_phonebook_contacts);
    setMaxTrunks(t.max_trunks || p.max_trunks);
    setMaxConferenceRooms(t.max_conference_rooms || p.max_conference_rooms);
    setMaxEmergencyAlerts(t.max_emergency_alerts !== undefined && t.max_emergency_alerts !== null ? t.max_emergency_alerts : (p.max_emergency_alerts ?? 10));
    setMaxSpeedDials(t.max_speed_dials || p.max_speed_dials);
    setMaxBlacklistEntries(t.max_blacklist_entries || p.max_blacklist_entries);
    setMaxLocations(t.max_locations || p.max_locations);
    setMaxDepartments(t.max_departments || p.max_departments);

    setMaxCallFlows(t.max_call_flows || p.max_call_flows);
    setMaxDialers(t.max_dialers || p.max_dialers);

    setErrorMsg("");
    setShowModal(true);
  };

  const renderQuotaCard = (label, usageKey, maxVal, setVal, unit = "", color = "purple") => {
    const max = parseInt(maxVal) || 0;
    const used = usage[usageKey] || 0;
    const isInfinite = max >= 999;
    const pct = isInfinite ? 0 : Math.min(100, Math.round((used / (max || 1)) * 100));

    const colors = {
      purple: {
        border: "border-purple-200/60 dark:border-purple-900/40",
        bar: pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-purple-600",
        badge: pct >= 100 ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" : "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
        text: "text-purple-600 dark:text-purple-400"
      },
      blue: {
        border: "border-blue-200/60 dark:border-blue-900/40",
        bar: pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-blue-600",
        badge: pct >= 100 ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
        text: "text-blue-600 dark:text-blue-400"
      },
      emerald: {
        border: "border-emerald-200/60 dark:border-emerald-900/40",
        bar: pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-600",
        badge: pct >= 100 ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
        text: "text-emerald-600 dark:text-emerald-400"
      }
    };

    const c = colors[color] || colors.blue;

    return (
      <div className={`bg-white dark:bg-slate-900 p-3.5 rounded-xl border ${c.border} shadow-sm flex flex-col justify-between space-y-2.5`}>
        <div className="flex items-start justify-between gap-1">
          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-snug">{label}</span>
          <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md font-mono shrink-0 ${c.badge}`}>
            {isInfinite ? "♾️ Sınırsız" : `%${pct}`}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-mono font-extrabold ${c.text}`}>
              {used} <span className="text-[9px] font-bold text-slate-400">kullanılan</span>
            </span>

            {setVal ? (
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-400 font-bold">Limit:</span>
                <input
                  type="number"
                  min="0"
                  value={maxVal}
                  onChange={(e) => setVal(e.target.value === "" ? 0 : parseInt(e.target.value))}
                  className="w-16 px-2 py-0.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-mono font-extrabold text-slate-900 dark:text-white text-right focus:outline-none focus:border-rose-500"
                />
                <span className="text-[9px] text-slate-400 font-bold">{unit}</span>
              </div>
            ) : (
              <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                / {isInfinite ? "♾️" : max} {unit}
              </span>
            )}
          </div>

          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${c.bar}`}
              style={{ width: isInfinite ? (used > 0 ? '15%' : '0%') : `${Math.max(used > 0 ? 3 : 0, pct)}%` }}
            />
          </div>
        </div>
      </div>
    );
  };


  const handleGenerateLicenseKey = async () => {
    try {
      const finalCode = (code.trim() || name.toLowerCase() || "default")
        .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ç/g, "c")
        .replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
      const expDate = isUnlimited ? "2099-12-31" : (licenseExpiresAt || "2026-12-31");
      const res = await fetch(`${API_BASE}/api/settings/tenants/generate-license-key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenant_code: finalCode, expiry_date: expDate })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.license_key) setLicenseKey(data.license_key);
      }
    } catch (e) {
      console.error("Key generation failed:", e);
    }
  };

  const handleSaveTenant = async (e) => {
    e.preventDefault();
    const finalName = name.trim();
    if (!finalName) {
      setErrorMsg("Lütfen Müşteri / Firma Adı giriniz.");
      return;
    }

    const finalCode = (code.trim() || finalName.toLowerCase())
      .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ç/g, "c")
      .replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

    setLoading(true);
    setErrorMsg("");

    try {
      const url = editingTenant 
        ? `${API_BASE}/api/settings/tenants/${editingTenant.id}`
        : `${API_BASE}/api/settings/tenants`;
      const method = editingTenant ? "PUT" : "POST";

      const res = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: finalName,
          code: finalCode,
          status: status,
          license_expires_at: isUnlimited ? "" : licenseExpiresAt,
          license_key: licenseKey,
          plan_tier: planTier,
          
          max_concurrent_calls: parseInt(maxConcurrentCalls) || 4,
          tolerance_concurrent_calls: Math.max(0, parseInt(toleranceConcurrentCalls) || 0),
          max_agents: parseInt(maxAgents) || 20,
          max_rag_docs: parseInt(maxRagDocs) || 100,
          max_scenarios: parseInt(maxScenarios) || 20,
          allowed_stt_providers: allowedSttProviders,
          allowed_tts_providers: allowedTtsProviders,
          allowed_llm_providers: allowedLlmProviders,

          max_users: parseInt(maxUsers) || 50,
          max_announcements: parseInt(maxAnnouncements) || 20,
          max_queues: parseInt(maxQueues) || 10,
          ...(maxQueueAgents !== "" && maxQueueAgents !== null && maxQueueAgents !== undefined && Number.isFinite(parseInt(maxQueueAgents, 10))
            ? { max_queue_agents: Math.max(0, parseInt(maxQueueAgents, 10)) }
            : {}),
          ...(maxTunnelUsers !== "" && maxTunnelUsers !== null && maxTunnelUsers !== undefined && Number.isFinite(parseInt(maxTunnelUsers, 10))
            ? { max_tunnel_users: Math.max(0, parseInt(maxTunnelUsers, 10)) }
            : {}),
          max_inbound_rules: parseInt(maxInboundRules) || 25,
          max_outbound_rules: parseInt(maxOutboundRules) || 25,
          max_pickup_groups: parseInt(maxPickupGroups) || 10,
          max_subscriber_groups: parseInt(maxSubscriberGroups) || 10,
          max_phonebook_contacts: parseInt(maxPhonebookContacts) || 500,
          max_trunks: parseInt(maxTrunks) || 5,
          max_conference_rooms: parseInt(maxConferenceRooms) || 5,
          max_emergency_alerts: Number.isFinite(parseInt(maxEmergencyAlerts)) ? parseInt(maxEmergencyAlerts) : 10,
          max_speed_dials: parseInt(maxSpeedDials) || 50,
          max_blacklist_entries: parseInt(maxBlacklistEntries) || 100,
          max_locations: parseInt(maxLocations) || 5,
          max_departments: parseInt(maxDepartments) || 10,

          max_call_flows: parseInt(maxCallFlows) || 10,
          max_dialers: parseInt(maxDialers) || 5
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || "İşlem gerçekleştirilemedi.");
      } else {
        setShowModal(false);
        await fetchTenants();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("tenantChanged", { detail: data }));
        }
      }
    } catch (err) {
      setErrorMsg("Sunucuyla iletişim kurulamadı.");
    } finally {
      setLoading(false);
    }
  };

  const confirmDeleteTenant = (tenant) => {
    if (tenant.id === "tenant-default") {
      setErrorMsg("Varsayılan ana müşteri silinemez.");
      return;
    }
    setTenantToDelete(tenant);
    setDeleteModalOpen(true);
  };

  const executeDeleteTenant = async () => {
    if (!tenantToDelete) return;
    try {
      const res = await fetch(`${API_BASE}/api/settings/tenants/${tenantToDelete.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        fetchTenants();
      }
    } catch (e) {
      console.error("Failed to delete tenant", e);
    } finally {
      setDeleteModalOpen(false);
      setTenantToDelete(null);
    }
  };


  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-sm w-full animate-in fade-in duration-300">
      
      {/* Panel Header */}
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 pb-5 mb-6">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={"p-2.5 rounded-xl shrink-0 " + lightBg + " " + text}>
            <Key size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Müşteri (Tenant) Lisans & Kota Yönetim Motoru</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Yapay Zeka, Santral ve Çağrı Yönlendirme kotalarını kategorize bölümler altında görüntüleyin.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 shrink-0 ml-auto">
          <div className="flex items-center justify-end gap-2 flex-wrap">
            {tenants?.[0]?.system_serial_number && (
              <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 whitespace-nowrap">
                <Cpu size={13} className={"shrink-0 " + text} />
                <span>Sistem Seri No: <strong className="text-slate-900 dark:text-white">{tenants[0].system_serial_number}</strong></span>
                <button
                  type="button"
                  onClick={() => handleCopySn(tenants[0].system_serial_number, "sys-sn")}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  title="Sistem Seri Numarasını Kopyala"
                >
                  {copiedSnKey === "sys-sn" ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleOpenOfflineModal(null)}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs whitespace-nowrap"
              title="Lisans Sunucusundan alınan imzalı offline key'i yapıştırın ve aktifleştirin"
            >
              <Key size={14} className={text} />
              <span>Offline Key Yükle</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className={`${bg} ${hover} text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition-all shadow-md cursor-pointer`}
            title="Yeni Müşteri Lisansı Ekle"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Separated Distinct Row List View */}
      <div className="space-y-4">
        
        {/* Table Column Headers Bar */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-5 py-3 bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/60 rounded-xl text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          <div className="col-span-3">Müşteri / Lisans Key</div>
          <div className="col-span-2">Paket & Durum</div>
          <div className="col-span-2">Lisans Bitiş Tarihi</div>
          <div className="col-span-4">Kategorize Kotalar Özeti</div>
          <div className="col-span-1 text-right">İşlemler</div>
        </div>

        {/* Separated Distinct Row Items */}
        {tenants.map((t) => {
          const isPassive = t.status === "passive";
          const isUnlimitedLicense = !t.license_expires_at || t.license_expires_at === "" || t.license_expires_at.toLowerCase() === "unlimited";
          const isExpired = !isUnlimitedLicense && new Date(t.license_expires_at) < new Date();
          const effectivePassive = isPassive || isExpired;
          const tier = PLAN_TIERS[t.plan_tier || "professional"] || PLAN_TIERS.professional;

          return (
            <div
              key={t.id}
              className={`p-5 rounded-2xl border transition-all shadow-sm flex flex-col lg:grid lg:grid-cols-12 items-start lg:items-center gap-4 ${
                effectivePassive
                  ? "bg-rose-50/30 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40"
                  : "bg-slate-50/60 dark:bg-slate-950/40 border-slate-200/90 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              {/* Müşteri / Firma Adı & License Key & Tenant ID & Seri No */}
              <div className="lg:col-span-3 flex flex-col justify-center">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">{t.name}</span>
                  <span className="text-[10px] font-mono font-extrabold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-900/50 px-2 py-0.5 rounded-md" title="Asterisk Dialplan Sayısal Tenant ID">
                    Tenant ID: {t.tenant_num_id || 100}
                  </span>
                </div>
                {t.serial_number && (
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="text-[10px] font-mono font-extrabold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 px-2 py-0.5 rounded-md inline-flex items-center gap-1" title="Resmi Müşteri / Tenant Seri Numarası">
                      <span>Seri No: {t.serial_number}</span>
                      <button
                        type="button"
                        onClick={() => handleCopySn(t.serial_number, `sn-${t.id}`)}
                        className="hover:text-indigo-900 dark:hover:text-white cursor-pointer"
                        title="Tenant Seri Numarasını Kopyala"
                      >
                        {copiedSnKey === `sn-${t.id}` ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                      </button>
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  <span className="text-[10px] font-mono bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded-md font-bold flex items-center gap-1" title={t.license_key || "Lisans Anahtarı"}>
                    <Key size={10} className="text-rose-500" />
                    <span>{t.license_key ? "İmzalı Lisans Anahtarı Yüklü" : `AIDA-${(t.code || t.id).toUpperCase()}-2026`}</span>
                  </span>
                  <span className="text-[9px] font-mono text-slate-400">({t.id})</span>
                </div>
              </div>


              {/* Paket & Durum Rozeti */}
              <div className="lg:col-span-2 flex flex-col items-start gap-1">
                <span className={`text-[10px] px-2.5 py-0.5 rounded-md font-extrabold uppercase border ${tier.color}`}>
                  {t.plan_tier ? t.plan_tier.toUpperCase() : "PROFESSIONAL"}
                </span>

                <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md font-extrabold uppercase ${
                  effectivePassive
                    ? "bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400"
                }`}>
                  {effectivePassive ? <Lock size={10} /> : <CheckCircle size={10} />}
                  {effectivePassive ? (isExpired ? "Lisans Doldu" : "Pasif") : "Aktif"}
                </span>
              </div>

              {/* Lisans Bitiş Tarihi */}
              <div className="lg:col-span-2 flex items-center">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-white/70 dark:bg-slate-900/70 px-3 py-1.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
                  <Calendar size={14} className="text-rose-500 shrink-0" />
                  <strong className={effectivePassive ? "text-rose-600 dark:text-rose-400 font-mono" : "text-slate-800 dark:text-white font-mono"}>
                    {isUnlimitedLicense ? "♾️ Limitsiz" : t.license_expires_at.substring(0, 10)}
                  </strong>
                </div>
              </div>

              {/* Categorized Quotas View */}
              <div className="lg:col-span-4 flex items-center">
                <div className="flex flex-col gap-1.5 w-full">
                  
                  {/* 1. Yapay Zeka */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[9px] font-extrabold uppercase text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded">AI</span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      Temsilci: <strong className="text-purple-600 font-mono">{t.max_agents || 20}</strong>
                    </span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      RAG: <strong className="text-purple-600 font-mono">{t.max_rag_docs || 100}</strong>
                    </span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      Senaryo: <strong className="text-purple-600 font-mono">{t.max_scenarios || 20}</strong>
                    </span>
                  </div>

                  {/* 2. Santral & Eş Zamanlı Kanal */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[9px] font-extrabold uppercase text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded">PBX</span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-blue-300/80 dark:border-blue-800 font-bold">
                      Eş Zamanlı Kanal: <strong className="text-blue-600 font-mono">{t.max_concurrent_calls || 4}</strong>
                      <span className={`ml-1 font-mono font-extrabold ${
                        (t.tolerance_concurrent_calls || 0) > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-400"
                      }`} title="Tolerans Eş Zamanlı Çağrı Kanalı">
                        (+{t.tolerance_concurrent_calls || 0} Tolerans)
                      </span>
                    </span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      Kullanıcı: <strong className="text-blue-600 font-mono">{t.max_users || 50}</strong>
                    </span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      Trunk: <strong className="text-blue-600 font-mono">{t.max_trunks || 5}</strong>
                    </span>
                  </div>

                  {/* 3. Yönlendirme */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[9px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">AKIS</span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      Akış: <strong className="text-emerald-600 font-mono">{t.max_call_flows || 10}</strong>
                    </span>
                    <span className="text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-800 font-bold">
                      Dialer: <strong className="text-emerald-600 font-mono">{t.max_dialers || 5}</strong>
                    </span>
                  </div>

                </div>
              </div>

              {/* İşlemler Buttons */}
              <div className="lg:col-span-1 flex items-center justify-end w-full lg:w-auto">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenOfflineModal(t)}
                    className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl text-rose-600 dark:text-rose-400 transition cursor-pointer"
                    title="Offline Lisans Key Yapıştır / Yenile"
                  >
                    <Key size={15} />
                  </button>
                  <button
                    onClick={() => handleOpenEditModal(t)}
                    className="p-2 hover:bg-slate-200/80 dark:hover:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 transition"
                    title="Lisans ve Kotaları Görüntüle"
                  >
                    <Edit3 size={15} />
                  </button>
                  {t.id !== "tenant-default" && (
                    <button
                      onClick={() => confirmDeleteTenant(t)}
                      className="p-2 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-xl text-rose-600 dark:text-rose-400 transition"
                      title="Sil"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Tenant & Categorized Quotas Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 lg:p-6 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 lg:p-8 shadow-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto">
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white mb-5 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
              <Shield size={20} className="text-rose-600" />
              <span>{editingTenant ? "Müşteri Lisansı ve Limitleri Görüntüle" : "Yeni Müşteri Lisansı Oluştur"}</span>
            </h4>

            {errorMsg && (
              <div className="p-3.5 mb-5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-semibold rounded-2xl">
                {errorMsg}
              </div>
            )}

            {editingTenant && (
              <div className="p-3.5 mb-5 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/30 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Tenant Seri Numarası:</span>
                  <span className="text-xs font-mono font-extrabold text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900 px-3 py-1 rounded-xl border border-indigo-200 dark:border-indigo-900 inline-flex items-center gap-1.5">
                    <span>{editingTenant.serial_number || "-"}</span>
                    {editingTenant.serial_number && (
                      <button
                        type="button"
                        onClick={() => handleCopySn(editingTenant.serial_number, "edit-modal-sn")}
                        className="hover:opacity-80 cursor-pointer"
                        title="Tenant Seri Numarasını Kopyala"
                      >
                        {copiedSnKey === "edit-modal-sn" ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                      </button>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Sayısal Tenant ID:</span>
                  <span className="text-xs font-mono font-extrabold text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-900 px-3 py-1 rounded-xl border border-rose-200 dark:border-rose-900">
                    ID: {editingTenant.tenant_num_id || 100} ({editingTenant.id})
                  </span>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveTenant} className="space-y-6">

              {/* Genel Bilgiler */}
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Müşteri / Firma Adı</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!editingTenant) {
                        const slug = val
                          .toLowerCase()
                          .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ç/g, "c")
                          .replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
                        setCode(slug);
                      }
                    }}
                    placeholder="Örn: Acme Holding A.Ş."
                    className="w-full text-xs px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-rose-500 font-medium text-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Kod Adı (Slug Code)</label>
                  <input
                    type="text"
                    disabled={!!editingTenant}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Otomatik Oluşturulur (Örn: acme-corp)"
                    className="w-full text-xs px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-rose-500 font-mono font-bold text-slate-800 dark:text-white disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Lisans Paketi & Key */}
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Lisans Paketi / Planı</label>
                    <span className="text-[10px] font-extrabold text-slate-400 flex items-center gap-1">
                      <Lock size={10} className="text-rose-500" /> Lisans Key İle Yönetilir
                    </span>
                  </div>
                  <input
                    type="text"
                    disabled
                    value={PLAN_TIERS[planTier]?.name || (planTier ? planTier.toUpperCase() + " Paket" : "Professional Paket")}
                    className="w-full text-xs px-3.5 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-extrabold text-slate-800 dark:text-slate-200 disabled:opacity-85"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Lisans Anahtarı (Key)</label>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard.readText();
                          if (text) setLicenseKey(text.trim());
                        } catch(e){}
                      }}
                      className="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 hover:bg-rose-100 transition-colors cursor-pointer"
                      title="Panodaki lisans anahtarını yapıştır"
                    >
                      📋 Panodan Yapıştır
                    </button>
                  </div>
                  <input
                    type="text"
                    value={licenseKey}
                    onChange={(e) => setLicenseKey(e.target.value)}
                    placeholder="Lisans Sunucusundan (Control Center) kopyalanan imzalı key'i yapıştırın..."
                    className="w-full text-xs px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-rose-500 font-mono font-bold text-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Status & Expiration */}
              <div className="grid grid-cols-2 gap-5 bg-slate-50/80 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-800/60">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Müşteri Durumu</label>
                    <span className="text-[10px] font-extrabold text-slate-400 flex items-center gap-1">
                      <Lock size={10} className="text-rose-500" /> Otomatik
                    </span>
                  </div>
                  <input
                    type="text"
                    disabled
                    value={status === "active" ? "🟢 Aktif (Erişim & AI Açık)" : "🔴 Pasif (Erişim & AI Kapalı)"}
                    className="w-full text-xs px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-slate-800 dark:text-white disabled:opacity-85"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Lisans Bitiş Tarihi</label>
                    <span className="text-[10px] font-extrabold text-slate-400 flex items-center gap-1">
                      <Lock size={10} className="text-rose-500" /> Key İle Belirlenir
                    </span>
                  </div>
                  <input
                    type="text"
                    disabled
                    value={isUnlimited ? "♾️ Limitsiz / Süresiz Lisans" : (licenseExpiresAt || "Süresiz / Belirtilmedi")}
                    className="w-full text-xs px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-mono font-bold text-slate-800 dark:text-white disabled:opacity-85"
                  />
                </div>
              </div>

              {/* Info Notice Banner */}
              <div className="p-3.5 bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40 rounded-2xl flex items-center gap-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <Lock size={16} className="text-rose-500 shrink-0" />
                <span>
                  🔐 Lisans paketi, geçerlilik süresi, izinli AI motorları (STT/TTS/LLM), eş zamanlı çağrı kanalı limiti (+Tolerans) ve tüm sistem kotaları Merkezi Lisans Sunucusundan (Control Center) belirlenir; bu ekranda salt-okunur (read-only) olarak görüntülenir.
                </span>
              </div>

              {/* SECTION 1: YAPAY ZEKA LİSANS HAKLARI & CANLI KULLANIM */}
              <div className="p-4 lg:p-5 bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-900/40 rounded-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                    <Bot size={18} />
                    <span>1. Yapay Zeka Lisans Hakları & İzinli Motorlar</span>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50">
                    🔒 Merkezi Lisans Kilitli (Salt-Okunur)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {renderQuotaCard("AI Temsilcileri", "max_agents", maxAgents, null, "Hak", "purple")}
                  {renderQuotaCard("Bilgi Bankası (RAG)", "max_rag_docs", maxRagDocs, null, "Doküman", "purple")}
                  {renderQuotaCard("Senaryo Editörü", "max_scenarios", maxScenarios, null, "Akış", "purple")}
                </div>

                {/* Read-Only Allowed AI Providers (STT / TTS / LLM) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 border-t border-purple-200/50 dark:border-purple-900/40">
                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-purple-200/60 dark:border-purple-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-purple-700 dark:text-purple-300">İzinli STT (Ses Tanıma)</span>
                      <Lock size={11} className="text-purple-400" />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {allowedSttProviders.map((pId) => (
                        <span key={pId} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          {PROVIDER_LABELS[pId] || pId}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-purple-200/60 dark:border-purple-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-purple-700 dark:text-purple-300">İzinli TTS (Seslendirme)</span>
                      <Lock size={11} className="text-purple-400" />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {allowedTtsProviders.map((pId) => (
                        <span key={pId} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          {PROVIDER_LABELS[pId] || pId}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-purple-200/60 dark:border-purple-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-purple-700 dark:text-purple-300">İzinli LLM (Dil Modeli)</span>
                      <Lock size={11} className="text-purple-400" />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {allowedLlmProviders.map((pId) => (
                        <span key={pId} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          {PROVIDER_LABELS[pId] || pId}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: SANTRAL LİSANS HAKLARI & CANLI KULLANIM */}
              <div className="p-4 lg:p-5 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 rounded-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                    <PhoneCall size={18} />
                    <span>2. Santral & Dahili Lisans Hakları & Canlı Kullanım</span>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50">
                    🔒 Merkezi Lisans Kilitli (Salt-Okunur)
                  </span>
                </div>

                {/* Akıllı Eş Zamanlı Çağrı Kapasite Referansı (SC / Benzersiz Görüşme Bazlı) */}
                {(() => {
                  const rec = recommendConcurrentCalls(maxUsers, planTier);
                  const curCalls = Number(maxConcurrentCalls || 0);
                  const isAdequate = curCalls >= rec.recommendedCalls;
                  return (
                    <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${lightBg} ${borderLight}`}>
                      <div className="space-y-0.5 min-w-0">
                        <div className={`flex items-center gap-1.5 text-[11px] font-extrabold ${text}`}>
                          <Zap size={13} className="shrink-0" />
                          <span>
                            Akıllı Kapasite Önerisi ({rec.users} Abone • {rec.ratioLabel}):{" "}
                            <span className="font-mono">{rec.recommendedCalls} Eş Zamanlı Çağrı</span>{" "}
                            <span className="font-mono opacity-85">(+{rec.recommendedTolerance} Tolerans)</span>
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-400 font-medium">
                          {rec.reason} • 1 eş zamanlı çağrı = 1 benzersiz görüşme (SC)
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border shrink-0 ${
                          isAdequate
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                        }`}
                      >
                        {isAdequate ? `Mevcut (${curCalls} SC) Yeterli` : `Mevcut (${curCalls} SC) • Öneri: ${rec.recommendedCalls} SC`}
                      </span>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {renderQuotaCard("Eş Zamanlı Çağrı Kanalı (AI+Dialer+User)", "max_concurrent_calls", maxConcurrentCalls, null, "Kanal", "blue")}
                  {renderQuotaCard("Tolerans Eş Zamanlı Çağrı (+Kanal)", "tolerance_concurrent_calls", toleranceConcurrentCalls, null, "+Kanal", "blue")}
                  {renderQuotaCard("Kullanıcılar", "max_users", maxUsers, null, "Kişi", "blue")}
                  {renderQuotaCard("Dış Hat (SIP Trunk)", "max_trunks", maxTrunks, null, "Hat", "blue")}
                  {renderQuotaCard("Kuyruklar", "max_queues", maxQueues, null, "Kuyruk", "blue")}
                  {renderQuotaCard("Kuyruk Temsilcileri (Agent)", "max_queue_agents", maxQueueAgents === "" ? 9999 : maxQueueAgents, null, "Kişi", "blue")}
                  {renderQuotaCard("Tünel Kullanıcıları (Uzaktan)", "max_tunnel_users", maxTunnelUsers === "" ? 9999 : maxTunnelUsers, null, "Kişi", "blue")}
                  {renderQuotaCard("Anonslar", "max_announcements", maxAnnouncements, null, "Ses", "blue")}
                  {renderQuotaCard("Gelen Arama Kuralları", "max_inbound_rules", maxInboundRules, null, "Kural", "blue")}
                  {renderQuotaCard("Giden Arama Kuralları", "max_outbound_rules", maxOutboundRules, null, "Kural", "blue")}
                  {renderQuotaCard("Çağrı Toplama", "max_pickup_groups", maxPickupGroups, null, "Grup", "blue")}
                  {renderQuotaCard("Abone Grubu", "max_subscriber_groups", maxSubscriberGroups, null, "Grup", "blue")}
                  {renderQuotaCard("Rehber Kişileri", "max_phonebook_contacts", maxPhonebookContacts, null, "Kişi", "blue")}
                  {renderQuotaCard("Konferans Odaları", "max_conference_rooms", maxConferenceRooms, null, "Oda", "blue")}
                  {renderQuotaCard("Acil Durum Bildirim Merkezi", "max_emergency_alerts", maxEmergencyAlerts, null, "Bildirim", "blue")}
                  {renderQuotaCard("Hızlı Arama", "max_speed_dials", maxSpeedDials, null, "Kayıt", "blue")}
                  {renderQuotaCard("Numara Engelleme", "max_blacklist_entries", maxBlacklistEntries, null, "Numara", "blue")}
                  {renderQuotaCard("Lokasyon", "max_locations", maxLocations, null, "Lokasyon", "blue")}
                  {renderQuotaCard("Departman", "max_departments", maxDepartments, null, "Departman", "blue")}
                </div>
              </div>

              {/* SECTION 3: ÇAĞRI YÖNLENDİRME & AKIŞ LİSANS HAKLARI & CANLI KULLANIM */}
              <div className="p-4 lg:p-5 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 rounded-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                    <GitMerge size={18} />
                    <span>3. Çağrı Yönlendirme & Akış Lisans Hakları & Canlı Kullanım</span>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                    🔒 Merkezi Lisans Kilitli (Salt-Okunur)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {renderQuotaCard("Arama Akış Yönetimi (Workflows)", "max_call_flows", maxCallFlows, null, "Akış", "emerald")}
                  {renderQuotaCard("Dış Arama Dialer", "max_dialers", maxDialers, null, "Dialer", "emerald")}
                </div>
              </div>


              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className={`px-5 py-2 rounded-xl text-xs font-bold text-white ${bg} ${hover} shadow-md transition cursor-pointer disabled:opacity-50`}
                >
                  {loading ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal Rule Compliance */}
      {deleteModalOpen && tenantToDelete && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-2xl max-w-sm w-full text-center scale-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4 animate-pulse">
              <AlertTriangle size={24} />
            </div>

            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Müşteriyi Silmek İstediğinize Emin Misiniz?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
              <strong className="text-slate-800 dark:text-white">{tenantToDelete.name}</strong> isimli kiracı ve ilişkili yapılandırma kaydı sistemden kaldırılacaktır.
            </p>

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Vazgeç
              </button>
              <button
                onClick={executeDeleteTenant}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md transition"
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFLINE LICENSE KEY RENEWAL MODAL */}
      {offlineModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 lg:p-8 shadow-2xl max-w-xl w-full text-slate-900 dark:text-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-2xl">
                  <Key size={20} />
                </div>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Offline Lisans Anahtarı Yükleme & Aktifleştirme
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    Lisans Sunucusundan (Control Center) alınan imzalı key'i yükleyin.
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleApplyOfflineKey} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5 font-bold">Hedef Müşteri / Kiracı</label>
                <select
                  value={offlineTargetTenant?.id || ""}
                  onChange={(e) => {
                    const sel = tenants.find(t => t.id === e.target.value);
                    if (sel) setOfflineTargetTenant(sel);
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-rose-500 font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  {tenants.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code}) - {t.plan_tier ? t.plan_tier.toUpperCase() : "PROFESSIONAL"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-slate-700 dark:text-slate-300 font-bold">İmzalı Lisans Anahtarı (Key)</label>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1"
                  >
                    📋 Panodan Yapıştır
                  </button>
                </div>

                <textarea
                  rows={4}
                  required
                  value={offlinePastedKey}
                  onChange={(e) => setOfflinePastedKey(e.target.value)}
                  placeholder="Lisans sunucusunda 'Yeni Key Üret & Kaydet' sonrasında kopyaladığınız AIDA-... ile başlayan imzalı lisans anahtarını buraya yapıştırınız..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl focus:outline-none focus:border-rose-500 font-mono font-extrabold text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans resize-none"
                />
              </div>

              {offlineError && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                  <AlertTriangle size={16} />
                  <span>{offlineError}</span>
                </div>
              )}

              {offlineSuccess && (
                <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <CheckCircle size={16} />
                  <span>{offlineSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setOfflineModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer font-bold"
                >
                  Kapat
                </button>
                <button
                  type="submit"
                  disabled={offlineLoading}
                  className={`px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold shadow-lg shadow-rose-600/20 cursor-pointer flex items-center gap-2 transition-all ${
                    offlineLoading ? "opacity-50 cursor-not-allowed" : ""
                  }`}
                >
                  {offlineLoading ? "Doğrulanıyor..." : "Lisans Key'i Yapıştır & Uygula"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <LicenseQuotaModal {...quotaModalProps} />
    </div>
  );
}
