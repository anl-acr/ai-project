import React, { useState, useEffect, useRef } from "react";
import { X, Settings, Volume2, Users, ChevronRight, ChevronLeft, Check, Search, PhoneCall, Music, AlertCircle, AlertTriangle, PhoneForwarded, Bot, Shield, Clock, Shuffle, Repeat, BarChart2, HelpCircle, Star, Plus, Trash2, Play, Square, Sparkles, RefreshCw, LogOut, Calendar, FileText, BellRing, MessageSquare, Globe, Bell, Mail } from "lucide-react";
import { createPortal } from "react-dom";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useTheme } from "../../utils/theme";
import { tenantFetch } from "../../utils/apiHost";

const AUTO_LOGOUT_WEEK_DAYS = [
  { key: "monday", label: "Pazartesi", short: "Pzt" },
  { key: "tuesday", label: "Salı", short: "Sal" },
  { key: "wednesday", label: "Çarşamba", short: "Çar" },
  { key: "thursday", label: "Perşembe", short: "Per" },
  { key: "friday", label: "Cuma", short: "Cum" },
  { key: "saturday", label: "Cumartesi", short: "Cmt" },
  { key: "sunday", label: "Pazar", short: "Paz" }
];

const DEFAULT_SURVEY_QUESTION = {
  id: "q_1",
  title: "1. Soru (Genel Memnuniyet)",
  question_text: "Görüşmemizi değerlendirmek için lütfen 1 ile 5 arasında bir puan tuşlayınız.",
  announcement_id: "",
  voice: "tr-TR-EmelNeural",
  mode: "tts"
};

export default function QueueEditModal({ isOpen, onClose, onSave, queueData = null, allQueues = [], API_BASE }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  
  const [activeTab, setActiveTab] = useState("general");
  const [memberView, setMemberView] = useState("agents"); // 'agents' or 'supervisors'
  const [error, setError] = useState(null);

  // Survey TTS & Multi-Question States
  const [generatingTtsKey, setGeneratingTtsKey] = useState(null);
  const [ttsSuccessKey, setTtsSuccessKey] = useState(null);
  const [playingAudioKey, setPlayingAudioKey] = useState(null);
  const [deleteQuestionIdx, setDeleteQuestionIdx] = useState(null);
  const [thankYouMode, setThankYouMode] = useState("tts");
  const [optinMode, setOptinMode] = useState("tts");
  const surveyAudioRef = useRef(null);

  useEffect(() => {
    return () => {
      if (surveyAudioRef.current) {
        surveyAudioRef.current.pause();
        surveyAudioRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    setError(null);
    setSearchTargetQuery("");
    setSearchPostAnnTargetQuery("");
    setMemberSearchQuery("");
    setSelectedMemberSearchQuery("");
    setSupervisorSearchQuery("");
    setSelectedSupervisorSearchQuery("");
  }, [isOpen, queueData]);

  // Dropdown strategies
  const strategies = [
    { value: "ringall", label: "Tümünü Çaldır" },
    { value: "leastrecent", label: "En Son Çağrı Alan" },
    { value: "fewestcalls", label: "En Az Çağrı Yanıtlayan" },
    { value: "random", label: "Rastgele" },
    { value: "rrmemory", label: "Sıralı Hafızalı" }
  ];
  const holdMusicClasses = ["default", "classical", "pop", "custom_holiday"];
  
  const [announcementsList, setAnnouncementsList] = useState([]);
  const [ringGroupsList, setRingGroupsList] = useState([]);
  const [aiAgentsList, setAiAgentsList] = useState([]);
  const [callFlowsList, setCallFlowsList] = useState([]);
  const [trunksList, setTrunksList] = useState([]);
  const [searchTargetQuery, setSearchTargetQuery] = useState("");
  const [searchPostAnnTargetQuery, setSearchPostAnnTargetQuery] = useState("");
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [selectedMemberSearchQuery, setSelectedMemberSearchQuery] = useState("");
  const [supervisorSearchQuery, setSupervisorSearchQuery] = useState("");
  const [selectedSupervisorSearchQuery, setSelectedSupervisorSearchQuery] = useState("");
  const [newDispositionCode, setNewDispositionCode] = useState("");

  const DEFAULT_DISPOSITION_CODES = [
    "Satış Yapıldı",
    "Bilgi Verildi",
    "Tekrar Aranacak",
    "Teknik Destek",
    "İptal / Şikayet"
  ];

  // State: Form Data
  const [formData, setFormData] = useState({
    extension: "",
    name: "",
    strategy: "ringall",
    max_calls: 0,
    ring_time: 15,
    acw_time: 5,
    smart_acw_enabled: true,
    smart_acw_inactivity_sec: 12,
    smart_acw_max_sec: 90,
    require_disposition: false,
    max_concurrent_breaks: 0,
    ring_profile: "",
    disposition_codes: DEFAULT_DISPOSITION_CODES,
    
    // State: Announcements
    join_announcement_enabled: false,
    join_announcement: "",
    periodic_announcement_enabled: false,
    periodic_announcement: "",
    periodic_announcement_interval: 30,
    hold_music_class: "default",
    position_announcement_enabled: false,
    position_announcement_interval: 60,
    estimated_hold_time_enabled: false,
    estimated_hold_time_interval: 60,
    announce_language: "tr",

    // Max Wait Time Fallback Routing
    max_wait_time_enabled: false,
    max_wait_time: 120,
    max_call_duration_enabled: false,
    max_call_duration_seconds: 900,
    max_call_duration_warn_seconds: 60,
    max_wait_destination_type: "",
    max_wait_destination_target: "",
    max_wait_post_announcement_action: "hangup",
    max_wait_post_announcement_target: "",

    // State: IVR Routing
    ivr_routes: {
      "1": { type: "", target: "" },
      "2": { type: "", target: "" },
      "3": { type: "", target: "" },
      "4": { type: "", target: "" },
      "5": { type: "", target: "" },
      "6": { type: "", target: "" },
      "7": { type: "", target: "" },
      "8": { type: "", target: "" },
      "9": { type: "", target: "" },
      "0": { type: "", target: "" },
      "*": { type: "", target: "" },
      "#": { type: "", target: "" }
    },

    // All Busy Fallback Routing
    all_busy_routing_enabled: false,
    all_busy_destination_type: "",
    all_busy_destination_target: "",
    all_busy_post_announcement_action: "hangup",
    all_busy_post_announcement_target: "",

    notify_missed_calls: false,
    notify_missed_channels: ["notification", "email"],
    show_queue_name: false,
    short_abandon_enabled: false,
    short_abandon_threshold_sec: 10,
    short_abandon_exclude_callback: true,

    // Per-Queue Agent Call Script (Temsilci Konuşma Metni)
    call_script_enabled: false,
    call_script_text: "",

    // Per-Queue Wallboard Proactive Threshold Alerts
    wallboard_alert_enabled: false,
    wallboard_alert_channels: "both",
    wallboard_alert_min_sla_pct: 80,
    wallboard_alert_max_waiting: 5,
    wallboard_alert_max_wait_sec: 60,
    wallboard_alert_cooldown_min: 15,

    // Per-Queue Smart Callback (Otomatik Geri Arama)
    smart_callback_enabled: false,
    smart_callback_max_wait_seconds: 60,
    smart_callback_queue_threshold: 3,
    smart_callback_max_retries: 3,
    smart_callback_retry_interval: 60,
    smart_callback_priority_level: "high",
    smart_callback_outbound_trunk_id: 1,
    smart_callback_missed_call_auto: true,

    // Per-Queue Post-Call Satisfaction Survey (Memnuniyet Anketi)
    survey_enabled: false,
    survey_channel: "dtmf",
    survey_scale: "1-5",
    survey_whatsapp_message: "",
    survey_question_announcement: "",
    survey_thank_you_announcement: "",
    survey_thank_you_text: "Değerlendirmeniz için teşekkür eder, iyi günler dileriz.",
    survey_thank_you_voice: "tr-TR-EmelNeural",
    survey_questions: [{ ...DEFAULT_SURVEY_QUESTION }],
    survey_timeout_sec: 10,
    survey_low_score_threshold: 2,
    survey_optin_enabled: false,
    survey_optin_announcement: "",
    survey_optin_text: "Görüşmeniz sonrasında hizmet kalitemizi değerlendirmek için kısa bir ankete katılmak ister misiniz? Katılmak için 1'e basınız, aksi halde lütfen bekleyiniz.",
    survey_optin_voice: "tr-TR-EmelNeural",
    survey_optin_accept_digit: "1",
    survey_optin_timeout_sec: 4,
    survey_optin_default_join: false,

    // Per-Queue Automatic Break (Otomatik Mola / RONA & Bağlantı Kopma)
    auto_pause_missed_enabled: false,
    auto_pause_missed_count: 1,
    auto_pause_disconnect_enabled: false,
    auto_pause_disconnect_grace_sec: 15,
    auto_pause_reconnect_mode: "manual",
    auto_pause_notify_user: true,
    auto_pause_notify_channels: "both",
    auto_pause_notify_supervisor: false,
    auto_pause_supervisor_channels: "both",

    // Per-Queue Automatic Logout (Mesai Sonu & Özel Saat/Gün Otomatik Çıkış)
    auto_logout_enabled: false,
    auto_logout_mode: "system_work_hours", // 'system_work_hours' | 'custom_schedule'
    auto_logout_time: "18:00",
    auto_logout_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    auto_logout_custom_schedule: {},
    auto_logout_action: "full_logout", // 'full_logout' | 'queue_pause'
    auto_logout_graceful_incall: true,
    auto_logout_close_breaks: true,
    auto_logout_block_offhours_login: false
  });

  // State for Members & Supervisors
  const [allUsers, setAllUsers] = useState([]);
  const [subscriberGroupsList, setSubscriberGroupsList] = useState([]);
  const [queueMembers, setQueueMembers] = useState([]); // { user_id, type: 'dynamic' | 'static', priority: 1, is_ai: boolean }
  const [supervisors, setSupervisors] = useState([]);
  const [systemRoles, setSystemRoles] = useState([]);
  const [systemWorkHoursCfg, setSystemWorkHoursCfg] = useState(null);
  const [agentQuotaInfo, setAgentQuotaInfo] = useState({ limit: null, isUnlimited: true, used: 0, tenantName: "" });
  const [agentQuotaModal, setAgentQuotaModal] = useState({ isOpen: false, used: 0, limit: 0 });

  useEffect(() => {
    if (isOpen) {
      // Fetch users
      const fetchUsers = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/users`);
          if (res.ok) {
            const data = await res.json();
            const list = (Array.isArray(data) ? data : (data?.users || [])).filter((u) => {
              const ext = String(u?.extension || "").trim();
              const uid = String(u?.id || "").trim().toLowerCase();
              const uname = String(u?.username || "").trim().toLowerCase();
              return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999" && uname !== "admin";
            });
            setAllUsers(list);
          }
        } catch (err) {
          console.error("Users fetch error:", err);
        }
      };
      fetchUsers();

      // Fetch Subscriber Groups
      const fetchSubscriberGroups = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/subscriber_groups`);
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data?.subscriber_groups || []);
            setSubscriberGroupsList(list);
          }
        } catch (err) {
          console.error("Subscriber groups fetch error:", err);
        }
      };
      fetchSubscriberGroups();

      // Fetch AI Agents
      const fetchAiAgents = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/ai-agents`);
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data?.agents || []);
            setAiAgentsList(list);
          }
        } catch (err) {
          console.error("AI agents fetch error:", err);
        }
      };
      fetchAiAgents();

      // Fetch Call Flows / Workflows
      const fetchLicenseQuota = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/license/status?t=${Date.now()}`, { credentials: "include" });
          if (res.ok) {
            const data = await res.json();
            const qInfo = data?.quotas?.queue_agents;
            if (qInfo) {
              setAgentQuotaInfo({
                limit: qInfo.limit !== null && qInfo.limit !== undefined ? Number(qInfo.limit) : null,
                isUnlimited: Boolean(qInfo.is_unlimited),
                used: Number(qInfo.used || 0),
                tenantName: data?.tenant_name || ""
              });
            } else if (data?.limits?.max_queue_agents !== null && data?.limits?.max_queue_agents !== undefined) {
              setAgentQuotaInfo({
                limit: Number(data.limits.max_queue_agents),
                isUnlimited: Boolean(data.is_unlimited) && Number(data.limits.max_queue_agents) >= 9999,
                used: Number(data?.usage?.used_queue_agents || 0),
                tenantName: data?.tenant_name || ""
              });
            } else {
              setAgentQuotaInfo({ limit: null, isUnlimited: true, used: 0, tenantName: data?.tenant_name || "" });
            }
          }
        } catch (_) {}
      };
      fetchLicenseQuota();
      const fetchCallFlows = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/call-flow/workflows`);
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data?.workflows || []);
            setCallFlowsList(list);
          }
        } catch (err) {
          console.error("Call flows fetch error:", err);
        }
      };
      fetchCallFlows();

      // System roles
      setSystemRoles([
        { role_code: "admin", name: "Sistem Yöneticisi", role_name: "Sistem Yöneticisi" },
        { role_code: "supervisor", name: "Takım Lideri", role_name: "Takım Lideri" },
        { role_code: "agent", name: "Müşteri Temsilcisi", role_name: "Müşteri Temsilcisi" },
      ]);
      const fetchRoles = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/roles`);
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data?.roles || []);
            if (list.length > 0) setSystemRoles(list);
          }
        } catch (err) {
          console.error("Roles fetch error:", err);
        }
      };
      fetchRoles();

      // Fetch announcements
      const fetchAnnouncements = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/announcements`);
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data?.announcements || []);
            setAnnouncementsList(list);
          }
        } catch (err) {
          console.error("Announcements fetch error:", err);
        }
      };
      fetchAnnouncements();

      const fetchRingGroups = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/ring-groups`);
          if (res.ok) {
            const data = await res.json();
            setRingGroupsList(Array.isArray(data) ? data : []);
          }
        } catch (err) {
          console.error("RingGroups fetch error:", err);
        }
      };
      fetchRingGroups();

      // Fetch Trunks for Outbound Smart Callback
      const fetchTrunks = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/trunks`);
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data?.trunks || []);
            setTrunksList(list);
          }
        } catch (err) {
          console.error("Trunks fetch error:", err);
        }
      };
      fetchTrunks();

      // Fetch System Work Hours for Auto-Logout preview
      const fetchWorkHours = async () => {
        try {
          const res = await tenantFetch(`${API_BASE}/api/settings/work-hours`);
          if (res.ok) {
            const data = await res.json();
            setSystemWorkHoursCfg(data?.work_hours || data || null);
          }
        } catch (err) {
          console.error("Work hours fetch error:", err);
        }
      };
      fetchWorkHours();

      if (queueData) {
        const existingQuestions =
          Array.isArray(queueData.survey_questions) && queueData.survey_questions.length > 0
            ? queueData.survey_questions.map((q, idx) => ({
                id: q.id || `q_${idx + 1}`,
                title: q.title || `${idx + 1}. Soru`,
                question_text:
                  q.question_text ||
                  "Görüşmemizi değerlendirmek için lütfen 1 ile 5 arasında bir puan tuşlayınız.",
                announcement_id: q.announcement_id || q.announcement || "",
                voice: q.voice || "tr-TR-EmelNeural",
                mode: q.mode || "tts"
              }))
            : [
                {
                  ...DEFAULT_SURVEY_QUESTION,
                  announcement_id: queueData.survey_question_announcement || ""
                }
              ];

        setFormData(prev => ({
          ...prev,
          max_concurrent_breaks: 0,
          ring_profile: "",
          disposition_codes: DEFAULT_DISPOSITION_CODES,
          periodic_announcement_interval: 30,
          announce_language: "tr",
          show_queue_name: false,
          all_busy_post_announcement_action: "hangup",
          all_busy_post_announcement_target: "",
          max_wait_post_announcement_action: "hangup",
          max_wait_post_announcement_target: "",
          smart_callback_enabled: false,
          smart_callback_max_wait_seconds: 60,
          smart_callback_queue_threshold: 3,
          smart_callback_max_retries: 3,
          smart_callback_retry_interval: 60,
          smart_callback_priority_level: "high",
          smart_callback_outbound_trunk_id: 1,
          smart_callback_missed_call_auto: true,
          survey_enabled: false,
          survey_scale: "1-5",
          survey_question_announcement: "",
          survey_thank_you_announcement: "",
          survey_thank_you_text: "Değerlendirmeniz için teşekkür eder, iyi günler dileriz.",
          survey_thank_you_voice: "tr-TR-EmelNeural",
          survey_timeout_sec: 10,
          survey_low_score_threshold: 2,
          survey_optin_enabled: false,
          survey_optin_announcement: "",
          survey_optin_text: "Görüşmeniz sonrasında hizmet kalitemizi değerlendirmek için kısa bir ankete katılmak ister misiniz? Katılmak için 1'e basınız, aksi halde lütfen bekleyiniz.",
          survey_optin_voice: "tr-TR-EmelNeural",
          survey_optin_accept_digit: "1",
          survey_optin_timeout_sec: 4,
          survey_optin_default_join: false,
          auto_pause_missed_enabled: false,
          auto_pause_missed_count: 1,
          auto_pause_disconnect_enabled: false,
          auto_pause_disconnect_grace_sec: 15,
          auto_pause_reconnect_mode: "manual",
          auto_pause_notify_user: true,
          auto_pause_notify_channels: "both",
          auto_pause_notify_supervisor: false,
          auto_pause_supervisor_channels: "both",
          auto_logout_enabled: false,
          auto_logout_mode: "system_work_hours",
          auto_logout_time: "18:00",
          auto_logout_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
          auto_logout_custom_schedule: {},
          auto_logout_action: "full_logout",
          auto_logout_graceful_incall: true,
          auto_logout_close_breaks: true,
          auto_logout_block_offhours_login: false,
          ...queueData,
          announce_language: queueData.announce_language || "tr",
          auto_logout_days: Array.isArray(queueData.auto_logout_days)
            ? queueData.auto_logout_days
            : ["monday", "tuesday", "wednesday", "thursday", "friday"],
          auto_logout_custom_schedule:
            queueData.auto_logout_custom_schedule && typeof queueData.auto_logout_custom_schedule === "object"
              ? queueData.auto_logout_custom_schedule
              : {},
          periodic_announcement_interval: Number(queueData.periodic_announcement_interval) > 0
            ? Number(queueData.periodic_announcement_interval)
            : 30,
          all_busy_post_announcement_action: queueData.all_busy_post_announcement_action || "hangup",
          all_busy_post_announcement_target: queueData.all_busy_post_announcement_target || "",
          max_wait_post_announcement_action: queueData.max_wait_post_announcement_action || "hangup",
          max_wait_post_announcement_target: queueData.max_wait_post_announcement_target || "",
          survey_questions: existingQuestions,
          survey_thank_you_text:
            queueData.survey_thank_you_text ||
            "Değerlendirmeniz için teşekkür eder, iyi günler dileriz.",
          survey_thank_you_voice: queueData.survey_thank_you_voice || "tr-TR-EmelNeural",
          survey_optin_enabled: Boolean(queueData.survey_optin_enabled),
          survey_optin_announcement: queueData.survey_optin_announcement || "",
          survey_optin_text:
            queueData.survey_optin_text ||
            "Görüşmeniz sonrasında hizmet kalitemizi değerlendirmek için kısa bir ankete katılmak ister misiniz? Katılmak için 1'e basınız, aksi halde lütfen bekleyiniz.",
          survey_optin_voice: queueData.survey_optin_voice || "tr-TR-EmelNeural",
          survey_optin_accept_digit: queueData.survey_optin_accept_digit || "1",
          survey_optin_timeout_sec: Number(queueData.survey_optin_timeout_sec) > 0 ? Number(queueData.survey_optin_timeout_sec) : 4,
          survey_optin_default_join: Boolean(queueData.survey_optin_default_join),
          smart_acw_enabled: queueData.smart_acw_enabled !== false,
          smart_acw_inactivity_sec: Number(queueData.smart_acw_inactivity_sec) >= 5 ? Number(queueData.smart_acw_inactivity_sec) : 12,
          smart_acw_max_sec: Number(queueData.smart_acw_max_sec) >= 15 ? Number(queueData.smart_acw_max_sec) : 90,
          require_disposition: Boolean(queueData.require_disposition),
          notify_missed_channels: Array.isArray(queueData.notify_missed_channels)
            ? queueData.notify_missed_channels
            : (typeof queueData.notify_missed_channels === "string"
                ? (() => {
                    try {
                      const parsed = JSON.parse(queueData.notify_missed_channels);
                      return Array.isArray(parsed) ? parsed : ["notification", "email"];
                    } catch {
                      return ["notification", "email"];
                    }
                  })()
                : ["notification", "email"]),
          short_abandon_enabled: Boolean(queueData.short_abandon_enabled),
          short_abandon_threshold_sec: Number(queueData.short_abandon_threshold_sec) >= 1 ? Number(queueData.short_abandon_threshold_sec) : 10,
          short_abandon_exclude_callback: queueData.short_abandon_exclude_callback !== false,
          call_script_enabled: Boolean(queueData.call_script_enabled),
          call_script_text: String(queueData.call_script_text || ""),
          max_call_duration_enabled: Boolean(queueData.max_call_duration_enabled),
          max_call_duration_seconds: Number(queueData.max_call_duration_seconds) >= 30 ? Number(queueData.max_call_duration_seconds) : 900,
          max_call_duration_warn_seconds: queueData.max_call_duration_warn_seconds !== undefined && queueData.max_call_duration_warn_seconds !== null ? Number(queueData.max_call_duration_warn_seconds) : 60,
          survey_channel: queueData.survey_channel || "dtmf",
          survey_whatsapp_message: String(queueData.survey_whatsapp_message || ""),
          wallboard_alert_enabled: Boolean(queueData.wallboard_alert_enabled),
          wallboard_alert_channels: queueData.wallboard_alert_channels || "both",
          wallboard_alert_min_sla_pct: queueData.wallboard_alert_min_sla_pct !== undefined && queueData.wallboard_alert_min_sla_pct !== null ? Number(queueData.wallboard_alert_min_sla_pct) : 80,
          wallboard_alert_max_waiting: queueData.wallboard_alert_max_waiting !== undefined && queueData.wallboard_alert_max_waiting !== null ? Number(queueData.wallboard_alert_max_waiting) : 5,
          wallboard_alert_max_wait_sec: queueData.wallboard_alert_max_wait_sec !== undefined && queueData.wallboard_alert_max_wait_sec !== null ? Number(queueData.wallboard_alert_max_wait_sec) : 60,
          wallboard_alert_cooldown_min: Number(queueData.wallboard_alert_cooldown_min) >= 1 ? Number(queueData.wallboard_alert_cooldown_min) : 15,
          disposition_codes: Array.isArray(queueData.disposition_codes) && queueData.disposition_codes.length > 0
            ? queueData.disposition_codes
            : DEFAULT_DISPOSITION_CODES
        }));
        
        // Ensure queueMembers have priority (1-10) & AI concurrency slot attributes
        const normalizedMembers = (queueData.queueMembers || []).map(qm => ({
          ...qm,
          priority: Math.max(1, Math.min(10, parseInt(qm.priority, 10) || 1)),
          type: qm.is_ai ? 'ai_pool' : (qm.type || 'dynamic'),
          ...(qm.is_ai ? { max_concurrent_calls: Math.max(1, Math.min(100, parseInt(qm.max_concurrent_calls || qm.slot_count || 5, 10) || 5)) } : {})
        }));
        setQueueMembers(normalizedMembers);
        setSupervisors(queueData.supervisors || []);
      } else {
        // Reset form
        setFormData({
          extension: "", name: "", strategy: "ringall", max_calls: 0, ring_time: 15, acw_time: 5,
          smart_acw_enabled: true, smart_acw_inactivity_sec: 12, smart_acw_max_sec: 90, require_disposition: false,
          max_concurrent_breaks: 0, ring_profile: "", disposition_codes: DEFAULT_DISPOSITION_CODES,
          join_announcement_enabled: false, join_announcement: "",
          periodic_announcement_enabled: false, periodic_announcement: "", periodic_announcement_interval: 30,
          hold_music_class: "default",
          position_announcement_enabled: false, position_announcement_interval: 60,
          estimated_hold_time_enabled: false, estimated_hold_time_interval: 60,
          announce_language: "tr",
          max_wait_time_enabled: false, max_wait_time: 120,
          max_wait_destination_type: "", max_wait_destination_target: "",
          max_wait_post_announcement_action: "hangup", max_wait_post_announcement_target: "",
          ivr_routes: {
            "1": { type: "", target: "" }, "2": { type: "", target: "" }, "3": { type: "", target: "" },
            "4": { type: "", target: "" }, "5": { type: "", target: "" }, "6": { type: "", target: "" },
            "7": { type: "", target: "" }, "8": { type: "", target: "" }, "9": { type: "", target: "" },
            "0": { type: "", target: "" }, "*": { type: "", target: "" }, "#": { type: "", target: "" }
          },
          all_busy_routing_enabled: false,
          all_busy_destination_type: "",
          all_busy_destination_target: "",
          all_busy_post_announcement_action: "hangup",
          all_busy_post_announcement_target: "",
          notify_missed_calls: false,
          notify_missed_channels: ["notification", "email"],
          show_queue_name: false,
          short_abandon_enabled: false,
          short_abandon_threshold_sec: 10,
          short_abandon_exclude_callback: true,
          call_script_enabled: false,
          call_script_text: "",
          max_call_duration_enabled: false,
          max_call_duration_seconds: 900,
          max_call_duration_warn_seconds: 60,
          wallboard_alert_enabled: false,
          wallboard_alert_channels: "both",
          wallboard_alert_min_sla_pct: 80,
          wallboard_alert_max_waiting: 5,
          wallboard_alert_max_wait_sec: 60,
          wallboard_alert_cooldown_min: 15,
          smart_callback_enabled: false,
          smart_callback_max_wait_seconds: 60,
          smart_callback_queue_threshold: 3,
          smart_callback_max_retries: 3,
          smart_callback_retry_interval: 60,
          smart_callback_priority_level: "high",
          smart_callback_outbound_trunk_id: 1,
          smart_callback_missed_call_auto: true,
          survey_enabled: false,
          survey_channel: "dtmf",
          survey_scale: "1-5",
          survey_whatsapp_message: "",
          survey_question_announcement: "",
          survey_thank_you_announcement: "",
          survey_thank_you_text: "Değerlendirmeniz için teşekkür eder, iyi günler dileriz.",
          survey_thank_you_voice: "tr-TR-EmelNeural",
          survey_questions: [{ ...DEFAULT_SURVEY_QUESTION }],
          survey_timeout_sec: 10,
          survey_low_score_threshold: 2,
          survey_optin_enabled: false,
          survey_optin_announcement: "",
          survey_optin_text: "Görüşmeniz sonrasında hizmet kalitemizi değerlendirmek için kısa bir ankete katılmak ister misiniz? Katılmak için 1'e basınız, aksi halde lütfen bekleyiniz.",
          survey_optin_voice: "tr-TR-EmelNeural",
          survey_optin_accept_digit: "1",
          survey_optin_timeout_sec: 4,
          survey_optin_default_join: false,
          auto_pause_missed_enabled: false,
          auto_pause_missed_count: 1,
          auto_pause_disconnect_enabled: false,
          auto_pause_disconnect_grace_sec: 15,
          auto_pause_reconnect_mode: "manual",
          auto_pause_notify_user: true,
          auto_pause_notify_channels: "both",
          auto_pause_notify_supervisor: false,
          auto_pause_supervisor_channels: "both",
          auto_logout_enabled: false,
          auto_logout_mode: "system_work_hours",
          auto_logout_time: "18:00",
          auto_logout_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
          auto_logout_custom_schedule: {},
          auto_logout_action: "full_logout",
          auto_logout_graceful_incall: true,
          auto_logout_close_breaks: true,
          auto_logout_block_offhours_login: false
        });
        setQueueMembers([]);
        setSupervisors([]);
      }
    }
  }, [isOpen, queueData]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : (type === 'number' && value !== '' ? parseInt(value) || 0 : value)
    }));
  };

  const handleSave = () => {
    setError(null);
    if (!formData.name || !formData.name.trim()) {
      setError("Lütfen kuyruk adını giriniz.");
      return;
    }
    const ext = parseInt(formData.extension);
    if (isNaN(ext) || ext <= 0) {
      setError("Lütfen geçerli bir kuyruk dahili numarası giriniz.");
      return;
    }

    const extStr = String(ext).trim();
    const qName = formData.name.trim();

    // Check duplicate extension
    const dupExtQueue = (allQueues || []).find(
      q => String(q.extension || q.queue_number || "").trim() === extStr && (!queueData || q.id !== queueData.id)
    );
    if (dupExtQueue) {
      setError(`Bu kuyruk numarası (${extStr}) zaten '${dupExtQueue.name || 'Kuyruk'}' tarafından kullanılıyor.`);
      return;
    }

    // Check duplicate name
    const dupNameQueue = (allQueues || []).find(
      q => String(q.name || "").trim().toLowerCase() === qName.toLowerCase() && (!queueData || q.id !== queueData.id)
    );
    if (dupNameQueue) {
      setError(`'${qName}' isimli bir kuyruk zaten mevcut. Lütfen farklı bir isim giriniz.`);
      return;
    }

    if (formData.notify_missed_calls && (!Array.isArray(formData.notify_missed_channels) || formData.notify_missed_channels.length === 0)) {
      setActiveTab("missed_notify");
      setError("Cevapsız Çağrıları Yöneticiye Bildir açıkken en az bir bildirim kanalı (Bildirim, E-Posta veya WhatsApp) seçmelisiniz.");
      return;
    }

    const normalizedQuestions = Array.isArray(formData.survey_questions) && formData.survey_questions.length > 0
      ? formData.survey_questions
      : [{ ...DEFAULT_SURVEY_QUESTION }];

    const firstAnnId = normalizedQuestions[0]?.announcement_id || formData.survey_question_announcement || "";

    if (onSave) {
      onSave(
        {
          ...formData,
          extension: extStr,
          name: qName,
          notify_missed_calls: Boolean(formData.notify_missed_calls),
          notify_missed_channels: Array.isArray(formData.notify_missed_channels)
            ? formData.notify_missed_channels
            : ["notification", "email"],
          periodic_announcement_interval: Math.max(5, Math.min(600, parseInt(formData.periodic_announcement_interval, 10) || 30)),
          short_abandon_enabled: Boolean(formData.short_abandon_enabled),
          short_abandon_threshold_sec: Math.max(1, Math.min(120, parseInt(formData.short_abandon_threshold_sec, 10) || 10)),
          short_abandon_exclude_callback: formData.short_abandon_exclude_callback !== false,
          call_script_enabled: Boolean(formData.call_script_enabled),
          call_script_text: String(formData.call_script_text || ""),
          max_call_duration_enabled: Boolean(formData.max_call_duration_enabled),
          max_call_duration_seconds: Math.max(30, Math.min(14400, parseInt(formData.max_call_duration_seconds, 10) || 900)),
          max_call_duration_warn_seconds: Math.max(0, Math.min(300, formData.max_call_duration_warn_seconds !== "" && formData.max_call_duration_warn_seconds !== null && formData.max_call_duration_warn_seconds !== undefined ? parseInt(formData.max_call_duration_warn_seconds, 10) : 60)),
          survey_channel: formData.survey_channel || "dtmf",
          survey_whatsapp_message: String(formData.survey_whatsapp_message || ""),
          wallboard_alert_enabled: Boolean(formData.wallboard_alert_enabled),
          wallboard_alert_channels: formData.wallboard_alert_channels || "both",
          wallboard_alert_min_sla_pct: Math.max(0, Math.min(100, parseInt(formData.wallboard_alert_min_sla_pct, 10) || 0)),
          wallboard_alert_max_waiting: Math.max(0, Math.min(200, parseInt(formData.wallboard_alert_max_waiting, 10) || 0)),
          wallboard_alert_max_wait_sec: Math.max(0, Math.min(3600, parseInt(formData.wallboard_alert_max_wait_sec, 10) || 0)),
          wallboard_alert_cooldown_min: Math.max(1, Math.min(1440, parseInt(formData.wallboard_alert_cooldown_min, 10) || 15)),
          survey_questions: normalizedQuestions,
          survey_question_announcement: firstAnnId,
          queueMembers,
          supervisors
        },
        (errMsg) => setError(errMsg)
      );
    } else {
      onClose();
    }
  };

  const normalizeAnnCategory = (a) => {
    const t = String(a?.type || "").trim().toLowerCase();
    if (t === "moh" || t === "music" || t === "hold_music") return "moh";
    if (t === "system" || t === "sistem") return "system";
    return "announcement";
  };

  const customAnnouncementsList = (announcementsList || []).filter(
    (a) => normalizeAnnCategory(a) === "announcement"
  );
  const mohAnnouncementsList = (announcementsList || []).filter(
    (a) => normalizeAnnCategory(a) === "moh"
  );
  const systemAnnouncementsList = (announcementsList || []).filter(
    (a) => normalizeAnnCategory(a) === "system"
  );

  const formatAnnouncementLabel = (a) => {
    if (!a) return "";
    const nameStr = String(a.name || "").trim();
    const rawOrigStr = String(a.original_filename || a.filename || "").trim();
    const origStr = /^tts_[0-9a-f]{6,}/i.test(rawOrigStr) ? "" : rawOrigStr;
    const cat = normalizeAnnCategory(a);
    const typeTag =
      cat === "moh"
        ? "🎵 Bekleme Müziği"
        : cat === "system"
        ? "🛡️ Sistem Anonsu"
        : "🔊 Özel Anons";
    if (nameStr && origStr && nameStr.toLowerCase() !== origStr.toLowerCase() && `${nameStr}.wav`.toLowerCase() !== origStr.toLowerCase() && `${nameStr}.mp3`.toLowerCase() !== origStr.toLowerCase()) {
      return `${nameStr} (${origStr}) • ${typeTag}`;
    }
    return `${nameStr || origStr || a.id} • ${typeTag}`;
  };

  const resolveAnnouncementVal = (val) => {
    if (!val) return "";
    const valStr = String(val).trim();
    const found = (announcementsList || []).find(a => 
      String(a.id) === valStr || 
      String(a.filename) === valStr || 
      String(a.name).trim() === valStr || 
      String(a.original_filename).trim() === valStr
    );
    return found ? String(found.id) : valStr;
  };

  const getTargetsForActionType = (type) => {
    if (type === "user") {
      return allUsers.map(u => ({ id: String(u.extension || u.id), label: `${u.full_name} (Dahili: ${u.extension})` }));
    } else if (type === "queue") {
      return (allQueues || []).filter(q => !queueData || q.id !== queueData.id).map(q => ({ id: String(q.extension), label: `${q.name} (${q.extension})` }));
    } else if (type === "ring_group") {
      return (ringGroupsList || []).map(rg => ({ id: String(rg.extension), label: `${rg.name} (${rg.extension})` }));
    } else if (type === "call_flow") {
      return (callFlowsList || []).map(cf => ({ id: String(cf.id), label: cf.name || `Akış #${cf.id}` }));
    } else if (type === "ai_agent") {
      return (aiAgentsList || []).map(a => ({ id: String(a.id), label: `🤖 ${a.name} (${a.model || 'AI'})` }));
    } else if (type === "announcement") {
      return [...customAnnouncementsList, ...systemAnnouncementsList].map(a => ({
        id: String(a.id || a.filename || a.name),
        label: formatAnnouncementLabel(a)
      }));
    }
    return [];
  };

  const getMaxWaitTargets = () => getTargetsForActionType(formData.max_wait_destination_type);

  const renderSidebarTabs = () => (
    <div className="w-64 bg-slate-50/50 dark:bg-slate-950/30 border-r border-slate-100 dark:border-slate-800/60 p-4 shrink-0 overflow-y-auto">
      <nav className="space-y-1">
        <button 
          type="button"
          onClick={() => setActiveTab("general")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'general' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <Settings size={16} /> Genel
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("disposition")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'disposition' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <BarChart2 size={16} /> Çağrı Sonuç Kodları
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("auto_pause")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'auto_pause' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <Shield size={16} /> Otomatik Mola
          </span>
          {(formData.auto_pause_missed_enabled || formData.auto_pause_disconnect_enabled) && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Otomatik Mola Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("auto_logout")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'auto_logout' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <LogOut size={16} /> Otomatik Çıkış
          </span>
          {formData.auto_logout_enabled && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Otomatik Logout Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("announcements")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'announcements' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <Volume2 size={16} /> Anons & Bekleme
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("max_wait_time")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'max_wait_time' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <Clock size={16} /> Maksimum Bekleme Süresi
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("max_call_duration")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'max_call_duration' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <AlertTriangle size={16} /> Maksimum Görüşme Süresi
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("ivr")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'ivr' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <PhoneForwarded size={16} /> Periyodik Anons
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("members")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'members' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <Users size={16} /> Üyeler & Yöneticiler
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("missed_notify")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'missed_notify' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <AlertCircle size={16} /> Cevapsız Çağrı Bildirimi
          </span>
          {formData.notify_missed_calls && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Cevapsız Çağrı Bildirimi Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("short_abandon")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'short_abandon' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <Clock size={16} /> Kısa Terk Eşiği
          </span>
          {formData.short_abandon_enabled && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Kısa Terk Eşiği Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("call_script")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'call_script' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <FileText size={16} /> Temsilci Konuşma Metni
          </span>
          {formData.call_script_enabled && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Temsilci Konuşma Metni Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("wallboard_alerts")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'wallboard_alerts' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <BellRing size={16} /> Wallboard Eşik Alarmları
          </span>
          {formData.wallboard_alert_enabled && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Wallboard Eşik Alarmları Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("busy_routing")}
          className={"w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'busy_routing' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <Bot size={16} /> Tüm Agent'lar Meşgul
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("smart_callback")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'smart_callback' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <Shuffle size={16} /> Otomatik Geri Arama
          </span>
          {formData.smart_callback_enabled && (
            <span className={"w-2 h-2 rounded-full " + bg + " shrink-0"} title="Otomatik Geri Arama Aktif" />
          )}
        </button>
        <button 
          type="button"
          onClick={() => setActiveTab("survey")}
          className={"w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " + (activeTab === 'survey' ? ("bg-white dark:bg-slate-800 " + text + " shadow-sm border border-slate-200 dark:border-slate-700") : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")}
        >
          <span className="flex items-center gap-3">
            <Star size={16} /> Memnuniyet Anketi
          </span>
          {formData.survey_enabled && (
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Memnuniyet Anketi Aktif" />
          )}
        </button>
      </nav>
    </div>
  );

  const renderGeneralTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[68vh]">
      {/* Grup 1: Temel Kuyruk Kimliği & Görünüm */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
        <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Settings size={15} className={text} />
            Temel Kuyruk Kimliği
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Kuyruğun santral numarası, görünen adı ve WebPhone ekranındaki karşılama etiketi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">Kuyruk İsmi</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Örn: Satış Kuyruğu"
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">Raporlarda ve canlı izleme ekranında görünecek kuyruk adı.</p>
          </div>

          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">Kuyruk Numarası (Dahili)</label>
            <input
              type="number"
              name="extension"
              value={formData.extension}
              onChange={handleChange}
              placeholder="Örn: 2000"
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">Numara planına göre 2000-2999 aralığında olmalıdır.</p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div>
            <label htmlFor="queue-show-name-toggle" className="block text-xs font-bold text-slate-800 dark:text-white cursor-pointer">
              Kuyruk İsmini Telefon Ekranında Göster
            </label>
            <p id="queue-show-name-desc" className="text-[11px] text-slate-500 mt-0.5">
              Bu kuyruktan temsilciye çağrı geldiğinde WebPhone ve Masa Telefonu (IP Telefon) ekranında arayan numara ile birlikte kuyruk ismini de gösterir.
            </p>
          </div>
          <label htmlFor="queue-show-name-toggle" className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              id="queue-show-name-toggle"
              type="checkbox"
              role="switch"
              name="show_queue_name"
              aria-describedby="queue-show-name-desc"
              checked={Boolean(formData.show_queue_name)}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus-visible:ring-2 ${ring} rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
          </label>
        </div>

        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-white">
              Zil Sesi Profili
            </label>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Bu kuyruktan çağrı geldiğinde IP telefonların ve WebPhone/Runa&apos;nın çalacağı özel zil profilini seçin.
            </p>
          </div>
          <select
            name="ring_profile"
            value={formData.ring_profile || ""}
            onChange={handleChange}
            className={`sm:w-56 px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} shrink-0`}
          >
            <option value="">Otomatik (Kuyruk Profili)</option>
            <option value="queue">Kuyruk / Çağrı Merkezi</option>
            <option value="vip">VIP / Öncelikli Çağrı</option>
            <option value="urgent">Acil / Hızlı Uyarı</option>
            <option value="external">Dış Hat / Standart</option>
            <option value="internal">İç Hat / Kısa Çalma</option>
          </select>
        </div>

        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
              <Globe size={14} className={`${text} shrink-0`} />
              <span>Kuyruk Anons Dili (Lisan)</span>
            </label>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Kuyruk girişi, sıra bilgisi ve tahmini bekleme süresi sistem anonslarının hangi dilde okunacağını seçin.
            </p>
          </div>
          <select
            name="announce_language"
            value={formData.announce_language || "tr"}
            onChange={handleChange}
            className={`sm:w-56 px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} shrink-0`}
          >
            <option value="tr">Türkçe (Varsayılan)</option>
            <option value="en">İngilizce</option>
            <option value="de">Almanca</option>
            <option value="fr">Fransızca</option>
            <option value="ar">Arapça</option>
            <option value="ru">Rusça</option>
          </select>
        </div>
      </div>

      {/* Grup 2: Çağrı Dağıtım & Çalma Düzeni */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
        <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <PhoneCall size={15} className={text} />
            Çağrı Dağıtım & Çalma Ayarları
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Kuyruğa gelen çağrıların temsilcilere hangi strateji ve çalma süresiyle dağıtılacağını belirleyin.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">Çalma Düzeni (Strategy)</label>
            <select
              name="strategy"
              value={formData.strategy}
              onChange={handleChange}
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            >
              {strategies.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <p className="text-[10px] text-slate-500 mt-1.5">Çağrının müsait temsilciler arasında dağıtılma algoritması.</p>
          </div>

          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">Temsilci Çalma Süresi (Sn)</label>
            <input
              type="number"
              name="ring_time"
              value={formData.ring_time}
              onChange={handleChange}
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">Bir temsilcinin telefonu sıradaki temsilciye geçmeden önce en fazla kaç saniye çalsın?</p>
          </div>
        </div>
      </div>

      {/* Grup 3: Kapasite & Temsilci Çalışma Kuralları */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
        <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Users size={15} className={text} />
            Kapasite, ACW & Mola Limitleri
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Kuyruk bekleme kapasitesi, çağrı sonrası işlem süresi (ACW) ve eşzamanlı mola kuralları.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">Maks. Bekleyen Çağrı</label>
            <input
              type="number"
              name="max_calls"
              value={formData.max_calls}
              onChange={handleChange}
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">Kuyrukta bekleyebilecek maksimum çağrı (0 = Sınırsız).</p>
          </div>

          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">ACW Süresi (Sn)</label>
            <input
              type="number"
              min={0}
              name="acw_time"
              value={formData.acw_time}
              onChange={handleChange}
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">Çağrı sonrası işlem/not alma süresi (0 = Kapalı).</p>
          </div>

          <div className="flex flex-col">
            <label className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 whitespace-nowrap">Maks. Eşzamanlı Mola</label>
            <input
              type="number"
              min={0}
              name="max_concurrent_breaks"
              value={formData.max_concurrent_breaks ?? 0}
              onChange={handleChange}
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all mt-auto`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">Aynı anda molaya çıkabilecek temsilci sayısı (0 = Sınırsız).</p>
          </div>
        </div>

        {/* Akıllı ACW (Not Yazma / Dikte Koruması) */}
        <div className={`mt-4 p-4 rounded-2xl border transition-all ${formData.smart_acw_enabled !== false ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800"}`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h5 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <span>Akıllı ACW — Not / Dikte Koruması</span>
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Temsilci çağrı sonrası not yazarken veya sesle dikte ederken yeni kuyruk çağrısı bağlamaz; not kaydedildiğinde veya hareketsizlik/tavan süresi dolunca otomatik Müsait olur.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={formData.smart_acw_enabled !== false}
                onChange={(e) => setFormData((prev) => ({ ...prev, smart_acw_enabled: e.target.checked }))}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all ${formData.smart_acw_enabled !== false ? bg : ""}`} />
            </label>
          </div>

          {formData.smart_acw_enabled !== false && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/80">
              <div className="flex flex-col">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Hareketsizlik Zaman Aşımı (Sn)
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={formData.smart_acw_inactivity_sec ?? 12}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      smart_acw_inactivity_sec: Math.max(5, Math.min(60, Number(e.target.value) || 12))
                    }))
                  }
                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                />
                <p className="text-[10px] text-slate-500 mt-1">Yazma/dikte durduktan kaç saniye sonra sayaç devam etsin (Örn: 12 sn).</p>
              </div>
              <div className="flex flex-col">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Maksimum Uzatma Tavanı (Sn)
                </label>
                <input
                  type="number"
                  min={15}
                  max={300}
                  value={formData.smart_acw_max_sec ?? 90}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      smart_acw_max_sec: Math.max(15, Math.min(300, Number(e.target.value) || 90))
                    }))
                  }
                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                />
                <p className="text-[10px] text-slate-500 mt-1">Suistimali önlemek için toplam üst sınır (Örn: 90 sn).</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderDispositionTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[68vh]">
      {/* Zorunlu Sonuç Kodu Kilidi */}
      <div className={`p-4 rounded-2xl border transition-all ${formData.require_disposition ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800"}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h5 className="text-xs font-bold text-slate-800 dark:text-white">
              Sonuç Kodu Seçimini Zorunlu Tut
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Aktif edildiğinde temsilci bu kuyruktan gelen görüşme sonunda bir sonuç kodu seçmeden ACW ekranını kapatamaz.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={Boolean(formData.require_disposition)}
              onChange={(e) => setFormData((prev) => ({ ...prev, require_disposition: e.target.checked }))}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all ${formData.require_disposition ? bg : ""}`} />
          </label>
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 dark:border-slate-800 pb-4">
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2 whitespace-nowrap">
              <BarChart2 size={15} className={text} />
              Çağrı Sonuç Kodları
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Temsilcilerin görüşme sonunda veya ACW süresinde tek tıkla seçebileceği çağrı sonuç etiketleri.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={newDispositionCode}
              onChange={(e) => setNewDispositionCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const val = newDispositionCode.trim();
                  if (val && !(formData.disposition_codes || []).includes(val)) {
                    setFormData(prev => ({
                      ...prev,
                      disposition_codes: [...(prev.disposition_codes || []), val]
                    }));
                    setNewDispositionCode("");
                  }
                }
              }}
              placeholder="Yeni sonuç kodu ekle..."
              className={`w-56 text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
            />
            <button
              type="button"
              onClick={() => {
                const val = newDispositionCode.trim();
                if (val && !(formData.disposition_codes || []).includes(val)) {
                  setFormData(prev => ({
                    ...prev,
                    disposition_codes: [...(prev.disposition_codes || []), val]
                  }));
                  setNewDispositionCode("");
                }
              }}
              title="Yeni Sonuç Kodu Ekle"
              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition-all shadow-sm"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 min-h-[110px] flex flex-wrap items-start content-start gap-2.5">
          {(formData.disposition_codes || []).map((code, idx) => (
            <span
              key={`${code}-${idx}`}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold ${lightBg} ${text} border ${borderLight} shadow-sm`}
            >
              <span>{code}</span>
              <button
                type="button"
                onClick={() =>
                  setFormData(prev => ({
                    ...prev,
                    disposition_codes: (prev.disposition_codes || []).filter((_, i) => i !== idx)
                  }))
                }
                className="hover:opacity-75 p-0.5 rounded-md transition-opacity"
                title="Kaldır"
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {(!formData.disposition_codes || formData.disposition_codes.length === 0) && (
            <div className="w-full py-6 text-center text-xs text-slate-400 italic">
              Henüz çağrı sonuç kodu tanımlanmadı. Sağ üstteki alandan yeni etiket ekleyebilirsiniz.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Hızlı Ekle:</span>
          {["Satış Yapıldı", "Bilgi Verildi", "Tekrar Aranacak", "Teknik Destek", "İptal / Şikayet", "Randevu Oluşturuldu", "Yanlış Numara"].map((preset) => {
            const exists = (formData.disposition_codes || []).includes(preset);
            return (
              <button
                key={preset}
                type="button"
                disabled={exists}
                onClick={() => {
                  if (!exists) {
                    setFormData(prev => ({
                      ...prev,
                      disposition_codes: [...(prev.disposition_codes || []), preset]
                    }));
                  }
                }}
                className={`text-[11px] px-2.5 py-1 rounded-lg border font-semibold transition-all ${
                  exists
                    ? "border-slate-200 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-400"
                }`}
              >
                + {preset}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderAutoPauseTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[68vh]">
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-5">
        <div className="border-b border-slate-200/60 dark:border-slate-800 pb-4">
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Shield size={15} className={text} />
            Otomatik Mola & Temsilci Bildirim Kuralları
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Temsilci çağrı kaçırdığında veya WebPhone/SIP bağlantısı koptuğunda otomatik molaya alınır, yeni çağrı gönderilmez ve canlı izleme panelinde antrasit/siyah renkte işaretlenir.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Çağrı Kaçırmada Otomatik Mola (RONA) */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-white">Çağrı Kaçırmada Otomatik Mola</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Temsilci çalan çağrıyı açmazsa veya reddederse otomatik molaya al.
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                <input
                  type="checkbox"
                  name="auto_pause_missed_enabled"
                  checked={Boolean(formData.auto_pause_missed_enabled)}
                  onChange={handleChange}
                  className="sr-only peer"
                />
                <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
              </label>
            </div>

            {formData.auto_pause_missed_enabled && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Üst Üste Kaçırılan Çağrı Limiti
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    name="auto_pause_missed_count"
                    value={formData.auto_pause_missed_count ?? 1}
                    onChange={handleChange}
                    className={`w-24 text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  />
                  <span className="text-[11px] text-slate-500">çağrı cevapsız kalırsa otomatik mola başlatılır.</span>
                </div>
              </div>
            )}
          </div>

          {/* 2. Bağlantı Koptuğunda Otomatik Mola */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-white">Bağlantı Koptuğunda Otomatik Mola</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Web Telefon / SIP bağlantısı koptuğunda temsilciyi otomatik molaya al.
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                <input
                  type="checkbox"
                  name="auto_pause_disconnect_enabled"
                  checked={Boolean(formData.auto_pause_disconnect_enabled)}
                  onChange={handleChange}
                  className="sr-only peer"
                />
                <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
              </label>
            </div>

            {formData.auto_pause_disconnect_enabled && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Kopma Tolerans Süresi (Sn)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={120}
                    name="auto_pause_disconnect_grace_sec"
                    value={formData.auto_pause_disconnect_grace_sec ?? 15}
                    onChange={handleChange}
                    className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  />
                  <span className="block text-[10px] text-slate-400 mt-1">Anlık sayfa yenilemelerini tolere eder.</span>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Bağlantı Geldiğinde Davranış
                  </label>
                  <select
                    name="auto_pause_reconnect_mode"
                    value={formData.auto_pause_reconnect_mode || "manual"}
                    onChange={handleChange}
                    className={`w-full text-xs px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="manual">Molada Kalsın (Manuel Müsait)</option>
                    <option value="auto">Otomatik Müsait&apos;e Döndür</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3. Otomatik Molaya Düşen Temsilciye Bildirim (E-Posta & WhatsApp) */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start justify-between sm:justify-start gap-3 flex-1">
            <div className="flex-1">
              <div className="text-xs font-bold text-slate-800 dark:text-white">
                Otomatik Molaya Düşen Temsilciye Bildirim Gönder (E-Posta / WhatsApp)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Temsilcinin haberi olmayabileceği durumlar için kullanıcı profilindeki E-Posta ve GSM/WhatsApp numarasına anında uyarı iletilir.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                name="auto_pause_notify_user"
                checked={Boolean(formData.auto_pause_notify_user ?? true)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
            </label>
          </div>

          {Boolean(formData.auto_pause_notify_user ?? true) && (
            <div className="shrink-0 sm:border-l border-slate-100 dark:border-slate-800 sm:pl-4">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Bildirim Kanalı</label>
              <select
                name="auto_pause_notify_channels"
                value={formData.auto_pause_notify_channels || "both"}
                onChange={handleChange}
                className={`text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white font-semibold focus:outline-none focus:ring-2 ${ring}`}
              >
                <option value="both">WhatsApp + E-Posta</option>
                <option value="whatsapp">Sadece WhatsApp</option>
                <option value="email">Sadece E-Posta</option>
              </select>
            </div>
          )}
        </div>

        {/* 4. Kuyruk Yöneticisine Bildir (E-Posta & WhatsApp) */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start justify-between sm:justify-start gap-3 flex-1">
            <div className="flex-1">
              <div className="flex items-center flex-wrap gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  Kuyruk Yöneticisine Bildir (E-Posta / WhatsApp)
                </span>
                {supervisors.length > 0 ? (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${lightBg} ${text} ${borderLight}`}>
                    {supervisors.length} Yönetici Seçili
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                    Üyeler sekmesinden yönetici seçin
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Temsilci otomatik molaya düştüğünde kuyruk yöneticilerine hangi numaradan gelen çağrının kaçıncı saniyesinde, neden ve hangi kullanıcının otomatik molaya düştüğü bilgisiyle anında bildirim gönderilir.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                name="auto_pause_notify_supervisor"
                checked={Boolean(formData.auto_pause_notify_supervisor ?? false)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
            </label>
          </div>

          {Boolean(formData.auto_pause_notify_supervisor ?? false) && (
            <div className="shrink-0 sm:border-l border-slate-100 dark:border-slate-800 sm:pl-4">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Yönetici Bildirim Kanalı</label>
              <select
                name="auto_pause_supervisor_channels"
                value={formData.auto_pause_supervisor_channels || "both"}
                onChange={handleChange}
                className={`text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white font-semibold focus:outline-none focus:ring-2 ${ring}`}
              >
                <option value="both">WhatsApp + E-Posta</option>
                <option value="whatsapp">Sadece WhatsApp</option>
                <option value="email">Sadece E-Posta</option>
              </select>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderAutoLogoutTab = () => {
    const activeDaysList = Array.isArray(formData.auto_logout_days)
      ? formData.auto_logout_days
      : ["monday", "tuesday", "wednesday", "thursday", "friday"];
    const customScheduleMap =
      formData.auto_logout_custom_schedule && typeof formData.auto_logout_custom_schedule === "object"
        ? formData.auto_logout_custom_schedule
        : {};
    const usePerDayCustomTimes = Boolean(customScheduleMap._per_day_enabled);

    const toggleAutoLogoutDay = (dayKey) => {
      setFormData((prev) => {
        const cur = Array.isArray(prev.auto_logout_days)
          ? prev.auto_logout_days
          : ["monday", "tuesday", "wednesday", "thursday", "friday"];
        const exists = cur.includes(dayKey);
        const nextDays = exists ? cur.filter((d) => d !== dayKey) : [...cur, dayKey];
        return { ...prev, auto_logout_days: nextDays };
      });
    };

    const updatePerDayLogoutTime = (dayKey, timeVal) => {
      setFormData((prev) => {
        const curMap =
          prev.auto_logout_custom_schedule && typeof prev.auto_logout_custom_schedule === "object"
            ? { ...prev.auto_logout_custom_schedule }
            : {};
        curMap[dayKey] = {
          ...(curMap[dayKey] || {}),
          logout_time: timeVal
        };
        return { ...prev, auto_logout_custom_schedule: curMap };
      });
    };

    return (
      <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[68vh]">
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-5">
          {/* Üst Başlık ve Aç/Kapat Toggle */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <LogOut size={15} className={text} />
                Kuyruk Otomatik Çıkış (Mesai Sonu Otomatik Logout)
              </h4>
              <p className="text-[11px] text-slate-500 mt-1">
                Vardiya veya mesai bittiğinde tarayıcısını açık unutan temsilcileri otomatik olarak kuyruktan çıkarır ve açık unutulan molaları sonlandırır.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                name="auto_logout_enabled"
                checked={Boolean(formData.auto_logout_enabled)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:${bg}`}></div>
            </label>
          </div>

          {formData.auto_logout_enabled && (
            <>
              {/* 1. Zamanlama Modu Seçimi */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Otomatik Çıkış Zamanlama Modu
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Mod A: Sistem Mesai Saatlerine Göre */}
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, auto_logout_mode: "system_work_hours" }))}
                    className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
                      (formData.auto_logout_mode || "system_work_hours") === "system_work_hours"
                        ? `${lightBg} ${border} ring-2 ${ring}`
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        (formData.auto_logout_mode || "system_work_hours") === "system_work_hours"
                          ? `${bg} text-white`
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      <Clock size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                          Sistem Mesai Saatlerine Göre
                        </span>
                        {(formData.auto_logout_mode || "system_work_hours") === "system_work_hours" && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${bg} text-white`}>
                            Seçili
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        Merkezi <strong>Mesai &amp; Tatil Takvimi</strong> ayarlarını baz alır. Her günün mesai bitiş saatinde ve resmi tatillerde otomatik çıkış yapar.
                      </p>
                    </div>
                  </button>

                  {/* Mod B: Özel Saat ve Gün Ayarı */}
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, auto_logout_mode: "custom_schedule" }))}
                    className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
                      formData.auto_logout_mode === "custom_schedule"
                        ? `${lightBg} ${border} ring-2 ${ring}`
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        formData.auto_logout_mode === "custom_schedule"
                          ? `${bg} text-white`
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      <Calendar size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                          Özel Saat ve Gün Ayarı
                        </span>
                        {formData.auto_logout_mode === "custom_schedule" && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${bg} text-white`}>
                            Seçili
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        Bu kuyruğa özel vardiya bitiş saati ve aktif günler tanımlayın (Örn: Hafta içi 18:00, Cumartesi 14:00 veya Gece Vardiyası).
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. Mod Detay Paneli */}
              {(formData.auto_logout_mode || "system_work_hours") === "system_work_hours" ? (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <Clock size={14} className={text} />
                      Merkezi Sistem Mesai Takvimi Özeti
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      Sistem Ayarları &gt; Mesai &amp; Tatil Takvimi
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                    {AUTO_LOGOUT_WEEK_DAYS.map((d) => {
                      const dayCfg = systemWorkHoursCfg?.weekly_schedule?.[d.key] || {
                        enabled: !["saturday", "sunday"].includes(d.key),
                        start: "09:00",
                        end: "18:00"
                      };
                      return (
                        <div
                          key={d.key}
                          className={`p-2.5 rounded-xl border text-center ${
                            dayCfg.enabled
                              ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
                              : "border-slate-100 dark:border-slate-800/50 bg-slate-100/40 dark:bg-slate-900/30 opacity-60"
                          }`}
                        >
                          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">{d.short}</div>
                          {dayCfg.enabled ? (
                            <div className={`text-[11px] font-extrabold mt-1 ${text}`}>
                              Çıkış: {dayCfg.end || "18:00"}
                            </div>
                          ) : (
                            <div className="text-[10px] font-semibold text-slate-400 mt-1">Kapalı</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3.5">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-white">
                        Kuyruğa Özel Otomatik Çıkış Günleri &amp; Saati
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Seçili günlerde belirtilen saat geldiğinde kuyruktaki temsilciler otomatik olarak çıkarılır.
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            auto_logout_days: ["monday", "tuesday", "wednesday", "thursday", "friday"]
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                      >
                        Hafta İçi
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            auto_logout_days: AUTO_LOGOUT_WEEK_DAYS.map((d) => d.key)
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                      >
                        Tüm Günler
                      </button>
                    </div>
                  </div>

                  {/* Gün Seçim Butonları */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-2">
                      Otomatik Çıkış Uygulanacak Günler
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {AUTO_LOGOUT_WEEK_DAYS.map((day) => {
                        const isSelected = activeDaysList.includes(day.key);
                        return (
                          <button
                            key={day.key}
                            type="button"
                            onClick={() => toggleAutoLogoutDay(day.key)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? `${bg} text-white border-transparent shadow-sm`
                                : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300"
                            }`}
                          >
                            {isSelected && <Check size={12} />}
                            <span>{day.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Genel Çıkış Saati & Gün Bazlı Farklı Saat Seçeneği */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Varsayılan Otomatik Çıkış Saati
                          </label>
                          <input
                            type="time"
                            name="auto_logout_time"
                            value={formData.auto_logout_time || "18:00"}
                            onChange={handleChange}
                            className={`text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white font-bold focus:outline-none focus:ring-2 ${ring}`}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-4">
                          {["17:30", "18:00", "18:30", "19:00", "20:00", "22:00", "23:59"].map((presetTime) => (
                            <button
                              key={presetTime}
                              type="button"
                              onClick={() => setFormData((prev) => ({ ...prev, auto_logout_time: presetTime }))}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                                (formData.auto_logout_time || "18:00") === presetTime
                                  ? `${lightBg} ${text} ${borderLight}`
                                  : "border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                              }`}
                            >
                              {presetTime}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={usePerDayCustomTimes}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setFormData((prev) => ({
                              ...prev,
                              auto_logout_custom_schedule: {
                                ...(prev.auto_logout_custom_schedule || {}),
                                _per_day_enabled: checked
                              }
                            }));
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          Her gün için ayrı çıkış saati belirle
                        </span>
                      </label>
                    </div>

                    {usePerDayCustomTimes && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5 pt-2">
                        {AUTO_LOGOUT_WEEK_DAYS.map((day) => {
                          const isDayActive = activeDaysList.includes(day.key);
                          const dayTime =
                            customScheduleMap?.[day.key]?.logout_time ||
                            formData.auto_logout_time ||
                            "18:00";
                          return (
                            <div
                              key={day.key}
                              className={`p-2.5 rounded-xl border ${
                                isDayActive
                                  ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                                  : "border-slate-100 dark:border-slate-900 opacity-45 pointer-events-none"
                              }`}
                            >
                              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                {day.short}
                              </div>
                              <input
                                type="time"
                                value={dayTime}
                                onChange={(e) => updatePerDayLogoutTime(day.key, e.target.value)}
                                className="w-full text-[11px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-bold"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Otomatik Çıkış Davranışı & Güvenlik Kuralları */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-white">
                      Otomatik Çıkış Kapsamı (Aksiyon)
                    </label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Saat geldiğinde temsilci oturumunun nasıl sonlandırılacağını seçin.
                    </p>
                  </div>
                  <select
                    name="auto_logout_action"
                    value={formData.auto_logout_action || "full_logout"}
                    onChange={handleChange}
                    className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white font-bold focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="full_logout">Tam Çevrimdışı Yap (Kuyruk Oturumunu Kapat - Önerilen)</option>
                    <option value="queue_pause">Sadece Kuyrukta Pasife Al (Çağrı Dağıtımını Durdur)</option>
                  </select>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-white">
                        Aktif Görüşmeyi Kesme (Graceful Logout)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Temsilci o anda müşteriyle konuşuyorsa çağrıyı kesmez; görüşme biter bitmez çıkış yapar.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      name="auto_logout_graceful_incall"
                      checked={Boolean(formData.auto_logout_graceful_incall ?? true)}
                      onChange={handleChange}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-white">
                        Açık Unutulan Molaları Otomatik Bitir
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Mesai sonunda açık kalmış mola sürelerini otomatik kapatarak ertesi güne sarkmasını önler.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      name="auto_logout_close_breaks"
                      checked={Boolean(formData.auto_logout_close_breaks ?? true)}
                      onChange={handleChange}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-white">
                        Mesai Saatleri Dışında Oturum Açmayı Kısıtla
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Kuyruk mesai saatleri dışındayken temsilcilerin tekrar Müsait (Online) olmasını engeller.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      name="auto_logout_block_offhours_login"
                      checked={Boolean(formData.auto_logout_block_offhours_login)}
                      onChange={handleChange}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderAnnouncementsTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[68vh]">
      {/* Grup 0: Kuyruk Sistem Anonsları Lisan Seçimi */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <label
              htmlFor="queue-announce-language-select"
              className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white"
            >
              <Globe size={15} className={`${text} shrink-0`} />
              <span>Kuyruk Anons Dili (Lisan)</span>
            </label>
            <p className="text-[11px] text-slate-500 mt-1">
              Sıra numarası, tahmini bekleme süresi ve yerleşik kuyruk sistem anonsları seçtiğiniz dilde otomatik seslendirilir.
            </p>
          </div>
          <select
            id="queue-announce-language-select"
            name="announce_language"
            value={formData.announce_language || "tr"}
            onChange={handleChange}
            className={`sm:w-56 px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} shrink-0`}
          >
            <option value="tr">Türkçe (Varsayılan)</option>
            <option value="en">İngilizce</option>
            <option value="de">Almanca</option>
            <option value="fr">Fransızca</option>
            <option value="ar">Arapça</option>
            <option value="ru">Rusça</option>
          </select>
        </div>
      </div>

      {/* Grup 1: Karşılama & Giriş Anonsu */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="queue-join-announcement-toggle"
              className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
            >
              <Volume2 size={15} className={`${text} shrink-0`} />
              <span>Giriş Anonsu</span>
            </label>
            <p id="queue-join-announcement-desc" className="text-[11px] text-slate-500 mt-1">
              Kuyruğa çağrı girdiğinde temsilciye bağlanmadan önce çalınacak karşılama anonsu.
            </p>
          </div>
          <label htmlFor="queue-join-announcement-toggle" className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              id="queue-join-announcement-toggle"
              type="checkbox"
              role="switch"
              name="join_announcement_enabled"
              aria-describedby="queue-join-announcement-desc"
              checked={Boolean(formData.join_announcement_enabled)}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus-visible:ring-2 ${ring} rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
          </label>
        </div>

        {formData.join_announcement_enabled && (
          <div className="pt-1">
            <label
              htmlFor="queue-join-announcement-select"
              className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Çalınacak Karşılama Anonsu
            </label>
            <select
              id="queue-join-announcement-select"
              name="join_announcement"
              value={resolveAnnouncementVal(formData.join_announcement)}
              onChange={handleChange}
              className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
            >
              <option value="">Özel Anonslar&apos;dan Seçin...</option>
              {formData.join_announcement && !customAnnouncementsList.some(a => String(a.id) === String(resolveAnnouncementVal(formData.join_announcement))) && (
                <option value={resolveAnnouncementVal(formData.join_announcement)}>
                  {(() => {
                    const legacy = announcementsList.find(x => String(x.id) === String(resolveAnnouncementVal(formData.join_announcement)));
                    return legacy ? formatAnnouncementLabel(legacy) : `${formData.join_announcement} (Kayıtlı Anons)`;
                  })()}
                </option>
              )}
              {customAnnouncementsList.map(a => (
                <option key={a.id || a.filename || a.name} value={a.id}>{formatAnnouncementLabel(a)}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Grup 2: Bekleme Müziği Seçimi */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
        <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Music size={15} className={`${text} shrink-0`} />
            <span>Bekleme Müziği Seçimi</span>
          </h4>
          <p id="queue-hold-music-desc" className="text-[11px] text-slate-500 mt-0.5">
            Müşteri kuyrukta beklerken Anons Yönetimi &gt; Bekleme Müzikleri sekmesinden dinletilecek müzik.
          </p>
        </div>

        <div>
          <label
            htmlFor="queue-hold-music-select"
            className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Aktif Bekleme Müziği Sınıfı
          </label>
          <select
            id="queue-hold-music-select"
            name="hold_music_class"
            aria-describedby="queue-hold-music-desc"
            value={resolveAnnouncementVal(formData.hold_music_class) || "default"}
            onChange={handleChange}
            className={`w-full text-sm px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
          >
            <option value="default">Varsayılan Sistem Bekleme Müziği (default)</option>
            {formData.hold_music_class && formData.hold_music_class !== "default" && !mohAnnouncementsList.some(a => String(a.id) === String(resolveAnnouncementVal(formData.hold_music_class))) && (
              <option value={resolveAnnouncementVal(formData.hold_music_class)}>
                {(() => {
                  const legacy = announcementsList.find(x => String(x.id) === String(resolveAnnouncementVal(formData.hold_music_class)));
                  return legacy ? formatAnnouncementLabel(legacy) : formData.hold_music_class;
                })()}
              </option>
            )}
            {mohAnnouncementsList.map(a => (
              <option key={a.id || a.filename || a.name} value={a.id}>
                {formatAnnouncementLabel(a)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grup 3: Otomatik Bekleme Bilgilendirmeleri */}
      <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
        <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <PhoneCall size={15} className={`${text} shrink-0`} />
            <span>Otomatik Bekleme Bilgilendirmeleri</span>
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Çağrı kuyrukta beklerken müşteriye otomatik olarak okunacak durum ve süre anonslarını yönetin.
          </p>
        </div>

        <div className="space-y-3">
          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <label
                htmlFor="queue-pos-announcement-toggle"
                className="flex items-center text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
              >
                Sıra Numarası Anonsu
              </label>
              <p id="queue-pos-announcement-desc" className="text-[11px] text-slate-500 mt-1">
                Kuyrukta bekleyen müşteriye güncel sıra numarasını otomatik olarak sesli bildirir.
              </p>
            </div>
            <label htmlFor="queue-pos-announcement-toggle" className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                id="queue-pos-announcement-toggle"
                type="checkbox"
                role="switch"
                name="position_announcement_enabled"
                aria-describedby="queue-pos-announcement-desc"
                checked={Boolean(formData.position_announcement_enabled)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus-visible:ring-2 ${ring} rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
            </label>
          </div>

          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <label
                htmlFor="queue-est-hold-toggle"
                className="flex items-center text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
              >
                Tahmini Bekleme Süresi Anonsu
              </label>
              <p id="queue-est-hold-desc" className="text-[11px] text-slate-500 mt-1">
                Kuyrukta bekleyen müşteriye ortalama tahmini bekleme süresini otomatik olarak sesli bildirir.
              </p>
            </div>
            <label htmlFor="queue-est-hold-toggle" className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                id="queue-est-hold-toggle"
                type="checkbox"
                role="switch"
                name="estimated_hold_time_enabled"
                aria-describedby="queue-est-hold-desc"
                checked={Boolean(formData.estimated_hold_time_enabled)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 bg-slate-200 dark:bg-slate-700 peer-focus-visible:ring-2 ${ring} rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:${bg}`}></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );

  const renderMaxCallDurationTab = () => {
    const durSec = Math.max(30, parseInt(formData.max_call_duration_seconds, 10) || 900);
    const durMin = Math.round(durSec / 60);
    const warnSec = Math.max(0, parseInt(formData.max_call_duration_warn_seconds ?? 60, 10) || 0);
    return (
      <div className="p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[60vh]">
        <div className="p-4 bg-slate-50/50 dark:bg-slate-800/20 rounded-2xl border border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-4">
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <AlertTriangle size={16} className={text} />
              Maksimum Görüşme Süresi & Otomatik Sonlandırma
            </h4>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Aktif konuşma süresi (yanıtlandıktan itibaren) belirlenen limiti aştığında çağrı santral tarafından otomatik olarak sonlandırılır.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              name="max_call_duration_enabled"
              checked={Boolean(formData.max_call_duration_enabled)}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 ${formData.max_call_duration_enabled ? bg : "bg-slate-200 dark:bg-slate-700"}`}></div>
          </label>
        </div>

        {formData.max_call_duration_enabled && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Maksimum Görüşme Süresi (Dakika)
              </label>
              <input
                type="number"
                min={1}
                max={240}
                value={durMin}
                onChange={(e) => {
                  const m = Math.max(1, Math.min(240, parseInt(e.target.value, 10) || 1));
                  setFormData((prev) => ({ ...prev, max_call_duration_seconds: m * 60 }));
                }}
                placeholder="Örn: 15"
                className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white font-semibold`}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Seçili değer: <strong>{durMin} dakika ({durSec} saniye)</strong>. Bekleme süresi bu süreye dahil değildir.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Kapanmadan Önce Web Telefon Uyarısı (Saniye)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                name="max_call_duration_warn_seconds"
                value={warnSec}
                onChange={handleChange}
                placeholder="Örn: 60"
                className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white font-semibold`}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                {warnSec > 0
                  ? `Çağrının kapanmasına ${warnSec} saniye kala temsilcinin Web Telefon ekranında geri sayımlı uyarı gösterilir.`
                  : "0 girilirse önceden uyarı gösterilmez, süre dolunca doğrudan kapanır."}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderMaxWaitTimeTab = () => (
    <div className="p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[60vh]">
      {/* Switch Header */}
      <div className="p-4 bg-slate-50/50 dark:bg-slate-800/20 rounded-2xl border border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
        <div>
          <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Clock size={16} className={text} />
            Maksimum Bekleme Süresi & Düşüş (Timeout) Yönlendirmesi
          </h4>
          <p className="text-[10px] text-slate-500 mt-0.5">Müşteri kuyrukta belirlenen maksimum bekleme süresini aştığında otomatik olarak seçilen hedefe aktarılır.</p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input 
            type="checkbox" 
            name="max_wait_time_enabled" 
            checked={formData.max_wait_time_enabled || false} 
            onChange={handleChange} 
            className="sr-only peer" 
          />
          <div className={`w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
        </label>
      </div>

      {formData.max_wait_time_enabled && (
        <div className="space-y-6 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Maksimum Bekleme Süresi (Saniye)
            </label>
            <input 
              type="number" 
              name="max_wait_time" 
              value={formData.max_wait_time || 120} 
              onChange={handleChange} 
              placeholder="Örn: 120"
              className={`w-full max-w-xs text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-semibold`}
            />
            <p className="text-[10px] text-slate-500 mt-1">Çağrının kuyrukta bekletileceği maksimum süre. Süre dolduğunda aşağıdaki hedef çalışır.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100 dark:border-slate-800">
            {/* 1. Hedef Türü */}
            <div>
              <label htmlFor="max-wait-dest-type" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                1. Hedef Tipi Seçin
              </label>
              <select
                id="max-wait-dest-type"
                name="max_wait_destination_type"
                value={formData.max_wait_destination_type || ""}
                onChange={(e) => {
                  handleChange(e);
                  setFormData(prev => ({ ...prev, max_wait_destination_target: "" }));
                }}
                className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
              >
                <option value="">İşlem Yok (Kapat)</option>
                <option value="user">👤 Dahiliye Aktar</option>
                <option value="ring_group">📞 Çalma Grubuna Aktar</option>
                <option value="queue">👥 Başka Kuyruğa Aktar</option>
                <option value="call_flow">🔀 Çağrı Akışına Aktar</option>
                <option value="ai_agent">🤖 AI Temsilciye Aktar</option>
                <option value="mobile_transfer">📱 Mobil Numaraya Transfer (GSM)</option>
                <option value="voicemail">📩 Sesli Mesaja Aktar</option>
                <option value="announcement">🔊 Anons Çal</option>
              </select>
            </div>

            {/* 2. Hedef Seçin */}
            {formData.max_wait_destination_type && (
              <div>
                <label htmlFor="max-wait-dest-target" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {formData.max_wait_destination_type === "announcement" ? "2. Çalınacak Anonsu Seçin" : "2. Hedef Seçin"}
                </label>
                {formData.max_wait_destination_type === "voicemail" ? (
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                    Maksimum bekleme süresi dolduğunda çağrı sesli mesaj kutusuna aktarılacaktır.
                  </div>
                ) : formData.max_wait_destination_type === "mobile_transfer" ? (
                  <input
                    id="max-wait-dest-target"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    name="max_wait_destination_target"
                    placeholder="GSM Cep Telefonu Numarası Girin (Örn: 05321234567)"
                    value={formData.max_wait_destination_target || ""}
                    onChange={handleChange}
                    className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                  />
                ) : (
                  <select
                    id="max-wait-dest-target"
                    name="max_wait_destination_target"
                    value={formData.max_wait_destination_type === "announcement" ? resolveAnnouncementVal(formData.max_wait_destination_target) : (formData.max_wait_destination_target || "")}
                    onChange={handleChange}
                    className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                  >
                    <option value="">Seçiniz...</option>
                    {getMaxWaitTargets().map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* 3. Anons Sonrası Çağrı Yönlendirmesi (Maksimum Bekleme Süresi) */}
            {formData.max_wait_destination_type === "announcement" && (
              <div className="md:col-span-2 pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                <div>
                  <h5 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <PhoneForwarded size={15} className={text} />
                    Anons Sonrası Çağrı Yönlendirmesi
                  </h5>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bekleme süresi anonsu tamamlandıktan hemen sonra çağrıya uygulanacak işlemi seçin.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label htmlFor="max-wait-post-ann-action" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      3. Anons Bittikten Sonra İşlem
                    </label>
                    <select
                      id="max-wait-post-ann-action"
                      name="max_wait_post_announcement_action"
                      value={formData.max_wait_post_announcement_action || "hangup"}
                      onChange={(e) => {
                        handleChange(e);
                        setFormData(prev => ({ ...prev, max_wait_post_announcement_target: "" }));
                      }}
                      className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                    >
                      <option value="hangup">📴 Çağrıyı Kapat (Sonlandır)</option>
                      <option value="continue_queue">⏳ Mevcut Kuyrukta Beklemeye Devam Et</option>
                      <option value="queue">👥 Başka Bir Kuyruğa Aktar</option>
                      <option value="user">👤 Kullanıcı / Dahiliye Aktar</option>
                      <option value="call_flow">🔀 Arama Akışına (Call Flow) Aktar</option>
                      <option value="ai_agent">🤖 Yapay Zeka (AI) Temsilcisine Aktar</option>
                      <option value="mobile_transfer">📱 Mobil Numaraya Transfer (GSM)</option>
                      <option value="voicemail">📩 Sesli Mesaja Aktar</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="max-wait-post-ann-target" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      4. Anons Sonrası Hedef
                    </label>
                    {(formData.max_wait_post_announcement_action || "hangup") === "hangup" ? (
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                        Seçilen anons tamamlandığında çağrı otomatik olarak sonlandırılacaktır.
                      </div>
                    ) : formData.max_wait_post_announcement_action === "continue_queue" ? (
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                        Anons tamamlandığında müşteri mevcut kuyrukta sırasını koruyarak beklemeye devam edecektir.
                      </div>
                    ) : formData.max_wait_post_announcement_action === "voicemail" ? (
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                        Anons tamamlandığında çağrı sesli mesaj kutusuna aktarılacaktır.
                      </div>
                    ) : formData.max_wait_post_announcement_action === "mobile_transfer" ? (
                      <input
                        id="max-wait-post-ann-target"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        name="max_wait_post_announcement_target"
                        placeholder="GSM Cep Telefonu Numarası Girin (Örn: 05321234567)"
                        value={formData.max_wait_post_announcement_target || ""}
                        onChange={handleChange}
                        className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                      />
                    ) : (
                      <select
                        id="max-wait-post-ann-target"
                        name="max_wait_post_announcement_target"
                        value={formData.max_wait_post_announcement_target || ""}
                        onChange={handleChange}
                        className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                      >
                        <option value="">Hedef Seçiniz...</option>
                        {getTargetsForActionType(formData.max_wait_post_announcement_action).map(t => (
                          <option key={t.id} value={t.id}>{t.label}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const handleIvrChange = (digit, field, value) => {
    setFormData(prev => ({
      ...prev,
      ivr_routes: {
        ...prev.ivr_routes,
        [digit]: {
          ...(prev.ivr_routes?.[digit] || { type: "", target: "" }),
          [field]: value
        }
      }
    }));
  };

  const renderIvrTab = () => {
    const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "*", "#"];
    return (
      <div className="p-6 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[60vh] space-y-6">
        {/* Periyodik Anons Aç/Kapat, Ses Kaydı & Tekrar Süresi Seçimi */}
        <div className="p-5 bg-slate-50/70 dark:bg-slate-800/30 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor="queue-periodic-ann-toggle" className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2 cursor-pointer">
                <Volume2 size={15} className={text} /> Periyodik Anons Ayarları
              </label>
              <p id="queue-periodic-ann-desc" className="text-[11px] text-slate-500 mt-0.5">
                Bekleme sırasında belirli saniye aralıklarıyla çalacak anonsu açın, ses kaydını ve çalma sıklığını seçin.
              </p>
            </div>
            <label htmlFor="queue-periodic-ann-toggle" className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                id="queue-periodic-ann-toggle"
                type="checkbox"
                role="switch"
                name="periodic_announcement_enabled"
                aria-describedby="queue-periodic-ann-desc"
                checked={Boolean(formData.periodic_announcement_enabled)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-9 h-5 bg-slate-200 dark:bg-slate-700 peer-focus-visible:ring-2 ${ring} rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
            </label>
          </div>
          
          {formData.periodic_announcement_enabled && (
            <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800/60 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7">
                <label htmlFor="queue-periodic-ann-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Periyodik Anons Ses Kaydı (Özel Anonslar)
                </label>
                <select 
                  id="queue-periodic-ann-select"
                  name="periodic_announcement" 
                  value={resolveAnnouncementVal(formData.periodic_announcement)} 
                  onChange={handleChange} 
                  className={`w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                >
                  <option value="">Özel Anonslar&apos;dan Seçin...</option>
                  {formData.periodic_announcement && !customAnnouncementsList.some(a => String(a.id) === String(resolveAnnouncementVal(formData.periodic_announcement))) && (
                    <option value={resolveAnnouncementVal(formData.periodic_announcement)}>
                      {(() => {
                        const legacy = announcementsList.find(x => String(x.id) === String(resolveAnnouncementVal(formData.periodic_announcement)));
                        return legacy ? formatAnnouncementLabel(legacy) : `${formData.periodic_announcement} (Kayıtlı Anons)`;
                      })()}
                    </option>
                  )}
                  {customAnnouncementsList.map(a => (
                    <option key={a.id || a.filename || a.name} value={a.id}>{formatAnnouncementLabel(a)}</option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-1.5">
                  Anons Yönetimi &gt; Özel Anonslar altından yüklenen veya üretilen ses kayıtları listelenir.
                </p>
              </div>

              <div className="lg:col-span-5">
                <label htmlFor="queue-periodic-ann-interval" className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Clock size={13} className={text} /> Tekrar Çalma Sıklığı (Saniye)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="queue-periodic-ann-interval"
                    type="number"
                    min={5}
                    max={600}
                    step={5}
                    name="periodic_announcement_interval"
                    aria-describedby="queue-periodic-ann-interval-desc"
                    value={formData.periodic_announcement_interval ?? 30}
                    onChange={handleChange}
                    className={`w-full text-xs pl-3 pr-24 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-bold`}
                  />
                  <span className="absolute right-3 text-[11px] font-semibold text-slate-400 pointer-events-none">
                    saniyede bir
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {[15, 30, 45, 60, 90, 120].map((sec) => {
                    const isSelected = Number(formData.periodic_announcement_interval || 30) === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setFormData((prev) => ({ ...prev, periodic_announcement_interval: sec }))}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all border ${
                          isSelected
                            ? `${bg} text-white ${border} shadow-sm`
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                      >
                        {sec} sn
                      </button>
                    );
                  })}
                </div>
                <p id="queue-periodic-ann-interval-desc" className="text-[10px] text-slate-500 mt-1.5">
                  Önceki anons bittikten kaç saniye sonra tekrar çalacağını belirler (5–600 sn).
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Anons Sırasında Tuşlama Yönlendirmeleri */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <PhoneForwarded size={15} className={text} /> Anons Sırasında IVR Tuşlama Seçenekleri
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">Müşteri periyodik anons dinlerken bir tuşa basarsa yapılacak yönlendirmeyi belirleyin.</p>
            </div>
            {!formData.periodic_announcement_enabled && (
              <span className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg font-semibold border border-amber-200/80 dark:border-amber-800/80">
                Tuşlamaları seçmek için yukarıdan Periyodik Anons'u açın
              </span>
            )}
          </div>

          <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 transition-all duration-300 ${!formData.periodic_announcement_enabled ? 'opacity-40 pointer-events-none filter blur-[0.3px]' : ''}`}>
            {digits.map(digit => {
              const route = formData.ivr_routes?.[digit] || { type: "", target: "" };
              return (
                <div key={digit} className="p-3.5 bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex flex-col justify-between space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-7 h-7 rounded-xl ${lightBg} ${text} font-black text-xs flex items-center justify-center shrink-0`}>
                      {digit}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-white">Tuşu</span>
                  </div>
                  
                  <div className="space-y-2">
                    <select 
                      value={route.type} 
                      onChange={(e) => {
                        handleIvrChange(digit, 'type', e.target.value);
                        handleIvrChange(digit, 'target', '');
                      }}
                      className={`w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 ${ring} text-slate-800 dark:text-white transition-all`}
                    >
                      <option value="">İşlem Yok</option>
                      <option value="user">Dahiliye Aktar</option>
                      <option value="queue">Kuyruğa Aktar</option>
                      <option value="announcement">Anons Çal</option>
                      <option value="call_flow">Çağrı Akışına Aktar</option>
                      <option value="ai_agent">AI Temsilciye Aktar</option>
                    </select>

                    {route.type === "user" && (
                      <select 
                        value={route.target} 
                        onChange={(e) => handleIvrChange(digit, 'target', e.target.value)}
                        className={`w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Dahili Seçin...</option>
                        {allUsers.map(u => <option key={u.id} value={u.extension}>{u.full_name} ({u.extension})</option>)}
                      </select>
                    )}

                    {route.type === "queue" && (
                      <select 
                        value={route.target} 
                        onChange={(e) => handleIvrChange(digit, 'target', e.target.value)}
                        className={`w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Kuyruk Seçin...</option>
                        {(allQueues || []).map(q => <option key={q.id} value={q.extension}>{q.name} ({q.extension})</option>)}
                      </select>
                    )}

                    {route.type === "announcement" && (
                      <select 
                        value={resolveAnnouncementVal(route.target)} 
                        onChange={(e) => handleIvrChange(digit, 'target', e.target.value)}
                        className={`w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Özel Anons Seçin...</option>
                        {customAnnouncementsList.length > 0 && (
                          <optgroup label="Özel Anonslar">
                            {customAnnouncementsList.map(a => <option key={a.id || a.filename || a.name} value={a.id}>{formatAnnouncementLabel(a)}</option>)}
                          </optgroup>
                        )}
                        {systemAnnouncementsList.length > 0 && (
                          <optgroup label="Sistem Anonsları">
                            {systemAnnouncementsList.map(a => <option key={a.id || a.filename || a.name} value={a.id}>{formatAnnouncementLabel(a)}</option>)}
                          </optgroup>
                        )}
                      </select>
                    )}

                    {route.type === "call_flow" && (
                      <select 
                        value={route.target} 
                        onChange={(e) => handleIvrChange(digit, 'target', e.target.value)}
                        className={`w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Çağrı Akışı Seçin...</option>
                        {(callFlowsList || []).map(cf => <option key={cf.id} value={cf.id}>{cf.name || `Akış #${cf.id}`}</option>)}
                      </select>
                    )}

                    {route.type === "ai_agent" && (
                      <select 
                        value={route.target} 
                        onChange={(e) => handleIvrChange(digit, 'target', e.target.value)}
                        className={`w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">AI Temsilci Seçin...</option>
                        {(aiAgentsList || []).map(a => <option key={a.id} value={a.id}>🤖 {a.name} ({a.model || 'AI'})</option>)}
                      </select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const getRoleLabel = (roleCode) => {
    const r = systemRoles.find(x => x.role_code === roleCode);
    return r ? (r.name || r.role_name || roleCode) : (roleCode || "Kullanıcı");
  };

  const getGroupMemberUserIds = (group, usersList = allUsers) => {
    const rawExts = group?.extensions || group?.members || [];
    const matchedIds = [];
    rawExts.forEach(val => {
      const u = (usersList || []).find(
        usr => usr.id === val || String(usr.id) === String(val) || String(usr.extension) === String(val)
      );
      if (u && !matchedIds.includes(u.id)) {
        matchedIds.push(u.id);
      }
    });
    return matchedIds;
  };

  const renderMembersTab = () => {
    // Canonical key helpers for unique human queue-agent license counting (max_queue_agents)
    const aiIdSet = new Set();
    (aiAgentsList || []).forEach(a => {
      if (a?.id !== undefined && a?.id !== null) {
        aiIdSet.add(String(a.id).trim());
        aiIdSet.add(`ai_${String(a.id).trim()}`);
      }
    });
    const toHumanCanonKey = (rawId, rawExt = "") => {
      const sId = String(rawId ?? "").trim();
      const sExt = String(rawExt ?? "").trim();
      if (!sId && !sExt) return null;
      const matchedU = (allUsers || []).find(
        u => (sId && (String(u.id) === sId || String(u.extension) === sId)) || (sExt && String(u.extension) === sExt)
      );
      if (matchedU) return `u:${String(matchedU.id)}`;
      if (sExt && /^\d+$/.test(sExt)) return `e:${sExt}`;
      if (sId && !sId.startsWith("group_") && !sId.startsWith("ai_") && !aiIdSet.has(sId) && sId !== "undefined" && sId !== "null") {
        return `u:${sId}`;
      }
      return null;
    };
    const collectHumansFromMembers = (rawList, targetSet) => {
      let arr = rawList;
      if (typeof arr === "string") {
        try { arr = JSON.parse(arr); } catch (_) { arr = []; }
      }
      if (!Array.isArray(arr)) return;
      arr.forEach(m => {
        const isObj = m && typeof m === "object";
        const mUid = String(isObj ? (m.user_id ?? m.id ?? "") : (m ?? "")).trim();
        const mExt = String(isObj ? (m.extension ?? "") : (/^\d+$/.test(mUid) ? mUid : "")).trim();
        const mType = String(isObj ? (m.type ?? "") : "").trim().toLowerCase();
        const isAi = (isObj && Boolean(m.is_ai)) || mType === "ai_pool" || mUid.startsWith("ai_") || aiIdSet.has(mUid);
        const isGrp = (isObj && Boolean(m.is_subscriber_group)) || mUid.startsWith("group_");
        if (isAi) return;
        if (isGrp) {
          const gid = mUid.replace("group_", "");
          const grpObj = (subscriberGroupsList || []).find(g => String(g.id) === gid);
          if (grpObj) {
            getGroupMemberUserIds(grpObj, allUsers).forEach(uid => {
              const k = toHumanCanonKey(uid);
              if (k) targetSet.add(k);
            });
          }
          return;
        }
        const k = toHumanCanonKey(mUid, mExt);
        if (k) targetSet.add(k);
      });
    };

    const editingQId = queueData?.id !== undefined && queueData?.id !== null ? String(queueData.id) : null;
    const editingQExt = String(queueData?.extension || queueData?.queue_number || "").trim();
    const otherQueuesAgentKeys = new Set();
    (allQueues || []).forEach(q => {
      if (!q || typeof q !== "object") return;
      const qId = q.id !== undefined && q.id !== null ? String(q.id) : null;
      const qExt = String(q.extension || q.queue_number || "").trim();
      if ((editingQId && qId === editingQId) || (editingQExt && qExt === editingQExt)) return;
      collectHumansFromMembers(q.queueMembers ?? q.members, otherQueuesAgentKeys);
    });
    const currentQueueAgentKeys = new Set();
    collectHumansFromMembers(queueMembers, currentQueueAgentKeys);
    const totalUniqueAgentKeys = new Set([...otherQueuesAgentKeys, ...currentQueueAgentKeys]);
    const agentLimit = (!agentQuotaInfo.isUnlimited && agentQuotaInfo.limit !== null && agentQuotaInfo.limit !== undefined)
      ? Number(agentQuotaInfo.limit)
      : null;

    // Combine Subscriber Groups, Human Users, and AI Agents
    const combinedAvailable = [
      ...(subscriberGroupsList || []).map(g => {
        const memberUserIds = getGroupMemberUserIds(g, allUsers);
        return {
          id: `group_${g.id}`,
          group_id: g.id,
          full_name: g.name,
          extension: `Abone Grubu (${memberUserIds.length} Abone)`,
          role: "subscriber_group",
          is_subscriber_group: true,
          is_ai: false,
          memberUserIds
        };
      }),
      ...allUsers.map(u => ({ ...u, is_ai: false, is_subscriber_group: false })),
      ...aiAgentsList.map(a => ({
        id: `ai_${a.id}`,
        ai_id: a.id,
        full_name: `🤖 ${a.name} (${a.model || 'AI'})`,
        extension: `AI Agent`,
        role: "ai_agent",
        is_ai: true,
        is_subscriber_group: false,
        avatar: "https://cdn-icons-png.flaticon.com/512/4712/4712035.png"
      }))
    ];

    // Filter unassigned members
    const unassignedMembers = combinedAvailable.filter(u => 
      !queueMembers.find(qm => String(qm.user_id) === String(u.id) || (u.ai_id && String(qm.user_id) === String(u.ai_id)))
    );

    const filteredUnassigned = unassignedMembers.filter(u =>
      !memberSearchQuery || 
      String(u.full_name || "").toLowerCase().includes(memberSearchQuery.toLowerCase()) || 
      String(u.extension || "").toLowerCase().includes(memberSearchQuery.toLowerCase())
    );

    const filteredSelectedMembers = queueMembers.filter(qm => {
      if (!selectedMemberSearchQuery.trim()) return true;
      const q = selectedMemberSearchQuery.trim().toLowerCase();
      const isSubGroup = !!qm.is_subscriber_group || String(qm.user_id || "").startsWith("group_");
      if (isSubGroup) {
        const grpId = String(qm.user_id).replace("group_", "");
        const grpObj = (subscriberGroupsList || []).find(g => String(g.id) === grpId);
        const grpName = grpObj ? String(grpObj.name || "") : `Abone Grubu #${grpId}`;
        return grpName.toLowerCase().includes(q) || "abone grubu".includes(q);
      }
      const user = allUsers.find(x => String(x.id) === String(qm.user_id));
      const ai = aiAgentsList.find(x => String(x.id) === String(qm.user_id));
      const nameStr = user ? String(user.full_name || "") : (ai ? String(ai.name || "") : `Üye #${qm.user_id}`);
      const extStr = user ? String(user.extension || "") : (ai ? "ai yapay zeka" : "");
      return nameStr.toLowerCase().includes(q) || extStr.toLowerCase().includes(q);
    });

    // Supervisor lists — include all tenant users regardless of role code (custom roles, agents, team leads, etc.)
    const isSupervisorSelected = (uid) => supervisors.some(sid => String(sid) === String(uid));
    const eligibleSupervisors = allUsers.filter(u => !isSupervisorSelected(u.id));
    const filteredEligibleSupervisors = eligibleSupervisors.filter(u => {
      if (!supervisorSearchQuery.trim()) return true;
      const q = supervisorSearchQuery.trim().toLowerCase();
      return (
        String(u.full_name || "").toLowerCase().includes(q) ||
        String(u.extension || "").toLowerCase().includes(q) ||
        String(getRoleLabel(u.role) || "").toLowerCase().includes(q)
      );
    });

    const selectedSupervisors = allUsers.filter(u => isSupervisorSelected(u.id));
    const filteredSelectedSupervisors = selectedSupervisors.filter(u => {
      if (!selectedSupervisorSearchQuery.trim()) return true;
      const q = selectedSupervisorSearchQuery.trim().toLowerCase();
      return (
        String(u.full_name || "").toLowerCase().includes(q) ||
        String(u.extension || "").toLowerCase().includes(q) ||
        String(getRoleLabel(u.role) || "").toLowerCase().includes(q)
      );
    });

    const toggleMember = (user) => {
      const targetId = user.ai_id || user.id;
      const isSubGroup = !!user.is_subscriber_group || String(targetId || "").startsWith("group_");

      if (isSubGroup) {
        const grpKey = String(targetId);
        const grpId = grpKey.replace("group_", "");
        const grpObj = (subscriberGroupsList || []).find(g => String(g.id) === grpId);
        const memberUserIds = user.memberUserIds || (grpObj ? getGroupMemberUserIds(grpObj, allUsers) : []);
        const exists = queueMembers.some(qm => String(qm.user_id) === grpKey);

        if (exists) {
          // Abone grubu çıkarıldığında hem grubu hem de içindeki kullanıcıları (başka seçili grupta değillerse) çıkar
          setQueueMembers(prev => {
            const remainingGroupKeys = prev
              .map(qm => String(qm.user_id))
              .filter(uid => uid.startsWith("group_") && uid !== grpKey);
            const protectedUserIds = new Set();
            remainingGroupKeys.forEach(rk => {
              const otherGid = rk.replace("group_", "");
              const otherGrp = (subscriberGroupsList || []).find(g => String(g.id) === otherGid);
              if (otherGrp) {
                getGroupMemberUserIds(otherGrp, allUsers).forEach(uid => protectedUserIds.add(String(uid)));
              }
            });
            return prev.filter(qm => {
              const qid = String(qm.user_id);
              if (qid === grpKey) return false;
              if (memberUserIds.some(uid => String(uid) === qid) && !protectedUserIds.has(qid)) return false;
              return true;
            });
          });
        } else {
          // Abone grubu eklendiğinde benzersiz insan temsilci lisans kotasını kontrol et
          if (agentLimit !== null) {
            const newGroupHumans = new Set();
            memberUserIds.forEach(uid => {
              const k = toHumanCanonKey(uid);
              if (k && !totalUniqueAgentKeys.has(k)) newGroupHumans.add(k);
            });
            if (newGroupHumans.size > 0 && (totalUniqueAgentKeys.size + newGroupHumans.size) > agentLimit) {
              setAgentQuotaModal({ isOpen: true, used: totalUniqueAgentKeys.size, limit: agentLimit });
              return;
            }
          }
          // Abone grubu eklendiğinde hem abone grubunu hem de içindeki tüm user'ları ekle
          setQueueMembers(prev => {
            const next = [...prev];
            if (!next.some(qm => String(qm.user_id) === grpKey)) {
              next.push({
                user_id: grpKey,
                type: 'dynamic',
                is_ai: false,
                is_subscriber_group: true,
                priority: 1
              });
            }
            memberUserIds.forEach(uid => {
              if (!next.some(qm => String(qm.user_id) === String(uid))) {
                next.push({
                  user_id: uid,
                  type: 'dynamic',
                  is_ai: false,
                  priority: 1
                });
              }
            });
            return next;
          });
        }
        return;
      }

      const exists = queueMembers.find(qm => String(qm.user_id) === String(targetId) || String(qm.user_id) === String(user.id));
      if (exists) {
        setQueueMembers(prev => prev.filter(qm => String(qm.user_id) !== String(targetId) && String(qm.user_id) !== String(user.id)));
      } else {
        // İnsan kullanıcı eklenirken benzersiz kuyruk temsilcisi (Agent) lisans kotasını kontrol et
        if (!user.is_ai && agentLimit !== null) {
          const uKey = toHumanCanonKey(targetId, user.extension);
          if (uKey && !totalUniqueAgentKeys.has(uKey) && (totalUniqueAgentKeys.size + 1) > agentLimit) {
            setAgentQuotaModal({ isOpen: true, used: totalUniqueAgentKeys.size, limit: agentLimit });
            return;
          }
        }
        setQueueMembers(prev => [...prev, { 
          user_id: targetId, 
          type: user.is_ai ? 'ai_pool' : 'dynamic', 
          is_ai: !!user.is_ai,
          ...(user.is_ai ? { max_concurrent_calls: 5 } : {}),
          priority: 1 
        }]);
      }
    };

    const updateMemberType = (userId, newType) => {
      if (String(userId).startsWith("group_")) {
        const grpId = String(userId).replace("group_", "");
        const grpObj = (subscriberGroupsList || []).find(g => String(g.id) === grpId);
        const memberIds = grpObj ? getGroupMemberUserIds(grpObj, allUsers).map(String) : [];
        setQueueMembers(prev => prev.map(qm => (String(qm.user_id) === String(userId) || memberIds.includes(String(qm.user_id))) ? { ...qm, type: newType } : qm));
        return;
      }
      setQueueMembers(prev => prev.map(qm => qm.user_id === userId ? { ...qm, type: newType } : qm));
    };

    const updateMemberPriority = (userId, newPriority) => {
      if (String(userId).startsWith("group_")) {
        const grpId = String(userId).replace("group_", "");
        const grpObj = (subscriberGroupsList || []).find(g => String(g.id) === grpId);
        const memberIds = grpObj ? getGroupMemberUserIds(grpObj, allUsers).map(String) : [];
        setQueueMembers(prev => prev.map(qm => (String(qm.user_id) === String(userId) || memberIds.includes(String(qm.user_id))) ? { ...qm, priority: newPriority } : qm));
        return;
      }
      setQueueMembers(prev => prev.map(qm => qm.user_id === userId ? { ...qm, priority: newPriority } : qm));
    };

    const updateMemberConcurrency = (userId, rawVal) => {
      const parsed = parseInt(rawVal, 10);
      const safeVal = Number.isFinite(parsed) ? Math.max(1, Math.min(100, parsed)) : 1;
      setQueueMembers(prev => prev.map(qm => qm.user_id === userId ? { ...qm, max_concurrent_calls: safeVal, type: 'ai_pool' } : qm));
    };

    const toggleSupervisor = (user) => {
      const exists = supervisors.some(sid => String(sid) === String(user.id));
      if (exists) {
        setSupervisors(prev => prev.filter(id => String(id) !== String(user.id)));
      } else {
        setSupervisors(prev => [...prev, user.id]);
      }
    };

    return (
      <div className="flex flex-col flex-1 min-h-0 h-full animate-in fade-in slide-in-from-bottom-2 duration-300">
        
        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center p-4 px-6 gap-2 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/60 shrink-0 sticky top-0 z-10 backdrop-blur-sm">
          <button 
            type="button"
            onClick={() => setMemberView("agents")}
            className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${memberView === 'agents' ? `${bg} text-white shadow-sm` : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'}`}
          >
            Kuyruk Temsilcileri (İnsan, Abone Grubu & AI)
          </button>
          <button 
            type="button"
            onClick={() => setMemberView("supervisors")}
            className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${memberView === 'supervisors' ? `${bg} text-white shadow-sm` : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'}`}
          >
            Kuyruk Yöneticileri
          </button>
          {memberView === "agents" && agentLimit !== null && (
            <div
              className={`ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
                totalUniqueAgentKeys.size >= agentLimit
                  ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60"
                  : `${lightBg} ${lightText} ${borderLight}`
              }`}
              title="En az bir kuyruğa ekli benzersiz insan kullanıcı sayısı. Aynı kullanıcı birden fazla kuyrukta yalnızca 1 lisans hakkı kullanır; AI temsilcileri sayılmaz."
            >
              <Users size={13} />
              <span>Agent Lisansı: <span className="font-mono font-extrabold">{totalUniqueAgentKeys.size} / {agentLimit}</span></span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
          {/* Sol: Tüm Kullanıcılar, Abone Grupları ve AI Temsilcileri / Yönetici Adayları */}
          <div className="flex flex-col h-[360px] md:h-full min-h-0 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/50 shadow-xs">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 flex flex-col gap-2 shrink-0">
              <div className="flex justify-between items-center gap-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                  {memberView === "agents" ? "Kullanıcılar, Abone Grupları & AI Temsilcileri" : "Yönetici Adayları"}
                </h4>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold">
                  {memberView === "agents" ? unassignedMembers.length : eligibleSupervisors.length} Uygun
                </span>
              </div>

              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label={memberView === "agents" ? "Atanabilecek temsilci veya abone grubu ara" : "Yönetici adayı ara"}
                  placeholder={memberView === "agents" ? "Temsilci, dahili veya abone grubu ara..." : "Yönetici adayı veya dahili ara..."}
                  value={memberView === "agents" ? memberSearchQuery : supervisorSearchQuery}
                  onChange={(e) => memberView === "agents" ? setMemberSearchQuery(e.target.value) : setSupervisorSearchQuery(e.target.value)}
                  className={`w-full pl-8 pr-7 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${ring} transition-all`}
                />
                {(memberView === "agents" ? memberSearchQuery : supervisorSearchQuery) && (
                  <button
                    type="button"
                    aria-label="Aramayı temizle"
                    onClick={() => memberView === "agents" ? setMemberSearchQuery("") : setSupervisorSearchQuery("")}
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 custom-scrollbar">
              {(memberView === "agents" ? filteredUnassigned : filteredEligibleSupervisors).map(u => (
                <div 
                  key={u.id} 
                  onClick={() => memberView === "agents" ? toggleMember(u) : toggleSupervisor(u)} 
                  className={`flex items-center gap-3 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-all border border-transparent hover:border-slate-200 dark:hover:border-slate-700 ${
                    u.is_ai
                      ? "bg-purple-50/60 dark:bg-purple-950/20 border-purple-200/50 dark:border-purple-900/40"
                      : u.is_subscriber_group
                        ? `${lightBg} border ${borderLight}`
                        : ""
                  }`}
                >
                  {u.is_ai ? (
                    <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <Bot size={18} />
                    </div>
                  ) : u.is_subscriber_group ? (
                    <div className={`w-8 h-8 rounded-lg ${lightBg} ${text} flex items-center justify-center shrink-0 border ${borderLight}`}>
                      <Users size={16} />
                    </div>
                  ) : (
                    <img src={u.avatar || `https://ui-avatars.com/api/?name=${u.full_name}&background=random`} alt="" className="w-8 h-8 rounded-lg bg-slate-200 shrink-0" />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{u.full_name}</p>
                      {u.is_ai && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                          AI Temsilci
                        </span>
                      )}
                      {u.is_subscriber_group && (
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                          Abone Grubu
                        </span>
                      )}
                      {memberView === "agents" && !u.is_ai && !u.is_subscriber_group && otherQueuesAgentKeys.has(toHumanCanonKey(u.id, u.extension)) && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
                          title="Bu kullanıcı başka bir kuyrukta zaten kayıtlı; eklemek yeni agent lisans hakkı tüketmez."
                        >
                          Başka kuyrukta
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 truncate">
                      {u.is_ai
                        ? "Yapay Zeka Temsilcisi"
                        : u.is_subscriber_group
                          ? `${(u.memberUserIds || []).length} Abone`
                          : `${getRoleLabel(u.role)} • Dahili: ${u.extension}`}
                    </p>
                  </div>
                  <ChevronRight size={14} className="text-slate-300 shrink-0" />
                </div>
              ))}
              {(memberView === "agents" ? filteredUnassigned : filteredEligibleSupervisors).length === 0 && (
                <div className="p-4 text-center text-xs text-slate-400">
                  {(memberView === "agents" ? memberSearchQuery : supervisorSearchQuery)
                    ? "Aramayla eşleşen kayıt bulunamadı."
                    : (memberView === "agents" ? "Atanabilecek üye bulunamadı." : "Atanabilecek yönetici adayı bulunamadı.")}
                </div>
              )}
            </div>
          </div>

          {/* Sağ: Seçili Kullanıcılar / Seçili Yöneticiler */}
          <div className="flex flex-col h-[360px] md:h-full min-h-0 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/50 shadow-xs">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 flex flex-col gap-2 shrink-0">
              <div className="flex justify-between items-center gap-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                  {memberView === "agents" ? "Kuyruk Üyeleri & Öncelikler" : "Kuyruk Yöneticileri"}
                </h4>
                <span className={`px-2 py-0.5 rounded-lg ${lightBg} ${text} text-[10px] font-bold`}>
                  {memberView === "agents" ? queueMembers.length : supervisors.length} Seçili
                </span>
              </div>

              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label={memberView === "agents" ? "Seçili kuyruk üyeleri içinde ara" : "Seçili kuyruk yöneticileri içinde ara"}
                  placeholder={memberView === "agents" ? "Seçili üyelerde veya dahilide ara..." : "Seçili yöneticilerde ara..."}
                  value={memberView === "agents" ? selectedMemberSearchQuery : selectedSupervisorSearchQuery}
                  onChange={(e) => memberView === "agents" ? setSelectedMemberSearchQuery(e.target.value) : setSelectedSupervisorSearchQuery(e.target.value)}
                  className={`w-full pl-8 pr-7 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${ring} transition-all`}
                />
                {(memberView === "agents" ? selectedMemberSearchQuery : selectedSupervisorSearchQuery) && (
                  <button
                    type="button"
                    aria-label="Seçili liste aramasını temizle"
                    onClick={() => memberView === "agents" ? setSelectedMemberSearchQuery("") : setSelectedSupervisorSearchQuery("")}
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
              {memberView === "agents" && filteredSelectedMembers.map(qm => {
                const isSubGroup = !!qm.is_subscriber_group || String(qm.user_id || "").startsWith("group_");
                const grpId = isSubGroup ? String(qm.user_id).replace("group_", "") : null;
                const grpObj = isSubGroup ? (subscriberGroupsList || []).find(g => String(g.id) === grpId) : null;
                const grpMemberIds = grpObj ? getGroupMemberUserIds(grpObj, allUsers) : [];

                const user = !isSubGroup ? allUsers.find(x => String(x.id) === String(qm.user_id)) : null;
                const ai = !isSubGroup ? aiAgentsList.find(x => String(x.id) === String(qm.user_id)) : null;
                const name = isSubGroup
                  ? (grpObj ? grpObj.name : `Abone Grubu #${grpId}`)
                  : (user ? user.full_name : (ai ? `🤖 ${ai.name}` : `Üye #${qm.user_id}`));
                const isAi = !!ai || !!qm.is_ai;

                return (
                  <div key={qm.user_id} className={`flex flex-col p-2.5 rounded-xl border shadow-sm transition-all group ${
                    isSubGroup
                      ? `${lightBg} border ${borderLight}`
                      : isAi 
                        ? "bg-purple-50/40 dark:bg-purple-950/20 border-purple-200 dark:border-purple-800/40" 
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isSubGroup ? (
                          <div className={`w-7 h-7 rounded-lg ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
                            <Users size={15} />
                          </div>
                        ) : isAi ? (
                          <div className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                            <Bot size={16} />
                          </div>
                        ) : (
                          <img src={user?.avatar || `https://ui-avatars.com/api/?name=${name}&background=random`} alt="" className="w-7 h-7 rounded-lg bg-slate-200 shrink-0" />
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{name}</p>
                            {isSubGroup && (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                                Abone Grubu
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {isSubGroup
                              ? `${grpMemberIds.length} Abone (Grup çıkarıldığında üyeleri de çıkarılır)`
                              : isAi
                                ? `Yapay Zeka Havuzu • Maks. ${qm.max_concurrent_calls || 5} Eşzamanlı Çağrı`
                                : `Dahili: ${user?.extension || '-'}`}
                          </span>
                        </div>
                      </div>

                      <button onClick={() => toggleMember({ id: qm.user_id, ai_id: qm.user_id, is_ai: isAi, is_subscriber_group: isSubGroup, memberUserIds: grpMemberIds })} className="w-6 h-6 rounded-md hover:bg-rose-50 hover:text-rose-500 text-slate-300 flex items-center justify-center transition-all shrink-0" title={isSubGroup ? "Abone Grubunu ve Üyelerini Çıkar" : "Çıkar"}>
                        <X size={13} />
                      </button>
                    </div>

                    {/* Type / AI Concurrency & Priority Controls */}
                    <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                      {isAi ? (
                        <div>
                          <label
                            className="block text-[9px] font-bold text-purple-600 dark:text-purple-400 mb-0.5"
                            title="Bu AI temsilcisinin aynı anda yanıtlayabileceği maksimum çağrı (slot) sayısı. Limit dolduğunda yeni arayanlar kuyrukta bekletilir ve boşalan ilk kanala otomatik bağlanır."
                          >
                            Eşzamanlı Yanıtlama
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={qm.max_concurrent_calls ?? 5}
                              onChange={(e) => updateMemberConcurrency(qm.user_id, e.target.value)}
                              className="w-full text-[11px] font-bold px-2 py-1 rounded-md border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-slate-950 text-purple-700 dark:text-purple-300 focus:outline-none focus:ring-1 focus:ring-purple-500"
                              title="1 – 100 arası eşzamanlı AI kanalı (Google Tier 1 için önerilen: 25–40)"
                            />
                            <span className="text-[10px] font-semibold text-slate-400 shrink-0">Kanal</span>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[9px] font-bold text-slate-400 mb-0.5">Üye Tipi</label>
                          <select 
                            value={qm.type || 'dynamic'} 
                            onChange={(e) => updateMemberType(qm.user_id, e.target.value)}
                            className="w-full text-[10px] px-1.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 focus:outline-none"
                          >
                            <option value="dynamic">Dinamik</option>
                            <option value="static">Statik</option>
                          </select>
                        </div>
                      )}

                      <div>
                        <label
                          className="block text-[9px] font-bold text-slate-400 mb-0.5"
                          title="Seviye 1 en yüksek önceliktir (Asterisk Penalty 0). Alt seviyedeki üyeler yalnızca üst seviyeler meşgul veya çevrimdışı olduğunda çağrı alır."
                        >
                          Öncelik Seviyesi
                        </label>
                        <select 
                          value={qm.priority || 1} 
                          onChange={(e) => updateMemberPriority(qm.user_id, parseInt(e.target.value, 10))}
                          className="w-full text-[10px] px-1.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/40 font-bold text-emerald-700 dark:text-emerald-400 focus:outline-none"
                        >
                          <option value={1}>⭐ Seviye 1 (En Yüksek)</option>
                          <option value={2}>🔹 Seviye 2</option>
                          <option value={3}>🔹 Seviye 3</option>
                          <option value={4}>🔹 Seviye 4</option>
                          <option value={5}>🔸 Seviye 5 (Orta)</option>
                          <option value={6}>🔸 Seviye 6</option>
                          <option value={7}>🔸 Seviye 7</option>
                          <option value={8}>⚪ Seviye 8</option>
                          <option value={9}>⚪ Seviye 9</option>
                          <option value={10}>⚪ Seviye 10 (En Düşük)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}

              {memberView === "supervisors" && filteredSelectedSupervisors.map(u => (
                <div key={u.id} className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm transition-all group">
                  <img src={u.avatar || `https://ui-avatars.com/api/?name=${u.full_name}&background=random`} alt="" className="w-8 h-8 rounded-lg bg-slate-200 shrink-0 cursor-pointer" onClick={() => toggleSupervisor(u)} title="Çıkar" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{u.full_name}</p>
                    <p className="text-[10px] text-slate-400 truncate">{getRoleLabel(u.role)} • Dahili: {u.extension}</p>
                  </div>
                  <button type="button" aria-label={`${u.full_name} yöneticisini çıkar`} onClick={() => toggleSupervisor(u)} className="w-6 h-6 rounded-md hover:bg-rose-50 hover:text-rose-500 text-slate-300 flex items-center justify-center transition-all shrink-0">
                    <X size={12} />
                  </button>
                </div>
              ))}

              {(memberView === "agents" && queueMembers.length === 0) && (
                <div className="p-4 text-center text-xs text-slate-400">Kuyruğa henüz üye eklenmedi.</div>
              )}
              {(memberView === "agents" && queueMembers.length > 0 && filteredSelectedMembers.length === 0) && (
                <div className="p-4 text-center text-xs text-slate-400">Aramayla eşleşen seçili üye bulunamadı.</div>
              )}
              {(memberView === "supervisors" && supervisors.length === 0) && (
                <div className="p-4 text-center text-xs text-slate-400">Kuyruğa henüz yönetici atanmadı.</div>
              )}
              {(memberView === "supervisors" && supervisors.length > 0 && filteredSelectedSupervisors.length === 0) && (
                <div className="p-4 text-center text-xs text-slate-400">Aramayla eşleşen seçili yönetici bulunamadı.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const toggleMissedNotifyChannel = (channelKey) => {
    setFormData((prev) => {
      const current = Array.isArray(prev.notify_missed_channels) ? prev.notify_missed_channels : [];
      const exists = current.includes(channelKey);
      const next = exists ? current.filter((c) => c !== channelKey) : [...current, channelKey];
      return { ...prev, notify_missed_channels: next };
    });
  };

  const renderMissedNotifyTab = () => {
    const selectedChannels = Array.isArray(formData.notify_missed_channels) ? formData.notify_missed_channels : [];
    const channelOptions = [
      {
        key: "notification",
        label: "Bildirim",
        desc: "Panel içi bildirim merkezi ve masaüstü uyarısı",
        Icon: Bell,
      },
      {
        key: "email",
        label: "E-Posta",
        desc: "Yöneticilerin kayıtlı e-posta adresine detaylı rapor",
        Icon: Mail,
      },
      {
        key: "whatsapp",
        label: "WhatsApp",
        desc: "Yöneticilerin profil GSM numarasına anlık mesaj",
        Icon: MessageSquare,
      },
    ];

    return (
      <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
        <div className={`p-5 rounded-2xl border transition-all space-y-4 ${formData.notify_missed_calls ? `${borderLight} ${lightBg}` : "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"}`}>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${formData.notify_missed_calls ? `${lightBg} ${text} ${borderLight}` : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-700"}`}>
                <AlertCircle size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">
                    Cevapsız Çağrıları Yöneticiye Bildir
                  </h4>
                  {formData.notify_missed_calls && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bg} text-white`}>
                      Aktif
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Kuyrukta kapanan, terk edilen veya cevaplanamayan çağrılar atanmış kuyruk yöneticilerine otomatik olarak bildirilir.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                name="notify_missed_calls"
                checked={Boolean(formData.notify_missed_calls)}
                onChange={handleChange}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
            </label>
          </div>

          {formData.notify_missed_calls && (
            <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Bildirim Gönderim Kanalları
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {selectedChannels.length} / 3 kanal seçili
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {channelOptions.map(({ key, label, desc, Icon }) => {
                    const active = selectedChannels.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleMissedNotifyChannel(key)}
                        className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2 ${
                          active
                            ? `bg-white dark:bg-slate-900 ${border} ring-2 ${ring} shadow-sm`
                            : "bg-white/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className={`p-2 rounded-xl border ${active ? `${lightBg} ${text} ${borderLight}` : "bg-slate-50 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"}`}>
                            <Icon size={16} />
                          </div>
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${active ? `${bg} border-transparent text-white` : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"}`}>
                            {active && <Check size={12} />}
                          </span>
                        </div>
                        <div>
                          <p className={`text-xs font-extrabold ${active ? "text-slate-900 dark:text-white" : "text-slate-700 dark:text-slate-300"}`}>
                            {label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedChannels.length === 0 && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>En az bir bildirim kanalı seçmelisiniz (Bildirim, E-Posta veya WhatsApp).</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <Users size={15} className={text} />
                  <span>
                    Alıcılar: <strong className="text-slate-800 dark:text-white">{supervisors.length} kuyruk yöneticisi</strong>
                    {supervisors.length === 0 && " (Henüz yönetici atanmamış)"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("members");
                    setMemberView("supervisors");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border ${borderLight} ${lightBg} ${text} hover:opacity-85 transition cursor-pointer`}
                >
                  Yöneticileri Düzenle
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderShortAbandonTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className={`p-5 rounded-2xl border transition-all space-y-4 ${formData.short_abandon_enabled ? `${borderLight} ${lightBg}` : "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"}`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${formData.short_abandon_enabled ? `${lightBg} ${text} ${borderLight}` : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-700"}`}>
              <Clock size={18} />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
                <span>Kısa Terk Eşiği</span>
                {formData.short_abandon_enabled && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${bg} text-white`}>
                    &lt; {formData.short_abandon_threshold_sec || 10} sn
                  </span>
                )}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Belirlenen sürenin altında kuyruktan kapatılan çağrılar kayıp ve SLA hesabına dahil edilmez; CDR&apos;da &ldquo;Kısa Terk&rdquo; olarak izlenir.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              name="short_abandon_enabled"
              checked={Boolean(formData.short_abandon_enabled)}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
          </label>
        </div>

        {formData.short_abandon_enabled && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Kısa Terk Eşiği (saniye):
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  name="short_abandon_threshold_sec"
                  value={formData.short_abandon_threshold_sec}
                  onChange={handleChange}
                  className={`w-24 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-center text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-xs text-slate-500">sn altı</span>
              </div>
              <div className="flex items-center gap-1.5">
                {[5, 10, 15, 20].map((presetSec) => (
                  <button
                    key={presetSec}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, short_abandon_threshold_sec: presetSec }))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      Number(formData.short_abandon_threshold_sec) === presetSec
                        ? `${bg} text-white ${border}`
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {presetSec} sn
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <input
                type="checkbox"
                name="short_abandon_exclude_callback"
                checked={formData.short_abandon_exclude_callback !== false}
                onChange={handleChange}
                className="rounded border-slate-300 text-primary focus:ring-primary h-4 w-4 cursor-pointer"
              />
              <span>Kısa terkleri geri arama ve cevapsız çağrı bildirimlerinden de hariç tut</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );

  const renderCallScriptTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className={`p-5 rounded-2xl border transition-all space-y-4 ${formData.call_script_enabled ? `${borderLight} ${lightBg}` : "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"}`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${formData.call_script_enabled ? `${lightBg} ${text} ${borderLight}` : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-700"}`}>
              <FileText size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">
                  Temsilci Konuşma Metni
                </h4>
                {formData.call_script_enabled && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bg} text-white`}>
                    Aktif
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Açıkken bu kuyruktan çağrı geldiğinde aşağıdaki karşılama ve konuşma metni temsilcinin Web Telefon ekranında otomatik açılır.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              name="call_script_enabled"
              checked={Boolean(formData.call_script_enabled)}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
          </label>
        </div>

        {formData.call_script_enabled && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">Değişken Ekle:</span>
              {[
                { tag: "{musteri_adi}", label: "Müşteri Adı" },
                { tag: "{telefon}", label: "Telefon" },
                { tag: "{kuyruk}", label: "Kuyruk" },
                { tag: "{temsilci}", label: "Temsilci" },
                { tag: "{tarih}", label: "Tarih" },
                { tag: "{saat}", label: "Saat" }
              ].map((v) => (
                <button
                  key={v.tag}
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      call_script_text: `${prev.call_script_text || ""}${prev.call_script_text ? " " : ""}${v.tag}`
                    }))
                  }
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border bg-white dark:bg-slate-900 ${borderLight} ${text} hover:opacity-80 transition cursor-pointer`}
                >
                  + {v.label}
                </button>
              ))}
            </div>
            <textarea
              name="call_script_text"
              value={formData.call_script_text || ""}
              onChange={handleChange}
              rows={7}
              placeholder="Örn: Merhaba {musteri_adi}, {kuyruk} hattımıza hoş geldiniz. Ben {temsilci}, size nasıl yardımcı olabilirim?"
              className={`w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} leading-relaxed`}
            />
          </div>
        )}
      </div>
    </div>
  );

  const renderWallboardAlertsTab = () => (
    <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className={`p-5 rounded-2xl border transition-all space-y-4 ${formData.wallboard_alert_enabled ? `${borderLight} ${lightBg}` : "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"}`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${formData.wallboard_alert_enabled ? `${lightBg} ${text} ${borderLight}` : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-700"}`}>
              <BellRing size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">
                  Wallboard Proaktif Eşik Alarmları
                </h4>
                {formData.wallboard_alert_enabled && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bg} text-white`}>
                    Aktif
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                SLA düştüğünde veya kuyrukta bekleme eşiği aşıldığında bu kuyruğun yöneticilerine (profil GSM &amp; e-posta adreslerine) otomatik bildirim gönderir.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              name="wallboard_alert_enabled"
              checked={Boolean(formData.wallboard_alert_enabled)}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
          </label>
        </div>

        {formData.wallboard_alert_enabled && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                  Min. SLA Eşiği (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  name="wallboard_alert_min_sla_pct"
                  value={formData.wallboard_alert_min_sla_pct ?? 80}
                  onChange={handleChange}
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-[10px] text-slate-400">0 = kapalı</span>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                  Maks. Bekleyen Çağrı
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  name="wallboard_alert_max_waiting"
                  value={formData.wallboard_alert_max_waiting ?? 5}
                  onChange={handleChange}
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-[10px] text-slate-400">0 = kapalı</span>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                  Maks. Bekleme (sn)
                </label>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  name="wallboard_alert_max_wait_sec"
                  value={formData.wallboard_alert_max_wait_sec ?? 60}
                  onChange={handleChange}
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-[10px] text-slate-400">0 = kapalı</span>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                  Tekrar Aralığı (dk)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  name="wallboard_alert_cooldown_min"
                  value={formData.wallboard_alert_cooldown_min ?? 15}
                  onChange={handleChange}
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-[10px] text-slate-400">Spam koruma</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Bildirim Kanalı:</span>
                <select
                  name="wallboard_alert_channels"
                  value={formData.wallboard_alert_channels || "both"}
                  onChange={handleChange}
                  className={`px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                >
                  <option value="both">WhatsApp + E-Posta</option>
                  <option value="whatsapp">Sadece WhatsApp</option>
                  <option value="email">Sadece E-Posta</option>
                </select>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Alıcılar: <strong className="text-slate-700 dark:text-slate-200">{supervisors.length} yönetici</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("members");
                    setMemberView("supervisors");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border ${borderLight} ${lightBg} ${text} hover:opacity-85 transition cursor-pointer`}
                >
                  Yöneticileri Düzenle
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const renderBusyRoutingTab = () => {
    const type = formData.all_busy_destination_type;
    const targets = getTargetsForActionType(type);

    const filteredTargets = targets.filter(t => 
      !searchTargetQuery || t.label.toLowerCase().includes(searchTargetQuery.toLowerCase()) || t.id.toLowerCase().includes(searchTargetQuery.toLowerCase())
    );

    const postAction = formData.all_busy_post_announcement_action || "hangup";
    const postTargets = getTargetsForActionType(postAction);
    const filteredPostTargets = postTargets.filter(t =>
      !searchPostAnnTargetQuery ||
      t.label.toLowerCase().includes(searchPostAnnTargetQuery.toLowerCase()) ||
      t.id.toLowerCase().includes(searchPostAnnTargetQuery.toLowerCase())
    );

    return (
      <div className="p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[60vh]">
        {/* Switch Header */}
        <div className="p-4 bg-slate-50/50 dark:bg-slate-800/20 rounded-2xl border border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-4">
          <div>
            <label htmlFor="queue-all-busy-toggle" className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2 cursor-pointer">
              <Bot size={16} className={text} />
              Tüm Temsilciler Meşgul İse Yönlendirme
            </label>
            <p id="queue-all-busy-desc" className="text-[10px] text-slate-500 mt-0.5">
              Kuyruktaki tüm temsilciler meşgule düştüğünde çağrıyı otomatik olarak seçilen hedefe aktarın.
            </p>
          </div>
          <label htmlFor="queue-all-busy-toggle" className="relative inline-flex items-center cursor-pointer shrink-0">
            <input 
              id="queue-all-busy-toggle"
              type="checkbox" 
              role="switch"
              name="all_busy_routing_enabled" 
              aria-describedby="queue-all-busy-desc"
              checked={formData.all_busy_routing_enabled || false} 
              onChange={handleChange} 
              className="sr-only peer" 
            />
            <div className={`w-9 h-5 bg-slate-200 dark:bg-slate-700 peer-focus-visible:ring-2 ${ring} rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
          </label>
        </div>

        {formData.all_busy_routing_enabled && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            {/* 1. Açılır Liste: Hedef Türü */}
            <div>
              <label htmlFor="all-busy-dest-type" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                1. Hedef Tipi Seçin
              </label>
              <select
                id="all-busy-dest-type"
                name="all_busy_destination_type"
                value={formData.all_busy_destination_type || ""}
                onChange={(e) => {
                  handleChange(e);
                  setSearchTargetQuery("");
                  setFormData(prev => ({ ...prev, all_busy_destination_target: "" }));
                }}
                className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
              >
                <option value="">Hedef Tipi Seçiniz...</option>
                <option value="user">👤 Kullanıcı / Dahili</option>
                <option value="ring_group">📞 Çalma Grubuna Aktar</option>
                <option value="queue">👥 Başka Bir Kuyruk</option>
                <option value="call_flow">🔀 Arama Akışı (Call Flow)</option>
                <option value="ai_agent">🤖 Yapay Zeka (AI) Temsilcisi</option>
                <option value="mobile_transfer">📱 Mobil Numaraya Transfer (GSM)</option>
                <option value="announcement">🔊 Anons Çal</option>
                <option value="voicemail">📩 Sesli Mesaj</option>
                <option value="hangup">📴 Çağrıyı Kapat</option>
              </select>
            </div>

            {/* 2. Açılır Liste (Arama Kutusuna Sahip Spesifik Hedef Seçici) */}
            <div>
              <label htmlFor="all-busy-dest-target" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {type === "announcement" ? "2. Çalınacak Anonsu Seçin (Aramalı)" : "2. Spesifik Hedef Seçin (Aramalı)"}
              </label>
              
              {!type ? (
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 text-xs rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                  Önce sol taraftan bir yönlendirme hedef tipi seçiniz.
                </div>
              ) : type === "hangup" ? (
                <div className="p-2.5 bg-slate-100 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                  Tüm temsilciler meşgul olduğunda çağrı otomatik olarak kapatılacaktır.
                </div>
              ) : type === "voicemail" ? (
                <div className="p-2.5 bg-slate-100 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                  Tüm temsilciler meşgul olduğunda çağrı otomatik olarak sesli mesaj karşılama kutusuna yönlendirilecektir.
                </div>
              ) : type === "mobile_transfer" ? (
                <input
                  id="all-busy-dest-target"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  name="all_busy_destination_target"
                  placeholder="GSM Cep Telefonu Numarası Girin (Örn: 05321234567)"
                  value={formData.all_busy_destination_target || ""}
                  onChange={handleChange}
                  className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                />
              ) : (
                <div className="space-y-2">
                  {/* Search Bar inside target selector */}
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      aria-label={type === "announcement" ? "Anons listesinde ara" : "Hedef listesinde ara"}
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      placeholder={type === "announcement" ? "Anons adıyla hızlı ara..." : "Listede hızlı ara..."}
                      value={searchTargetQuery}
                      onChange={(e) => setSearchTargetQuery(e.target.value)}
                      className={`w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${ring}`}
                    />
                    {searchTargetQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchTargetQuery("")}
                        aria-label="Hedef aramasını temizle"
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <select
                    id="all-busy-dest-target"
                    name="all_busy_destination_target"
                    value={type === "announcement" ? resolveAnnouncementVal(formData.all_busy_destination_target) : (formData.all_busy_destination_target || "")}
                    onChange={handleChange}
                    size={Math.min(6, Math.max(3, filteredTargets.length + 1))}
                    className={`w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all custom-scrollbar`}
                  >
                    <option value="">{type === "announcement" ? "-- Çalınacak Anonsu Seçiniz --" : "-- Hedef Seçiniz --"}</option>
                    {filteredTargets.map(t => (
                      <option key={t.id} value={t.id} className="py-1 px-2">
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 3 & 4. Anons Sonrası Çağrı Yönlendirmesi (Sadece "Anons Çal" seçildiğinde görünür) */}
            {type === "announcement" && (
              <div className="md:col-span-2 pt-5 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                <div className={`p-3.5 rounded-xl ${lightBg} border ${borderLight} flex items-start gap-3`}>
                  <PhoneForwarded size={16} className={`${text} mt-0.5 shrink-0`} />
                  <div>
                    <h5 className="text-xs font-bold text-slate-800 dark:text-white">
                      Anons Sonrası Çağrı Yönlendirmesi
                    </h5>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      Yukarıda seçtiğiniz anons müşteriye dinletildikten hemen sonra çağrının nasıl yönetileceğini belirleyin (kapatma, mevcut kuyrukta beklemeye devam etme veya başka bir hedefe aktarma).
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* 3. Anons Bittikten Sonra İşlem */}
                  <div>
                    <label htmlFor="all-busy-post-ann-action" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      3. Anons Bittikten Sonra Çağrıya Ne Yapılsın?
                    </label>
                    <select
                      id="all-busy-post-ann-action"
                      name="all_busy_post_announcement_action"
                      value={postAction}
                      onChange={(e) => {
                        handleChange(e);
                        setSearchPostAnnTargetQuery("");
                        setFormData(prev => ({ ...prev, all_busy_post_announcement_target: "" }));
                      }}
                      className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all font-medium`}
                    >
                      <option value="hangup">📴 Çağrıyı Kapat (Sonlandır)</option>
                      <option value="continue_queue">⏳ Mevcut Kuyrukta Beklemeye Devam Et</option>
                      <option value="queue">👥 Başka Bir Kuyruğa Aktar</option>
                      <option value="user">👤 Kullanıcı / Dahiliye Aktar</option>
                      <option value="call_flow">🔀 Arama Akışına (Call Flow) Aktar</option>
                      <option value="ai_agent">🤖 Yapay Zeka (AI) Temsilcisine Aktar</option>
                      <option value="mobile_transfer">📱 Mobil Numaraya Transfer (GSM)</option>
                      <option value="voicemail">📩 Sesli Mesaja Aktar</option>
                    </select>
                  </div>

                  {/* 4. Anons Sonrası Spesifik Hedef */}
                  <div>
                    <label htmlFor="all-busy-post-ann-target" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      4. Anons Sonrası Hedef Seçin
                    </label>
                    {postAction === "hangup" ? (
                      <div className="p-2.5 bg-slate-100 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                        Seçilen anons dinletildikten hemen sonra çağrı otomatik olarak kapatılacaktır.
                      </div>
                    ) : postAction === "continue_queue" ? (
                      <div className="p-2.5 bg-slate-100 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                        Bilgilendirme anonsu tamamlandığında müşteri mevcut kuyrukta sıraya alınarak boşalan ilk temsilciyi beklemeye devam edecektir.
                      </div>
                    ) : postAction === "voicemail" ? (
                      <div className="p-2.5 bg-slate-100 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 text-xs rounded-xl border border-slate-200 dark:border-slate-700">
                        Seçilen anons tamamlandığında çağrı otomatik olarak sesli mesaj kutusuna aktarılacaktır.
                      </div>
                    ) : postAction === "mobile_transfer" ? (
                      <input
                        id="all-busy-post-ann-target"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        name="all_busy_post_announcement_target"
                        placeholder="GSM Cep Telefonu Numarası Girin (Örn: 05321234567)"
                        value={formData.all_busy_post_announcement_target || ""}
                        onChange={handleChange}
                        className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                      />
                    ) : (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                          <input
                            type="text"
                            aria-label="Anons sonrası hedef listesinde ara"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            placeholder="Anons sonrası hedefte ara..."
                            value={searchPostAnnTargetQuery}
                            onChange={(e) => setSearchPostAnnTargetQuery(e.target.value)}
                            className={`w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${ring}`}
                          />
                          {searchPostAnnTargetQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchPostAnnTargetQuery("")}
                              aria-label="Anons sonrası hedef aramasını temizle"
                              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        <select
                          id="all-busy-post-ann-target"
                          name="all_busy_post_announcement_target"
                          value={formData.all_busy_post_announcement_target || ""}
                          onChange={handleChange}
                          size={Math.min(6, Math.max(3, filteredPostTargets.length + 1))}
                          className={`w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all custom-scrollbar`}
                        >
                          <option value="">-- Anons Sonrası Hedef Seçiniz --</option>
                          {filteredPostTargets.map(t => (
                            <option key={t.id} value={t.id} className="py-1 px-2">
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderSmartCallbackTab = () => {
    const isEnabled = !!formData.smart_callback_enabled;
    return (
      <div className="p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[60vh]">
        {/* Ana Aç/Kapat Başlığı */}
        <div className="p-4 bg-slate-50/50 dark:bg-slate-800/20 rounded-2xl border border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Shuffle size={16} className={text} />
              Kuyruk Bazlı Otomatik Geri Arama (Smart Callback)
            </h4>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Bu kuyruğa ait kayıp çağrıları ve bekleyen müşterileri, kuyruk temsilcileri müsait olduğunda otomatik olarak geri arayın.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              name="smart_callback_enabled"
              checked={isEnabled}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={`w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
          </label>
        </div>

        {/* Geri Arama Kuralları ve Kayıp Çağrı Yönetimi */}
        <div className={`space-y-5 transition-all duration-200 ${!isEnabled ? "opacity-50 pointer-events-none" : ""}`}>
          {/* Kayıp Çağrı Otomatik Geri Arama Anahtarı */}
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex items-center justify-between">
            <div>
              <h5 className="text-xs font-bold text-slate-800 dark:text-white">
                Kuyruktaki Kayıp / Cevapsız Çağrıları Otomatik Geri Ara
              </h5>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Müşteri bu kuyrukta beklerken telefonu kapattığında (kayıp çağrı) veya maksimum bekleme süresini aştığında otomatik geri arama listesine alınır.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                name="smart_callback_missed_call_auto"
                checked={formData.smart_callback_missed_call_auto !== false}
                onChange={handleChange}
                disabled={!isEnabled}
                className="sr-only peer"
              />
              <div className={`w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:${bg}`}></div>
            </label>
          </div>

          {/* Parametreler Grid */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex flex-col">
                <label className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 whitespace-nowrap">
                  <Clock size={12} className={`${text} shrink-0`} />
                  <span>Eşik Bekleme Süresi (Sn)</span>
                </label>
                <input
                  type="number"
                  name="smart_callback_max_wait_seconds"
                  value={formData.smart_callback_max_wait_seconds ?? 60}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  min="5"
                  className={`w-full h-[42px] px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} font-mono mt-auto`}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Bu kuyrukta bekleme süresi belirtilen saniyeyi aşarsa geri arama devreye girer.
                </p>
              </div>

              <div className="flex flex-col">
                <label className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 whitespace-nowrap">
                  <BarChart2 size={12} className={`${text} shrink-0`} />
                  <span>Eşik Kuyruk Boyutu (Kişi)</span>
                </label>
                <input
                  type="number"
                  name="smart_callback_queue_threshold"
                  value={formData.smart_callback_queue_threshold ?? 3}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  min="1"
                  className={`w-full h-[42px] px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} font-mono mt-auto`}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Kuyrukta bekleyen aktif kişi sayısı bu sınıra ulaştığında geri arama teklif edilir.
                </p>
              </div>

              <div className="flex flex-col">
                <label className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 whitespace-nowrap">
                  <Repeat size={12} className={`${text} shrink-0`} />
                  <span>Maksimum Deneme Sayısı</span>
                </label>
                <input
                  type="number"
                  name="smart_callback_max_retries"
                  value={formData.smart_callback_max_retries ?? 3}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  min="1"
                  max="10"
                  className={`w-full h-[42px] px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} font-mono mt-auto`}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Geri aramada müşteri yanıt vermezse sistemin en fazla kaç kez tekrar arayacağını belirler.
                </p>
              </div>

              <div className="flex flex-col">
                <label className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 whitespace-nowrap">
                  <Clock size={12} className={`${text} shrink-0`} />
                  <span>Tekrar Arama Aralığı (Sn)</span>
                </label>
                <input
                  type="number"
                  name="smart_callback_retry_interval"
                  value={formData.smart_callback_retry_interval ?? 60}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  min="15"
                  className={`w-full h-[42px] px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} font-mono mt-auto`}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Başarısız geri arama denemeleri arasında beklenecek süre (sn).
                </p>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  Kuyruk Öncelik Derecesi
                </label>
                <select
                  name="smart_callback_priority_level"
                  value={formData.smart_callback_priority_level || "high"}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  className={`w-full px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                >
                  <option value="high">Yüksek (Temsilciye ilk sırada iletilir)</option>
                  <option value="medium">Orta</option>
                  <option value="low">Düşük</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Bu kuyruğun kayıp çağrılarının temsilcilere hangi öncelikle dağıtılacağını belirler.
                </p>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  Geri Arama İçin Kullanılacak Dış Hat
                </label>
                <select
                  name="smart_callback_outbound_trunk_id"
                  value={formData.smart_callback_outbound_trunk_id || 1}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  className={`w-full px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                >
                  {trunksList.length === 0 ? (
                    <option value={1}>Varsayılan Dış Hat (Operator Trunk)</option>
                  ) : (
                    trunksList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.trunk_name || t.name || `Trunk #${t.id}`} {t.did_number ? `(${t.did_number})` : ""}
                      </option>
                    ))
                  )}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Bu kuyruğa ait geri aramaların başlatılacağı operatör dış hattı (Trunk).
                </p>
              </div>
            </div>
          </div>

          {/* Bilgi Kutusu */}
          <div className="p-4 bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 rounded-2xl space-y-2.5">
            <h5 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
              <HelpCircle size={14} className={text} />
              Bu Kuyruk İçin Otomatik Geri Arama Nasıl Çalışır?
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <div className="flex gap-2">
                <span className={`font-extrabold ${text}`}>1.</span>
                <p>Müşteri bu kuyruğu aradığında kayıp çağrı oluşursa veya bekleme eşiği aşılırsa çağrı bu kuyruğun geri arama listesine kaydedilir.</p>
              </div>
              <div className="flex gap-2">
                <span className={`font-extrabold ${text}`}>2.</span>
                <p>Yalnızca bu kuyruğa atanmış olan temsilcilerden biri <strong>Müsait (Available)</strong> durumuna geçtiğinde sistem önce temsilciyi arar ve yanıtladığında müşteriyi dış hattan arayarak köprüler.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const handleAddSurveyQuestion = () => {
    setFormData(prev => {
      const current = Array.isArray(prev.survey_questions) && prev.survey_questions.length > 0
        ? prev.survey_questions
        : [{ ...DEFAULT_SURVEY_QUESTION }];
      const nextNum = current.length + 1;
      return {
        ...prev,
        survey_questions: [
          ...current,
          {
            id: `q_${Date.now()}_${nextNum}`,
            title: `${nextNum}. Soru`,
            question_text: `${nextNum}. sorumuz için lütfen 1 ile 5 arasında bir puan tuşlayınız.`,
            announcement_id: "",
            voice: "tr-TR-EmelNeural",
            mode: "tts"
          }
        ]
      };
    });
  };

  const handleUpdateSurveyQuestion = (idx, field, value) => {
    setFormData(prev => {
      const current = Array.isArray(prev.survey_questions) && prev.survey_questions.length > 0
        ? [...prev.survey_questions]
        : [{ ...DEFAULT_SURVEY_QUESTION }];
      if (!current[idx]) return prev;
      current[idx] = { ...current[idx], [field]: value };
      const updated = { ...prev, survey_questions: current };
      if (idx === 0 && field === "announcement_id") {
        updated.survey_question_announcement = value;
      }
      return updated;
    });
  };

  const handleConfirmDeleteSurveyQuestion = () => {
    if (deleteQuestionIdx === null) return;
    setFormData(prev => {
      const current = Array.isArray(prev.survey_questions) ? [...prev.survey_questions] : [];
      if (current.length <= 1) return prev;
      const filtered = current.filter((_, i) => i !== deleteQuestionIdx);
      return {
        ...prev,
        survey_questions: filtered,
        survey_question_announcement: filtered[0]?.announcement_id || ""
      };
    });
    setDeleteQuestionIdx(null);
  };

  const handlePlaySurveyAnnouncement = (annIdOrVal, playKey) => {
    if (playingAudioKey === playKey) {
      if (surveyAudioRef.current) {
        surveyAudioRef.current.pause();
        surveyAudioRef.current = null;
      }
      setPlayingAudioKey(null);
      return;
    }

    if (surveyAudioRef.current) {
      surveyAudioRef.current.pause();
      surveyAudioRef.current = null;
    }

    const resolvedId = resolveAnnouncementVal(annIdOrVal);
    const annObj = (announcementsList || []).find(
      a => String(a.id) === String(resolvedId) || String(a.filename) === String(annIdOrVal)
    );
    if (!annObj || !annObj.filename) {
      setError("Dinlenecek ses dosyası bulunamadı. Lütfen önce 'TTS ile Anonsu Güncelle' butonuna basınız.");
      return;
    }

    const audioUrl = `${API_BASE}/api/uploads/announcements/${annObj.filename}?t=${annObj.updated_at || Date.now()}`;
    const audio = new Audio(audioUrl);
    audio.onended = () => setPlayingAudioKey(null);
    audio.onerror = () => setPlayingAudioKey(null);
    audio.play().catch(() => setPlayingAudioKey(null));
    surveyAudioRef.current = audio;
    setPlayingAudioKey(playKey);
  };

  const handleGenerateSurveyTts = async ({ targetType, questionIndex = 0 }) => {
    setError(null);
    const queueLabel = (formData.name || formData.extension || "Kuyruk").trim();

    if (targetType === "question") {
      const questions = Array.isArray(formData.survey_questions) && formData.survey_questions.length > 0
        ? formData.survey_questions
        : [{ ...DEFAULT_SURVEY_QUESTION }];
      const q = questions[questionIndex];
      if (!q || !String(q.question_text || "").trim()) {
        setError("Lütfen seslendirilecek soru metnini giriniz.");
        return;
      }

      const key = `q_${questionIndex}`;
      setGeneratingTtsKey(key);
      try {
        const res = await tenantFetch(`${API_BASE}/api/settings/announcements/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: q.announcement_id || undefined,
            name: `Anket_${queueLabel}_Soru_${questionIndex + 1}`,
            type: "announcement",
            text: String(q.question_text).trim(),
            voice: q.voice || "tr-TR-EmelNeural"
          })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || "TTS ses dosyası oluşturulamadı.");
        }
        const data = await res.json();
        const createdAnn = data.announcement;
        if (createdAnn && createdAnn.id) {
          setAnnouncementsList(prev => {
            const exists = prev.some(a => String(a.id) === String(createdAnn.id));
            return exists
              ? prev.map(a => (String(a.id) === String(createdAnn.id) ? createdAnn : a))
              : [...prev, createdAnn];
          });
          handleUpdateSurveyQuestion(questionIndex, "announcement_id", createdAnn.id);
          setTtsSuccessKey(key);
          setTimeout(() => setTtsSuccessKey(prevKey => (prevKey === key ? null : prevKey)), 3500);
        }
      } catch (err) {
        setError(err.message || "TTS anonsu güncellenirken hata oluştu.");
      } finally {
        setGeneratingTtsKey(null);
      }
    } else if (targetType === "thankyou") {
      const tyText = String(formData.survey_thank_you_text || "").trim();
      if (!tyText) {
        setError("Lütfen seslendirilecek teşekkür anons metnini giriniz.");
        return;
      }
      const key = "thankyou";
      setGeneratingTtsKey(key);
      try {
        const res = await tenantFetch(`${API_BASE}/api/settings/announcements/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: formData.survey_thank_you_announcement || undefined,
            name: `Anket_${queueLabel}_Tesekkur`,
            type: "announcement",
            text: tyText,
            voice: formData.survey_thank_you_voice || "tr-TR-EmelNeural"
          })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || "TTS teşekkür anonsu oluşturulamadı.");
        }
        const data = await res.json();
        const createdAnn = data.announcement;
        if (createdAnn && createdAnn.id) {
          setAnnouncementsList(prev => {
            const exists = prev.some(a => String(a.id) === String(createdAnn.id));
            return exists
              ? prev.map(a => (String(a.id) === String(createdAnn.id) ? createdAnn : a))
              : [...prev, createdAnn];
          });
          setFormData(prev => ({
            ...prev,
            survey_thank_you_announcement: createdAnn.id
          }));
          setTtsSuccessKey(key);
          setTimeout(() => setTtsSuccessKey(prevKey => (prevKey === key ? null : prevKey)), 3500);
        }
      } catch (err) {
        setError(err.message || "Teşekkür TTS anonsu güncellenirken hata oluştu.");
      } finally {
        setGeneratingTtsKey(null);
      }
    } else if (targetType === "optin") {
      const optText = String(formData.survey_optin_text || "").trim();
      if (!optText) {
        setError("Lütfen seslendirilecek anket ön onay sorusu metnini giriniz.");
        return;
      }
      const key = "optin";
      setGeneratingTtsKey(key);
      try {
        const res = await tenantFetch(`${API_BASE}/api/settings/announcements/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: formData.survey_optin_announcement || undefined,
            name: `Anket_${queueLabel}_Onay`,
            type: "announcement",
            text: optText,
            voice: formData.survey_optin_voice || "tr-TR-EmelNeural"
          })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || "TTS ön onay anonsu oluşturulamadı.");
        }
        const data = await res.json();
        const createdAnn = data.announcement;
        if (createdAnn && createdAnn.id) {
          setAnnouncementsList(prev => {
            const exists = prev.some(a => String(a.id) === String(createdAnn.id));
            return exists
              ? prev.map(a => (String(a.id) === String(createdAnn.id) ? createdAnn : a))
              : [...prev, createdAnn];
          });
          setFormData(prev => ({
            ...prev,
            survey_optin_announcement: createdAnn.id
          }));
          setTtsSuccessKey(key);
          setTimeout(() => setTtsSuccessKey(prevKey => (prevKey === key ? null : prevKey)), 3500);
        }
      } catch (err) {
        setError(err.message || "Ön onay TTS anonsu güncellenirken hata oluştu.");
      } finally {
        setGeneratingTtsKey(null);
      }
    }
  };

  const renderSurveyTab = () => {
    const isEnabled = !!formData.survey_enabled;
    const questions =
      Array.isArray(formData.survey_questions) && formData.survey_questions.length > 0
        ? formData.survey_questions
        : [{ ...DEFAULT_SURVEY_QUESTION }];

    return (
      <div className="p-6 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 overflow-y-auto max-h-[65vh]">
        {/* Aktifleştirme Başlığı */}
        <div className="p-4 bg-slate-50/60 dark:bg-slate-800/30 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Star size={16} className="text-amber-500 fill-amber-500" />
              Çağrı Sonu Memnuniyet Anketi (CSAT)
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Temsilci görüşmeyi sonlandırdığında müşteri hattı kapanmaz; otomatik olarak sesli memnuniyet anketi soruları sırayla dinletilir ve tuşlanan puanlar (DTMF) kaydedilir.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              name="survey_enabled"
              checked={isEnabled}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className={"w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:" + bg}></div>
          </label>
        </div>

        <div className={"space-y-5 transition-all duration-300 " + (!isEnabled ? "opacity-45 pointer-events-none select-none" : "")}>
          {/* Anket Parametreleri */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
            {/* Anket Gönderim Kanalı (DTMF / WhatsApp / Hibrit) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-col">
                <label
                  htmlFor="queue-survey-channel"
                  className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5"
                >
                  <MessageSquare size={12} className={`${text} shrink-0`} />
                  <span>Anket Kanalı</span>
                </label>
                <select
                  id="queue-survey-channel"
                  name="survey_channel"
                  value={formData.survey_channel || "dtmf"}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  className={"w-full h-[42px] px-3.5 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                >
                  <option value="dtmf">Telefon Tuşlama (DTMF — Varsayılan)</option>
                  <option value="whatsapp">WhatsApp Mesajı (Görüşme Sonrası Otomatik)</option>
                  <option value="both">Hibrit (Telefon Tuşlama → Yanıtlamazsa WhatsApp)</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  WhatsApp seçildiğinde görüşme bittikten sonra arayanın cep numarasına etkileşimli anket mesajı gönderilir.
                </p>
              </div>

              {(formData.survey_channel === "whatsapp" || formData.survey_channel === "both") && (
                <div className="flex flex-col">
                  <label
                    htmlFor="queue-survey-wa-msg"
                    className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mb-1.5"
                  >
                    WhatsApp Anket Mesajı (Opsiyonel)
                  </label>
                  <input
                    id="queue-survey-wa-msg"
                    type="text"
                    name="survey_whatsapp_message"
                    value={formData.survey_whatsapp_message || ""}
                    onChange={handleChange}
                    disabled={!isEnabled}
                    placeholder="Boş bırakılırsa otomatik standart memnuniyet mesajı gönderilir."
                    className={"w-full h-[42px] px-3.5 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Ölçek 1-5 ise puan butonları, 0-10 (NPS) ise 0-10 yanıt istemi eklenir.
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-4 sm:gap-y-2 aida-subgrid-row3">
              <div className="flex flex-col aida-subgrid-field">
                <label
                  htmlFor="queue-survey-scale"
                  className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 sm:mb-0 whitespace-nowrap self-end"
                >
                  <Star size={12} className="text-amber-500 shrink-0" />
                  <span>Puanlama Ölçeği</span>
                </label>
                <select
                  id="queue-survey-scale"
                  name="survey_scale"
                  value={formData.survey_scale || "1-5"}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  className={"w-full h-[42px] px-3.5 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                >
                  <option value="1-5">1 - 5 Yıldız (Standart CSAT)</option>
                  <option value="0-10">0 - 10 Puan (Net Promoter Score — NPS)</option>
                  <option value="1-10">1 - 10 Puan (NPS Ölçeği)</option>
                  <option value="1-2">1 - 2 (Evet / Hayır)</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Müşterinin telefon tuşlarıyla verebileceği puan aralığı.
                </p>
              </div>

              <div className="flex flex-col aida-subgrid-field">
                <label
                  htmlFor="queue-survey-timeout"
                  className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 sm:mb-0 whitespace-nowrap self-end"
                >
                  <Clock size={12} className={`${text} shrink-0`} />
                  <span>Tuşlama Süresi (Sn)</span>
                </label>
                <input
                  id="queue-survey-timeout"
                  type="number"
                  name="survey_timeout_sec"
                  value={formData.survey_timeout_sec ?? 10}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  min="3"
                  max="30"
                  className={"w-full h-[42px] px-3.5 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring + " font-mono"}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Her soru anonsundan sonra tuşlama için beklenecek süre.
                </p>
              </div>

              <div className="flex flex-col aida-subgrid-field">
                <label
                  htmlFor="queue-survey-threshold"
                  className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 sm:mb-0 whitespace-nowrap self-end"
                >
                  <AlertCircle size={12} className="text-rose-500 shrink-0" />
                  <span>Düşük Puan Eşiği</span>
                </label>
                <input
                  id="queue-survey-threshold"
                  type="number"
                  name="survey_low_score_threshold"
                  value={formData.survey_low_score_threshold ?? 2}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  min="1"
                  max="5"
                  className={"w-full h-[42px] px-3.5 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring + " font-mono"}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Bu puan ve altındaki oylar raporlarda &quot;Düşük Memnuniyet&quot; olarak işaretlenir.
                </p>
              </div>
            </div>
          </div>

          {/* Kuyruk Öncesi Anket Onayı (Opt-In) */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h5 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Sparkles size={14} className={text} />
                  Kuyruk Öncesi Anket Onayı Sor
                </h5>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Açık olduğunda çağrı kuyruğa girmeden önce müşteriye ankete katılmak isteyip istemediği sorulur; yalnızca onay verenler görüşme bitince otomatik ankete aktarılır.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  name="survey_optin_enabled"
                  checked={!!formData.survey_optin_enabled}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  className="sr-only peer"
                />
                <div className={"w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:" + bg}></div>
              </label>
            </div>

            {formData.survey_optin_enabled && (
              <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800 animate-in fade-in duration-200">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-4">
                  <div className="flex flex-col">
                    <label
                      htmlFor="queue-survey-optin-digit"
                      className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mb-1.5"
                    >
                      Katılım Onay Tuşu
                    </label>
                    <select
                      id="queue-survey-optin-digit"
                      name="survey_optin_accept_digit"
                      value={formData.survey_optin_accept_digit || "1"}
                      onChange={handleChange}
                      disabled={!isEnabled}
                      className={"w-full h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                    >
                      <option value="1">1 Tuşu (Varsayılan)</option>
                      <option value="2">2 Tuşu</option>
                      <option value="9">9 Tuşu</option>
                      <option value="*">* (Yıldız)</option>
                      <option value="#"># (Kare)</option>
                    </select>
                  </div>

                  <div className="flex flex-col">
                    <label
                      htmlFor="queue-survey-optin-timeout"
                      className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mb-1.5"
                    >
                      Onay Bekleme Süresi (Sn)
                    </label>
                    <input
                      id="queue-survey-optin-timeout"
                      type="number"
                      name="survey_optin_timeout_sec"
                      value={formData.survey_optin_timeout_sec ?? 4}
                      onChange={handleChange}
                      disabled={!isEnabled}
                      min="2"
                      max="15"
                      className={"w-full h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring + " font-mono"}
                    />
                  </div>

                  <div className="flex flex-col">
                    <label
                      htmlFor="queue-survey-optin-default"
                      className="text-[11px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mb-1.5"
                    >
                      Tuşlama Olmazsa (Timeout)
                    </label>
                    <select
                      id="queue-survey-optin-default"
                      value={formData.survey_optin_default_join ? "yes" : "no"}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          survey_optin_default_join: e.target.value === "yes"
                        }))
                      }
                      disabled={!isEnabled}
                      className={"w-full h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                    >
                      <option value="no">Ankete Katılmasın (Önerilen)</option>
                      <option value="yes">Ankete Katılsın</option>
                    </select>
                  </div>
                </div>

                {/* Ön Onay Anonsu: TTS veya Ses Dosyası */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Ön Onay Sorusu Anonsu
                    </span>
                    <div className="inline-flex rounded-xl p-0.5 bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setOptinMode("tts")}
                        className={
                          "px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 " +
                          (optinMode === "tts"
                            ? "bg-white dark:bg-slate-900 " + text + " shadow-sm"
                            : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")
                        }
                      >
                        <Sparkles size={11} /> TTS ile Anons
                      </button>
                      <button
                        type="button"
                        onClick={() => setOptinMode("file")}
                        className={
                          "px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 " +
                          (optinMode === "file"
                            ? "bg-white dark:bg-slate-900 " + text + " shadow-sm"
                            : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")
                        }
                      >
                        <Volume2 size={11} /> Ses Dosyası Seç
                      </button>
                    </div>
                  </div>

                  {optinMode === "tts" ? (
                    <div className="space-y-2.5">
                      <textarea
                        rows={2}
                        name="survey_optin_text"
                        value={formData.survey_optin_text || ""}
                        onChange={handleChange}
                        placeholder="Örn: Görüşmeniz sonrasında hizmet kalitemizi değerlendirmek için kısa bir ankete katılmak ister misiniz? Katılmak için 1'e basınız, aksi halde lütfen bekleyiniz."
                        className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <select
                            name="survey_optin_voice"
                            value={formData.survey_optin_voice || "tr-TR-EmelNeural"}
                            onChange={handleChange}
                            className={`text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 ${ring}`}
                          >
                            <option value="tr-TR-EmelNeural">👩 Kadın Sesi (Emel Neural - Doğal)</option>
                            <option value="tr-TR-AhmetNeural">👨 Erkek Sesi (Ahmet Neural - Kurumsal)</option>
                          </select>

                          {resolveAnnouncementVal(formData.survey_optin_announcement) && (
                            <button
                              type="button"
                              onClick={() => handlePlaySurveyAnnouncement(formData.survey_optin_announcement, "optin")}
                              className={
                                "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer " +
                                (playingAudioKey === "optin"
                                  ? "bg-rose-600 text-white border-rose-600"
                                  : `bg-white dark:bg-slate-900 ${text} ${borderLight}`)
                              }
                            >
                              {playingAudioKey === "optin" ? <Square size={11} /> : <Play size={11} />}
                              {playingAudioKey === "optin" ? "Durdur" : "Anonsu Dinle"}
                            </button>
                          )}

                          {ttsSuccessKey === "optin" && (
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
                              <Check size={13} /> Ön Onay Anonsu Güncellendi!
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleGenerateSurveyTts({ targetType: "optin" })}
                          disabled={generatingTtsKey === "optin"}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer ${bg} ${hover} disabled:opacity-50`}
                        >
                          {generatingTtsKey === "optin" ? (
                            <>
                              <RefreshCw size={12} className="animate-spin" />
                              Seslendiriliyor...
                            </>
                          ) : (
                            <>
                              <Sparkles size={12} />
                              {resolveAnnouncementVal(formData.survey_optin_announcement)
                                ? "TTS ile Anonsu Güncelle"
                                : "TTS ile Anons Oluştur"}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        name="survey_optin_announcement"
                        value={resolveAnnouncementVal(formData.survey_optin_announcement)}
                        onChange={handleChange}
                        disabled={!isEnabled}
                        className={"flex-1 px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                      >
                        <option value="">Otomatik TTS Ön Onay Anonsu</option>
                        {systemAnnouncementsList.length > 0 && (
                          <optgroup label="Sistem Anonsları">
                            {systemAnnouncementsList.map(a => (
                              <option key={a.id || a.filename || a.name} value={a.id}>
                                {formatAnnouncementLabel(a)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {customAnnouncementsList.length > 0 && (
                          <optgroup label="Özel Anonslar">
                            {customAnnouncementsList.map(a => (
                              <option key={a.id || a.filename || a.name} value={a.id}>
                                {formatAnnouncementLabel(a)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      {resolveAnnouncementVal(formData.survey_optin_announcement) && (
                        <button
                          type="button"
                          onClick={() => handlePlaySurveyAnnouncement(formData.survey_optin_announcement, "optin")}
                          className={
                            "px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border shrink-0 transition-all cursor-pointer " +
                            (playingAudioKey === "optin"
                              ? "bg-rose-600 text-white border-rose-600"
                              : `bg-white dark:bg-slate-900 ${text} ${borderLight}`)
                          }
                        >
                          {playingAudioKey === "optin" ? <Square size={11} /> : <Play size={11} />}
                          {playingAudioKey === "optin" ? "Durdur" : "Dinle"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Çoklu Anket Soruları ve TTS Seslendirme Bölümü */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h5 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Volume2 size={15} className={text} />
                  Anket Soruları &amp; Doğrudan TTS Anons Güncelleme
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${text}`}>
                    {questions.length} Soru
                  </span>
                </h5>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sağdaki <strong>+</strong> butonuna basarak istediğiniz kadar anket sorusu ekleyebilir ve metni yazıp <strong>TTS ile Anonsu Güncelle</strong> diyerek anında seslendirebilirsiniz.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddSurveyQuestion}
                disabled={!isEnabled}
                title="Yeni Anket Sorusu Ekle"
                className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition-all shadow-sm cursor-pointer"
              >
                <Plus size={16} />
              </button>
            </div>

            <div className="space-y-4">
              {questions.map((q, idx) => {
                const qKey = `q_${idx}`;
                const qMode = q.mode || "tts";
                const isGeneratingThis = generatingTtsKey === qKey;
                const isSuccessThis = ttsSuccessKey === qKey;
                const isPlayingThis = playingAudioKey === qKey;
                const resolvedAnnId = resolveAnnouncementVal(q.announcement_id);

                return (
                  <div
                    key={q.id || idx}
                    className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-3 transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider text-white ${bg} shrink-0`}>
                          {idx + 1}. SORU
                        </span>
                        <input
                          type="text"
                          value={q.title || ""}
                          onChange={(e) => handleUpdateSurveyQuestion(idx, "title", e.target.value)}
                          placeholder={`${idx + 1}. Soru Başlığı (Örn: Temsilci Memnuniyeti)`}
                          className={`flex-1 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-xl p-0.5 bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => handleUpdateSurveyQuestion(idx, "mode", "tts")}
                            className={
                              "px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 " +
                              (qMode === "tts"
                                ? "bg-white dark:bg-slate-900 " + text + " shadow-sm"
                                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")
                            }
                          >
                            <Sparkles size={11} /> TTS ile Anons
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateSurveyQuestion(idx, "mode", "file")}
                            className={
                              "px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 " +
                              (qMode === "file"
                                ? "bg-white dark:bg-slate-900 " + text + " shadow-sm"
                                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")
                            }
                          >
                            <Volume2 size={11} /> Ses Dosyası Seç
                          </button>
                        </div>

                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDeleteQuestionIdx(idx)}
                            title="Soruyu Sil"
                            className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    {qMode === "tts" ? (
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                            Müşteriye Okunacak Soru Anons Metni (TTS)
                          </label>
                          <textarea
                            rows={2}
                            value={q.question_text || ""}
                            onChange={(e) => handleUpdateSurveyQuestion(idx, "question_text", e.target.value)}
                            placeholder="Örn: Görüşmemizi değerlendirmek için lütfen 1 ile 5 arasında bir puan tuşlayınız."
                            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <select
                              value={q.voice || "tr-TR-EmelNeural"}
                              onChange={(e) => handleUpdateSurveyQuestion(idx, "voice", e.target.value)}
                              className={`text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 ${ring}`}
                            >
                              <option value="tr-TR-EmelNeural">👩 Kadın Sesi (Emel Neural - Doğal)</option>
                              <option value="tr-TR-AhmetNeural">👨 Erkek Sesi (Ahmet Neural - Kurumsal)</option>
                            </select>

                            {resolvedAnnId && (
                              <button
                                type="button"
                                onClick={() => handlePlaySurveyAnnouncement(resolvedAnnId, qKey)}
                                className={
                                  "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer " +
                                  (isPlayingThis
                                    ? "bg-rose-600 text-white border-rose-600"
                                    : `bg-white dark:bg-slate-900 ${text} ${borderLight} hover:opacity-85`)
                                }
                                title="Oluşturulan Anonsu Dinle"
                              >
                                {isPlayingThis ? <Square size={11} /> : <Play size={11} />}
                                {isPlayingThis ? "Durdur" : "Anonsu Dinle"}
                              </button>
                            )}

                            {isSuccessThis && (
                              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
                                <Check size={13} /> TTS Anonsu Güncellendi!
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleGenerateSurveyTts({ targetType: "question", questionIndex: idx })}
                            disabled={isGeneratingThis}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer ${bg} ${hover} disabled:opacity-50`}
                          >
                            {isGeneratingThis ? (
                              <>
                                <RefreshCw size={12} className="animate-spin" />
                                Seslendiriliyor...
                              </>
                            ) : (
                              <>
                                <Sparkles size={12} />
                                {resolvedAnnId ? "TTS ile Anonsu Güncelle" : "TTS ile Anons Oluştur"}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          Kayıtlı Anons Ses Dosyası Seçin
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={resolvedAnnId}
                            onChange={(e) => handleUpdateSurveyQuestion(idx, "announcement_id", e.target.value)}
                            className={`flex-1 px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                          >
                            <option value="">Varsayılan Sistem Anonsu (tr_anket_soru)</option>
                            {systemAnnouncementsList.length > 0 && (
                              <optgroup label="Sistem Anonsları">
                                {systemAnnouncementsList.map(a => (
                                  <option key={a.id || a.filename || a.name} value={a.id}>
                                    {formatAnnouncementLabel(a)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {customAnnouncementsList.length > 0 && (
                              <optgroup label="Özel Anonslar">
                                {customAnnouncementsList.map(a => (
                                  <option key={a.id || a.filename || a.name} value={a.id}>
                                    {formatAnnouncementLabel(a)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>

                          {resolvedAnnId && (
                            <button
                              type="button"
                              onClick={() => handlePlaySurveyAnnouncement(resolvedAnnId, qKey)}
                              className={
                                "px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border shrink-0 transition-all cursor-pointer " +
                                (isPlayingThis
                                  ? "bg-rose-600 text-white border-rose-600"
                                  : `bg-white dark:bg-slate-900 ${text} ${borderLight}`)
                              }
                            >
                              {isPlayingThis ? <Square size={11} /> : <Play size={11} />}
                              {isPlayingThis ? "Durdur" : "Dinle"}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Teşekkür Anonsu (Tuşlama Sonrası) - TTS & Ses Dosyası Seçimi */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Volume2 size={14} className={text} />
                  Teşekkür Anonsu (Anket Tuşlaması Sonrası)
                </h5>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Müşteri soruları yanıtladıktan sonra hat kapanmadan hemen önce dinletilecek kapanış mesajı.
                </p>
              </div>

              <div className="inline-flex rounded-xl p-0.5 bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setThankYouMode("tts")}
                  className={
                    "px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 " +
                    (thankYouMode === "tts"
                      ? "bg-white dark:bg-slate-900 " + text + " shadow-sm"
                      : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")
                  }
                >
                  <Sparkles size={11} /> TTS ile Anons
                </button>
                <button
                  type="button"
                  onClick={() => setThankYouMode("file")}
                  className={
                    "px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 " +
                    (thankYouMode === "file"
                      ? "bg-white dark:bg-slate-900 " + text + " shadow-sm"
                      : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")
                  }
                >
                  <Volume2 size={11} /> Ses Dosyası Seç
                </button>
              </div>
            </div>

            {thankYouMode === "tts" ? (
              <div className="space-y-2.5 pt-1">
                <textarea
                  rows={2}
                  name="survey_thank_you_text"
                  value={formData.survey_thank_you_text || ""}
                  onChange={handleChange}
                  placeholder="Örn: Değerlendirmeniz için teşekkür eder, iyi günler dileriz."
                  className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <select
                      name="survey_thank_you_voice"
                      value={formData.survey_thank_you_voice || "tr-TR-EmelNeural"}
                      onChange={handleChange}
                      className={`text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 ${ring}`}
                    >
                      <option value="tr-TR-EmelNeural">👩 Kadın Sesi (Emel Neural - Doğal)</option>
                      <option value="tr-TR-AhmetNeural">👨 Erkek Sesi (Ahmet Neural - Kurumsal)</option>
                    </select>

                    {resolveAnnouncementVal(formData.survey_thank_you_announcement) && (
                      <button
                        type="button"
                        onClick={() => handlePlaySurveyAnnouncement(formData.survey_thank_you_announcement, "thankyou")}
                        className={
                          "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer " +
                          (playingAudioKey === "thankyou"
                            ? "bg-rose-600 text-white border-rose-600"
                            : `bg-white dark:bg-slate-900 ${text} ${borderLight}`)
                        }
                      >
                        {playingAudioKey === "thankyou" ? <Square size={11} /> : <Play size={11} />}
                        {playingAudioKey === "thankyou" ? "Durdur" : "Anonsu Dinle"}
                      </button>
                    )}

                    {ttsSuccessKey === "thankyou" && (
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
                        <Check size={13} /> Teşekkür Anonsu Güncellendi!
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGenerateSurveyTts({ targetType: "thankyou" })}
                    disabled={generatingTtsKey === "thankyou"}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer ${bg} ${hover} disabled:opacity-50`}
                  >
                    {generatingTtsKey === "thankyou" ? (
                      <>
                        <RefreshCw size={12} className="animate-spin" />
                        Seslendiriliyor...
                      </>
                    ) : (
                      <>
                        <Sparkles size={12} />
                        {resolveAnnouncementVal(formData.survey_thank_you_announcement)
                          ? "TTS ile Anonsu Güncelle"
                          : "TTS ile Anons Oluştur"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-1">
                <select
                  name="survey_thank_you_announcement"
                  value={resolveAnnouncementVal(formData.survey_thank_you_announcement)}
                  onChange={handleChange}
                  disabled={!isEnabled}
                  className={"flex-1 px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 " + ring}
                >
                  <option value="">Varsayılan Sistem Anonsu (tr_anket_tesekkur)</option>
                  {systemAnnouncementsList.length > 0 && (
                    <optgroup label="Sistem Anonsları">
                      {systemAnnouncementsList.map(a => (
                        <option key={a.id || a.filename || a.name} value={a.id}>
                          {formatAnnouncementLabel(a)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {customAnnouncementsList.length > 0 && (
                    <optgroup label="Özel Anonslar">
                      {customAnnouncementsList.map(a => (
                        <option key={a.id || a.filename || a.name} value={a.id}>
                          {formatAnnouncementLabel(a)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {resolveAnnouncementVal(formData.survey_thank_you_announcement) && (
                  <button
                    type="button"
                    onClick={() => handlePlaySurveyAnnouncement(formData.survey_thank_you_announcement, "thankyou")}
                    className={
                      "px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border shrink-0 transition-all cursor-pointer " +
                      (playingAudioKey === "thankyou"
                        ? "bg-rose-600 text-white border-rose-600"
                        : `bg-white dark:bg-slate-900 ${text} ${borderLight}`)
                    }
                  >
                    {playingAudioKey === "thankyou" ? <Square size={11} /> : <Play size={11} />}
                    {playingAudioKey === "thankyou" ? "Durdur" : "Dinle"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bilgi Kutusu */}
          <div className="p-4 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/50 rounded-2xl space-y-2.5">
            <h5 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
              <HelpCircle size={14} className="text-amber-500" />
              Memnuniyet Anketi Nasıl Çalışır ve Raporlanır?
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              <div className="flex gap-2">
                <span className="font-extrabold text-amber-600 dark:text-amber-400">1.</span>
                <p>Müşteriyle görüşen temsilci çağrıyı sonlandırdığında müşteri hattı otomatik olarak ankete aktarılır ve eklediğiniz tüm sorular sırasıyla dinletilir.</p>
              </div>
              <div className="flex gap-2">
                <span className="font-extrabold text-amber-600 dark:text-amber-400">2.</span>
                <p>Müşterinin her soruya tuşladığı puanlar; kuyruk, temsilci, arayan numara ve ses kaydı ile eşleştirilerek <strong>Çağrı Raporları &amp; Analiz &gt; Anket Raporları</strong> ekranına anlık yansır.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-[150] p-4 transition-all duration-300">
      <div className="w-full max-w-5xl h-[86vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-4 px-6 border-b border-slate-100 dark:border-slate-800/60 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900">
          <div>
            <h2 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <PhoneCall size={18} className={text} />
              {queueData ? "Kuyruk Düzenle" : "Yeni Kuyruk Ekle"}
            </h2>
            <p className="text-xs text-slate-500 font-medium">ACD kuyruk konfigürasyonu, üye atamaları, otomatik geri arama ve memnuniyet anketi kuralları</p>
          </div>
          <button onClick={onClose} className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer">
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-3 p-3 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between animate-in fade-in duration-200 shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="p-1 text-rose-400 hover:text-rose-600 dark:hover:text-rose-200 transition-colors rounded-lg shrink-0"
              title="Kapat"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Main Body with Left Sidebar Navigation */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Sidebar Tabs */}
          {renderSidebarTabs()}

          {/* Right Content Area */}
          <div className={`flex-1 min-h-0 bg-white dark:bg-slate-900 ${activeTab === "members" ? "flex flex-col overflow-hidden" : "overflow-y-auto"}`}>
            {activeTab === "general" && renderGeneralTab()}
            {activeTab === "disposition" && renderDispositionTab()}
            {activeTab === "auto_pause" && renderAutoPauseTab()}
            {activeTab === "auto_logout" && renderAutoLogoutTab()}
            {activeTab === "announcements" && renderAnnouncementsTab()}
            {activeTab === "max_wait_time" && renderMaxWaitTimeTab()}
            {activeTab === "max_call_duration" && renderMaxCallDurationTab()}
            {activeTab === "ivr" && renderIvrTab()}
            {activeTab === "members" && renderMembersTab()}
            {activeTab === "missed_notify" && renderMissedNotifyTab()}
            {activeTab === "short_abandon" && renderShortAbandonTab()}
            {activeTab === "call_script" && renderCallScriptTab()}
            {activeTab === "wallboard_alerts" && renderWallboardAlertsTab()}
            {activeTab === "busy_routing" && renderBusyRoutingTab()}
            {activeTab === "smart_callback" && renderSmartCallbackTab()}
            {activeTab === "survey" && renderSurveyTab()}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 px-6 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-end gap-3 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
          <button 
            type="button" 
            onClick={onClose} 
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
          >
            Vazgeç
          </button>
          <button 
            type="button" 
            onClick={handleSave} 
            className={`px-6 py-2.5 rounded-xl text-xs font-bold text-white shadow-lg shadow-indigo-500/20 ${bg} ${hover} transition-all flex items-center gap-2`}
          >
            <Check size={14} /> Kaydet
          </button>
        </div>

        <ConfirmDeleteModal
          isOpen={deleteQuestionIdx !== null}
          onClose={() => setDeleteQuestionIdx(null)}
          onConfirm={handleConfirmDeleteSurveyQuestion}
          title="Anket Sorusunu Sil"
          message={`${deleteQuestionIdx !== null ? deleteQuestionIdx + 1 : ""}. anket sorusunu silmek istediğinize emin misiniz?`}
        />

        <LicenseQuotaModal
          isOpen={agentQuotaModal.isOpen}
          onClose={() => setAgentQuotaModal({ isOpen: false, used: 0, limit: 0 })}
          label="Kuyruk Temsilcileri (Agent)"
          used={agentQuotaModal.used}
          limit={agentQuotaModal.limit}
          tenantName={agentQuotaInfo.tenantName}
        />
      </div>
    </div>,
    document.body
  );
}
