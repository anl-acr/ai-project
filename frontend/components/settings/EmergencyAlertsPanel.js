import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Plus,
  Edit2,
  Trash2,
  Play,
  Square,
  RefreshCw,
  Radio,
  BellRing,
  PhoneCall,
  PhoneOff,
  PhoneIncoming,
  Users,
  Smartphone,
  Clock,
  CheckCircle,
  AlertTriangle,
  Lock,
  Layers,
  Search,
  ArrowRight,
  ArrowLeft,
  ChevronsRight,
  ChevronsLeft,
  X,
  Trophy,
  AlertCircle,
  Zap,
  Hash,
  BarChart3,
  Download,
  Volume2,
  ChevronDown,
  ChevronUp,
  Save,
  Settings,
  Shield
} from "lucide-react";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { useTheme } from "../../utils/theme";

const DEFAULT_DTMF_OPTS = {
  "1": "Onaylıyorum / Yoldayım",
  "2": "Müsait Değilim",
  "3": "Acil Destek Gerekiyor"
};

const EMPTY_FORM = {
  id: null,
  extension: "",
  name: "",
  description: "",
  announcement_type: "recorded",
  announcement_file: "",
  tts_text: "",
  trigger_announcement_type: "none",
  trigger_announcement_file: "",
  trigger_tts_text: "",
  targets: [],
  dtmf_enabled: true,
  dtmf_options: { ...DEFAULT_DTMF_OPTS },
  dtmf_actions: {},
  dtmf_timeout_sec: 8,
  announcement_repeat: 2,
  ring_timeout_sec: 30,
  max_retries: 3,
  retry_interval_sec: 45,
  retry_on_no_dtmf: false,
  pin_enabled: false,
  pin_code: "",
  allowed_callers_enabled: false,
  allowed_callers: [],
  double_trigger_guard_enabled: true,
  cooldown_sec: 60,
  concurrency_limit_enabled: false,
  max_concurrent_calls: 10,
  outbound_trunk_id: "auto",
  is_active: true
};

const STATUS_META = {
  queued: { label: "Sırada", cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700" },
  dialing: { label: "Aranıyor...", cls: "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30" },
  ringing: { label: "Çalıyor", cls: "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 animate-pulse" },
  answered: { label: "Açtı", cls: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30" },
  dtmf_received: { label: "Tuşlama Yaptı", cls: "bg-emerald-100 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40" },
  no_answer: { label: "Açmadı", cls: "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30" },
  busy: { label: "Meşgul", cls: "bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30" },
  failed: { label: "Başarısız", cls: "bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800" },
  cancelled: { label: "Durduruldu", cls: "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700" }
};

export default function EmergencyAlertsPanel({ backendHost = "localhost:8000", userPermissions = [] }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const hasWildcard = Array.isArray(userPermissions) && userPermissions.includes("*");
  const canWrite = hasWildcard || (Array.isArray(userPermissions) && userPermissions.includes("emergency_alerts:write"));
  const canDelete = hasWildcard || (Array.isArray(userPermissions) && userPermissions.includes("emergency_alerts:delete"));

  const [activeTab, setActiveTab] = useState("live"); // live | profiles | reports
  const [profiles, setProfiles] = useState([]);
  const [users, setUsers] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [trunks, setTrunks] = useState([]);
  const [queues, setQueues] = useState([]);
  const [ringGroups, setRingGroups] = useState([]);
  const [maxAlertsQuota, setMaxAlertsQuota] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Live dashboard state (always follows the active/latest run and resets cleanly on each new trigger)
  const [liveData, setLiveData] = useState({ active_run: null, recent_runs: [], kpis: {}, dtmf_breakdown: [], targets: [] });
  const [quickTriggerProfileId, setQuickTriggerProfileId] = useState("");
  const [triggerBusy, setTriggerBusy] = useState(false);

  // PIN prompt modal for manual trigger
  const [pinModalProfile, setPinModalProfile] = useState(null);
  const [pinInputVal, setPinInputVal] = useState("");

  // Add/Edit Profile Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState("general"); // general | announcement | targets | retry | security
  const [modalError, setModalError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [targetPickerTab, setTargetPickerTab] = useState("internal"); // internal | contacts
  const [targetSearch, setTargetSearch] = useState("");
  const [manualGsmName, setManualGsmName] = useState("");
  const [manualGsmNum, setManualGsmNum] = useState("");
  const [allowedPickerTab, setAllowedPickerTab] = useState("internal"); // internal | contacts
  const [allowedSearch, setAllowedSearch] = useState("");
  const [manualAllowedName, setManualAllowedName] = useState("");
  const [manualAllowedNum, setManualAllowedNum] = useState("");
  const [newDtmfKey, setNewDtmfKey] = useState("4");
  const [newDtmfLabel, setNewDtmfLabel] = useState("");
  const [editingDtmfKey, setEditingDtmfKey] = useState(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);

  const showBanner = (ok, message) => {
    setBanner({ ok, message });
    setTimeout(() => setBanner(null), 4000);
  };

  const fetchBaseData = useCallback(async () => {
    setLoading(true);
    try {
      const [resProf, resUsers, resContacts, resAnn, resTrunks, resQueues, resRingGroups, resLic] = await Promise.all([
        tenantFetch(`${API_BASE}/api/emergency-alerts/profiles`).catch(() => null),
        tenantFetch(`${API_BASE}/api/settings/users`).catch(() => null),
        tenantFetch(`${API_BASE}/api/contacts`).catch(() => null),
        tenantFetch(`${API_BASE}/api/settings/announcements`).catch(() => null),
        tenantFetch(`${API_BASE}/api/settings/trunks`).catch(() => null),
        tenantFetch(`${API_BASE}/api/settings/queues`).catch(() => null),
        tenantFetch(`${API_BASE}/api/settings/ring-groups`).catch(() => null),
        tenantFetch(`${API_BASE}/api/settings/license/status`).catch(() => null)
      ]);

      if (resProf && resProf.ok) {
        const pList = await resProf.json();
        if (Array.isArray(pList)) {
          setProfiles(pList);
          if (pList.length > 0 && !quickTriggerProfileId) {
            setQuickTriggerProfileId(String(pList[0].id));
          }
        }
      }
      if (resUsers && resUsers.ok) {
        const uRaw = await resUsers.json();
        const uArr = Array.isArray(uRaw) ? uRaw : (uRaw?.users || []);
        setUsers(
          uArr.filter((u) => {
            const ext = String(u?.extension || "").trim();
            const uid = String(u?.id || "").trim().toLowerCase();
            return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999";
          })
        );
      }
      if (resContacts && resContacts.ok) {
        const cRaw = await resContacts.json();
        const cArr = Array.isArray(cRaw) ? cRaw : (cRaw?.contacts || []);
        setContacts(
          cArr.filter(
            (c) => c && String(c.phone_number || c.phone || c.mobile || c.gsm || "").trim()
          )
        );
      }
      if (resAnn && resAnn.ok) {
        const aRaw = await resAnn.json();
        if (Array.isArray(aRaw)) {
          setAnnouncements(
            aRaw.filter((a) => {
              const t = String(a?.type || "").trim().toLowerCase();
              return t !== "moh" && t !== "music" && t !== "hold_music" && t !== "system" && t !== "sistem";
            })
          );
        }
      }
      if (resTrunks && resTrunks.ok) {
        const tRaw = await resTrunks.json();
        if (Array.isArray(tRaw)) setTrunks(tRaw);
      }
      if (resQueues && resQueues.ok) {
        const qRaw = await resQueues.json();
        const qArr = Array.isArray(qRaw) ? qRaw : (qRaw?.queues || []);
        setQueues(qArr);
      }
      if (resRingGroups && resRingGroups.ok) {
        const rgRaw = await resRingGroups.json();
        const rgArr = Array.isArray(rgRaw) ? rgRaw : (rgRaw?.ring_groups || []);
        setRingGroups(rgArr);
      }
      if (resLic && resLic.ok) {
        const licData = await resLic.json();
        const rawMax = licData?.limits?.max_emergency_alerts;
        if (rawMax !== undefined && rawMax !== null) {
          setMaxAlertsQuota(Number(rawMax));
        }
      }
    } catch (err) {
      console.error("[EmergencyAlerts] Load error:", err);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, quickTriggerProfileId]);

  const fetchLive = useCallback(async () => {
    try {
      const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/live`);
      if (res.ok) {
        const d = await res.json();
        setLiveData(d);
      }
    } catch (err) {
      // silent polling retry
    }
  }, [API_BASE]);

  useEffect(() => {
    fetchBaseData();
    fetchLive();
  }, []);

  // Real-time polling on Live Dashboard tab (auto-switches & resets whenever a new alert starts from phone/DID/web)
  const isRunActive = liveData?.active_run?.status === "running";
  useEffect(() => {
    if (activeTab !== "live") return;
    fetchLive();
    const intervalMs = isRunActive ? 2000 : 3000;
    const timer = setInterval(() => {
      fetchLive();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [activeTab, isRunActive, fetchLive]);

  const isQuotaReached = maxAlertsQuota !== null && maxAlertsQuota < 999 && profiles.length >= maxAlertsQuota;

  const openCreateModal = () => {
    if (isQuotaReached) {
      showBanner(false, `Lisans Acil Durum Bildirimi kotanız (${maxAlertsQuota} adet) doldu. Daha fazla bildirim eklemek için lisans kotanızı yükseltin.`);
      return;
    }
    const usedExts = new Set(profiles.map((p) => String(p.extension)));
    let suggested = 9000;
    while (usedExts.has(String(suggested))) suggested += 1;
    setForm({
      ...EMPTY_FORM,
      dtmf_enabled: true,
      dtmf_options: { ...DEFAULT_DTMF_OPTS },
      dtmf_actions: {},
      extension: String(suggested),
      announcement_file: announcements[0]?.filename || announcements[0]?.id || ""
    });
    setModalTab("general");
    setModalError("");
    setEditingDtmfKey(null);
    setTargetSearch("");
    setManualGsmName("");
    setManualGsmNum("");
    setAllowedSearch("");
    setManualAllowedName("");
    setManualAllowedNum("");
    setAllowedPickerTab("internal");
    setNewDtmfLabel("");
    setIsModalOpen(true);
  };

  const openEditModal = (prof) => {
    setForm({
      ...EMPTY_FORM,
      ...prof,
      dtmf_enabled: true,
      targets: Array.isArray(prof.targets) ? [...prof.targets] : [],
      allowed_callers: Array.isArray(prof.allowed_callers) ? [...prof.allowed_callers] : [],
      dtmf_options: prof.dtmf_options && typeof prof.dtmf_options === "object" ? { ...prof.dtmf_options } : { ...DEFAULT_DTMF_OPTS },
      dtmf_actions: prof.dtmf_actions && typeof prof.dtmf_actions === "object" ? { ...prof.dtmf_actions } : {}
    });
    setModalTab("general");
    setModalError("");
    setEditingDtmfKey(null);
    setTargetSearch("");
    setManualGsmName("");
    setManualGsmNum("");
    setAllowedSearch("");
    setManualAllowedName("");
    setManualAllowedNum("");
    setAllowedPickerTab("internal");
    setNewDtmfLabel("");
    setIsModalOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setModalError("");
    if (!form.extension.trim() || !form.name.trim()) {
      setModalTab("general");
      setModalError("Bildirim numarası ve adı zorunludur.");
      return;
    }
    if (form.pin_enabled && !form.pin_code.trim()) {
      setModalTab("security");
      setModalError("PIN koruması açıkken sayısal bir PIN kodu girmelisiniz.");
      return;
    }
    if (form.allowed_callers_enabled && (!Array.isArray(form.allowed_callers) || form.allowed_callers.length === 0)) {
      setModalTab("security");
      setModalError("Yetkili arayan kısıtlaması açıkken en az bir dahili veya dış numara eklemelisiniz.");
      return;
    }
    if (form.trigger_announcement_type === "recorded" && !String(form.trigger_announcement_file || "").trim()) {
      setModalTab("announcement");
      setModalError("Başlatıcıya çalınacak anons için kayıtlı bir anons dosyası seçmelisiniz.");
      return;
    }
    if (form.trigger_announcement_type === "tts" && !String(form.trigger_tts_text || "").trim()) {
      setModalTab("announcement");
      setModalError("Başlatıcıya çalınacak TTS anons metnini girmelisiniz.");
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const url = isEdit
        ? `${API_BASE}/api/emergency-alerts/profiles/${form.id}`
        : `${API_BASE}/api/emergency-alerts/profiles`;
      const payload = { ...form, dtmf_enabled: true };
      const res = await tenantFetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Profil kaydedilemedi.");
      setIsModalOpen(false);
      showBanner(true, isEdit ? "Bildirim profili güncellendi." : "Yeni acil durum bildirimi oluşturuldu.");
      await fetchBaseData();
    } catch (err) {
      setModalError(err?.message || "Kaydetme hatası.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    try {
      const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/profiles/${deleteTarget.id}`, {
        method: "DELETE"
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail || "Silinemedi.");
      }
      setDeleteTarget(null);
      showBanner(true, `"${deleteTarget.name}" bildirimi silindi.`);
      await fetchBaseData();
    } catch (err) {
      showBanner(false, err?.message || "Silme hatası.");
      setDeleteTarget(null);
    }
  };

  const executeTrigger = async (prof, suppliedPin = "") => {
    setTriggerBusy(true);
    try {
      // Immediately clear previous run data from Live Dashboard so the new notification starts fresh at 0
      setLiveData({ active_run: null, recent_runs: [], kpis: {}, dtmf_breakdown: [], targets: [] });
      setActiveTab("live");
      const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/profiles/${prof.id}/trigger`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin_code: suppliedPin })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Bildirim başlatılamadı.");
      setPinModalProfile(null);
      setPinInputVal("");
      showBanner(true, `"${prof.name}" (${prof.extension}) başlatıldı — ${data.total_targets} hedef aranıyor.`);
      await fetchLive();
    } catch (err) {
      showBanner(false, err?.message || "Başlatma hatası.");
      await fetchLive();
    } finally {
      setTriggerBusy(false);
    }
  };

  const handleRequestTrigger = (prof) => {
    if (!prof) return;
    if (prof.pin_enabled && prof.pin_code) {
      setPinInputVal("");
      setPinModalProfile(prof);
    } else {
      executeTrigger(prof, "");
    }
  };

  const handleStopRun = async (runId) => {
    if (!runId) return;
    setTriggerBusy(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/runs/${runId}/stop`, { method: "POST" });
      if (!res.ok) throw new Error("Bildirim durdurulamadı.");
      showBanner(true, "Aktif acil durum bildirimi durduruldu.");
      await fetchLive();
    } catch (err) {
      showBanner(false, err?.message || "Durdurma hatası.");
    } finally {
      setTriggerBusy(false);
    }
  };

  // Target helper functions inside Modal
  const addTarget = (tgt) => {
    const numClean = String(tgt.number || "").replace(/[^\d+]/g, "").trim();
    if (!numClean) return;
    setForm((prev) => {
      const exists = (prev.targets || []).some((x) => x.type === tgt.type && x.number === numClean);
      if (exists) return prev;
      return {
        ...prev,
        targets: [...(prev.targets || []), { type: tgt.type, number: numClean, name: tgt.name || numClean, contact_id: tgt.contact_id || null }]
      };
    });
  };

  const removeTarget = (tType, num) => {
    setForm((prev) => ({
      ...prev,
      targets: (prev.targets || []).filter((x) => !(x.type === tType && x.number === num))
    }));
  };

  const handleAddManualGsm = () => {
    const clean = manualGsmNum.replace(/[^\d+]/g, "").trim();
    if (!clean) return;
    addTarget({ type: "gsm", number: clean, name: manualGsmName.trim() || clean });
    setManualGsmName("");
    setManualGsmNum("");
  };

  const addAllowedCaller = (item) => {
    const numClean = String(item.number || "").replace(/[^\d+]/g, "").trim();
    if (!numClean) return;
    setForm((prev) => {
      const curr = Array.isArray(prev.allowed_callers) ? prev.allowed_callers : [];
      const exists = curr.some((x) => x.type === item.type && x.number === numClean);
      if (exists) return prev;
      return {
        ...prev,
        allowed_callers: [
          ...curr,
          { type: item.type, number: numClean, name: item.name || numClean, contact_id: item.contact_id || null }
        ]
      };
    });
  };

  const removeAllowedCaller = (cType, num) => {
    setForm((prev) => ({
      ...prev,
      allowed_callers: (prev.allowed_callers || []).filter((x) => !(x.type === cType && x.number === num))
    }));
  };

  const handleAddManualAllowedCaller = () => {
    const clean = manualAllowedNum.replace(/[^\d+]/g, "").trim();
    if (!clean) return;
    const digitsOnly = clean.replace(/[^\d]/g, "");
    const inferredType = digitsOnly && digitsOnly.length <= 6 && !digitsOnly.startsWith("0") ? "internal" : "external";
    addAllowedCaller({
      type: inferredType,
      number: inferredType === "internal" ? digitsOnly : clean,
      name: manualAllowedName.trim() || clean
    });
    setManualAllowedName("");
    setManualAllowedNum("");
  };

  const allowedKeysSet = new Set((form.allowed_callers || []).map((a) => `${a.type}:${a.number}`));
  const aqLower = allowedSearch.trim().toLowerCase();

  const availableAllowedInternals = users
    .map((u) => ({ type: "internal", number: String(u.extension).trim(), name: u.full_name || u.username || `Dahili ${u.extension}` }))
    .filter((item) => !allowedKeysSet.has(`internal:${item.number}`))
    .filter((item) => !aqLower || item.number.includes(aqLower) || item.name.toLowerCase().includes(aqLower));

  const availableAllowedContacts = contacts
    .map((c) => {
      const num = String(c.phone_number || c.phone || c.mobile || c.gsm || "").replace(/[^\d+]/g, "").trim();
      const fullName =
        [c.first_name, c.last_name].filter(Boolean).join(" ").trim() ||
        c.name ||
        c.full_name ||
        num;
      return { type: "external", number: num, name: fullName, contact_id: c.id };
    })
    .filter((item) => item.number && !allowedKeysSet.has(`external:${item.number}`))
    .filter((item) => !aqLower || item.number.includes(aqLower) || item.name.toLowerCase().includes(aqLower));

  const selectedKeysSet = new Set((form.targets || []).map((t) => `${t.type}:${t.number}`));
  const qLower = targetSearch.trim().toLowerCase();

  const availableInternals = users
    .map((u) => ({ type: "internal", number: String(u.extension).trim(), name: u.full_name || u.username || `Dahili ${u.extension}` }))
    .filter((item) => !selectedKeysSet.has(`internal:${item.number}`))
    .filter((item) => !qLower || item.number.includes(qLower) || item.name.toLowerCase().includes(qLower));

  const availableContacts = contacts
    .map((c) => {
      const num = String(c.phone_number || c.phone || c.mobile || c.gsm || "").replace(/[^\d+]/g, "").trim();
      const fullName =
        [c.first_name, c.last_name].filter(Boolean).join(" ").trim() ||
        c.name ||
        c.full_name ||
        num;
      return { type: "gsm", number: num, name: fullName, contact_id: c.id };
    })
    .filter((item) => item.number && !selectedKeysSet.has(`gsm:${item.number}`))
    .filter((item) => !qLower || item.number.includes(qLower) || item.name.toLowerCase().includes(qLower));

  const ALL_DTMF_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "*", "#"];
  const availableDtmfKeys = ALL_DTMF_KEYS.filter(
    (k) => !Object.prototype.hasOwnProperty.call(form.dtmf_options || {}, k)
  );
  const effectiveNewDtmfKey = availableDtmfKeys.includes(newDtmfKey)
    ? newDtmfKey
    : (availableDtmfKeys[0] || "");

  const handleAddDtmfOption = () => {
    if (!effectiveNewDtmfKey || !newDtmfLabel.trim()) return;
    setForm((p) => ({
      ...p,
      dtmf_options: { ...(p.dtmf_options || {}), [effectiveNewDtmfKey]: newDtmfLabel.trim() }
    }));
    setNewDtmfLabel("");
  };

  const getDtmfAction = (dk) => {
    const raw = (form.dtmf_actions || {})[dk] || {};
    return {
      confirm_type: raw.confirm_type || "none",
      confirm_file: raw.confirm_file || "",
      confirm_text: raw.confirm_text || "",
      action_type: raw.action_type || "hangup",
      action_target: raw.action_target || ""
    };
  };

  const updateDtmfAction = (dk, patch) => {
    setForm((p) => {
      const prevActs = p.dtmf_actions || {};
      const cur = prevActs[dk] || {
        confirm_type: "none",
        confirm_file: "",
        confirm_text: "",
        action_type: "hangup",
        action_target: ""
      };
      return {
        ...p,
        dtmf_actions: {
          ...prevActs,
          [dk]: { ...cur, ...patch }
        }
      };
    });
  };

  const remapDtmfKey = (oldKey, newKey) => {
    if (!newKey || oldKey === newKey) return;
    setForm((p) => {
      const nextOpts = {};
      for (const [k, v] of Object.entries(p.dtmf_options || {})) {
        if (k === oldKey) {
          nextOpts[newKey] = v;
        } else {
          nextOpts[k] = v;
        }
      }
      const nextActs = { ...(p.dtmf_actions || {}) };
      if (Object.prototype.hasOwnProperty.call(nextActs, oldKey)) {
        nextActs[newKey] = nextActs[oldKey];
        delete nextActs[oldKey];
      }
      return {
        ...p,
        dtmf_options: nextOpts,
        dtmf_actions: nextActs
      };
    });
    if (editingDtmfKey === oldKey) {
      setEditingDtmfKey(newKey);
    }
  };

  const getDtmfActionSummary = (dk) => {
    const act = getDtmfAction(dk);
    const chips = [];
    if (act.confirm_type === "recorded" && act.confirm_file) {
      chips.push({ kind: "confirm", text: "Onay Anonsu" });
    } else if (act.confirm_type === "tts" && act.confirm_text.trim()) {
      chips.push({ kind: "confirm", text: "Onay TTS" });
    }
    if (act.action_type === "extension" && act.action_target) {
      const u = users.find((x) => String(x.extension) === String(act.action_target));
      chips.push({ kind: "action", text: `Dahili ${act.action_target}${u?.full_name ? ` (${u.full_name})` : ""}` });
    } else if (act.action_type === "queue" && act.action_target) {
      const q = queues.find((x) => String(x.extension || x.number || x.id) === String(act.action_target));
      chips.push({ kind: "action", text: `Kuyruk ${act.action_target}${q?.name ? ` (${q.name})` : ""}` });
    } else if (act.action_type === "ring_group" && act.action_target) {
      const rg = ringGroups.find((x) => String(x.extension || x.number || x.id) === String(act.action_target));
      chips.push({ kind: "action", text: `Çalma Grubu ${act.action_target}${rg?.name ? ` (${rg.name})` : ""}` });
    }
    return chips;
  };

  const kpis = liveData?.kpis || {};
  const activeRun = liveData?.active_run || null;

  return (
    <div className="w-full space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-white flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${lightBg} ${text} border ${borderLight}`}>
              <BellRing size={19} />
            </div>
            <span>Acil Durum Bildirim Merkezi</span>
            {isRunActive && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 animate-pulse">
                <Radio size={11} /> CANLI YAYIN AKTİF
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Dahili veya DID üzerinden tetiklenebilen eşzamanlı acil anons, DTMF onay toplama, otomatik tekrar arama ve canlı izleme merkezi.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Sub-navigation pills */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            {[
              { id: "live", label: "Canlı Dashboard", icon: Radio },
              {
                id: "profiles",
                label:
                  maxAlertsQuota !== null && maxAlertsQuota < 999
                    ? `Tanımlı Bildirimler (${profiles.length}/${maxAlertsQuota})`
                    : `Tanımlı Bildirimler (${profiles.length})`,
                icon: BellRing
              }
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    active ? `${bg} text-white shadow-sm` : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab !== "live" && (
            <button
              type="button"
              onClick={fetchBaseData}
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition cursor-pointer"
              title="Yenile"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          )}

          {activeTab !== "live" && canWrite && (
            <button
              type="button"
              onClick={openCreateModal}
              title="Yeni Acil Durum Bildirimi Ekle"
              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer"
            >
              <Plus size={16} />
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            banner.ok
              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300"
          }`}
        >
          {banner.ok ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
          <span>{banner.message}</span>
        </div>
      )}

      {/* ==================== TAB 1: REAL-TIME DASHBOARD ==================== */}
      {activeTab === "live" && (
        <div className="space-y-4">
          {/* Quick Control Bar */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Hızlı Başlat:</span>
              <select
                value={quickTriggerProfileId}
                onChange={(e) => setQuickTriggerProfileId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white focus:outline-none min-w-[220px]"
              >
                {profiles.length === 0 && <option value="">Önce + ile bildirim oluşturun</option>}
                {profiles.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    [{p.extension}] {p.name} ({(p.targets || []).length} hedef)
                  </option>
                ))}
              </select>
              {canWrite && (
                <button
                  type="button"
                  disabled={triggerBusy || !quickTriggerProfileId}
                  onClick={() => {
                    const prof = profiles.find((p) => String(p.id) === String(quickTriggerProfileId));
                    if (prof) handleRequestTrigger(prof);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} shadow-sm transition cursor-pointer disabled:opacity-40`}
                >
                  <Play size={13} className="fill-current" />
                  <span>Şimdi Tetikle</span>
                </button>
              )}
              {isRunActive && canWrite && (
                <button
                  type="button"
                  disabled={triggerBusy}
                  onClick={() => handleStopRun(activeRun.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-500 shadow-sm transition cursor-pointer disabled:opacity-40"
                >
                  <Square size={12} className="fill-current" />
                  <span>Durdur</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchLive()}
                className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition cursor-pointer"
                title="Canlı veriyi yenile"
              >
                <RefreshCw size={14} className={isRunActive ? "animate-spin" : ""} />
              </button>
              {canWrite && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  title="Yeni Acil Durum Bildirimi Ekle"
                  className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer"
                >
                  <Plus size={16} />
                </button>
              )}
            </div>
          </div>

          {!activeRun ? (
            <div className="p-12 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center space-y-2">
              <BellRing size={28} className={`mx-auto ${text} opacity-60`} />
              <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                Henüz tetiklenmiş bir acil durum bildirimi yok
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Sağ üstteki <strong>+</strong> butonundan bir bildirim numarası (örn. <code>9000</code>) oluşturup dahili telefondan, DID yönlendirmesinden veya yukarıdaki <strong>Şimdi Tetikle</strong> butonundan başlattığınızda tüm çağrılar burada canlı olarak görünür.
              </p>
            </div>
          ) : (
            <>
              {/* Active Run Meta + KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: "Toplam Hedef", val: kpis.total || 0, icon: Users, sub: `Oturum #${activeRun.id}` },
                  { label: "Çalıyor / Aranıyor", val: kpis.ringing || 0, icon: PhoneCall, sub: isRunActive ? "Canlı çalıyor" : "Bitti", highlight: (kpis.ringing || 0) > 0 },
                  { label: "Açanlar", val: kpis.answered || 0, icon: CheckCircle, sub: kpis.total ? `%${Math.round(((kpis.answered || 0) / kpis.total) * 100)}` : "%0" },
                  { label: "Tuşlama Yapan", val: kpis.dtmf_received || 0, icon: Hash, sub: "DTMF Onayı" },
                  { label: "Tekrar Bekleyen", val: kpis.retry_pending || 0, icon: Clock, sub: "Otomatik Retry" },
                  { label: "Cevapsız / Hata", val: (kpis.unanswered || 0) + (kpis.failed || 0), icon: PhoneOff, sub: "Ulaşılamadı" }
                ].map((c, idx) => {
                  const Icon = c.icon;
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-2xl border bg-white dark:bg-slate-900 shadow-sm ${
                        c.highlight ? `${borderLight} ${lightBg}` : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider">{c.label}</span>
                        <Icon size={14} className={c.highlight ? text : "text-slate-400"} />
                      </div>
                      <div className="text-2xl font-black text-slate-800 dark:text-white mt-1 font-mono">{c.val}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{c.sub}</div>
                    </div>
                  );
                })}
              </div>

              {/* DTMF Distribution Strip */}
              {(liveData.dtmf_breakdown || []).length > 0 && (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Hash size={14} className={text} />
                    <span>Canlı Tuşlama (DTMF) Dağılımı</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {liveData.dtmf_breakdown.map((d) => {
                      const pct = kpis.total ? Math.round((d.count / kpis.total) * 100) : 0;
                      return (
                        <div key={d.digit} className={`p-2.5 rounded-xl border ${borderLight} ${lightBg} flex flex-col gap-1.5`}>
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="flex items-center gap-1.5 text-slate-800 dark:text-white">
                              <span className={`px-2 py-0.5 rounded-md font-mono font-black text-white ${bg}`}>{d.digit}</span>
                              <span>{d.label}</span>
                            </span>
                            <span className={`font-mono font-black ${text}`}>{d.count} kişi ({pct}%)</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/80 dark:bg-slate-900 overflow-hidden">
                            <div className={`h-full rounded-full ${bg} transition-all duration-300`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Real-Time Target Status Table */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white">
                    <span>[{activeRun.profile_extension}] {activeRun.profile_name}</span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      • Başlatan: {activeRun.triggered_by} ({activeRun.trigger_source === "internal_call" ? "Dahili Arama" : activeRun.trigger_source === "did_inbound" ? "DID Yönlendirme" : "Web Panel"})
                    </span>
                    {activeRun.concurrency_limit_enabled && (
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${lightBg} ${text} ${borderLight}`}>
                        Eşzamanlı Limit: {activeRun.max_concurrent_calls}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">{activeRun.started_at}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                      <tr>
                        <th className="px-4 py-2.5">Alıcı</th>
                        <th className="px-4 py-2.5">Numara</th>
                        <th className="px-4 py-2.5">Tür</th>
                        <th className="px-4 py-2.5">Deneme</th>
                        <th className="px-4 py-2.5">Anlık Durum</th>
                        <th className="px-4 py-2.5">Tuşlama (DTMF)</th>
                        <th className="px-4 py-2.5">Süre</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(liveData.targets || []).map((t) => {
                        const meta = STATUS_META[t.status] || STATUS_META.queued;
                        return (
                          <tr key={t.attempt_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                            <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-white">{t.target_name}</td>
                            <td className="px-4 py-2.5 font-mono font-bold text-slate-600 dark:text-slate-300">{t.target_number}</td>
                            <td className="px-4 py-2.5">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${t.target_type === "internal" ? `${lightBg} ${text} ${borderLight}` : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"}`}>
                                {t.target_type === "internal" ? <PhoneIncoming size={10} /> : <Smartphone size={10} />}
                                {t.target_type === "internal" ? "Dahili" : "GSM"}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-slate-500">
                              {t.attempt_no} / {t.max_attempts}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${meta.cls}`}>
                                  {meta.label}
                                </span>
                                {t.retry_in_sec !== null && t.retry_in_sec !== undefined && (
                                  <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 font-bold">
                                    ⏱ {t.retry_in_sec} sn sonra tekrar
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              {t.dtmf_digit ? (
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight}`}>
                                  <span className={`px-1.5 rounded font-mono text-white ${bg}`}>{t.dtmf_digit}</span>
                                  <span>{t.dtmf_label}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">—</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                              {t.talk_duration_sec > 0 ? `${t.talk_duration_sec} sn` : (t.ring_duration_sec > 0 ? `${t.ring_duration_sec} sn çaldı` : "—")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 2: PROFILES MANAGEMENT ==================== */}
      {activeTab === "profiles" && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-center">
              <div className={`animate-spin rounded-full h-7 w-7 border-b-2 ${border}`} />
            </div>
          ) : profiles.length === 0 ? (
            <div className="p-12 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center space-y-2">
              <BellRing size={28} className={`mx-auto ${text} opacity-60`} />
              <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                Henüz acil durum bildirimi tanımlanmadı
              </div>
              <p className="text-xs text-slate-500">
                Sağ üstteki kırmızı <strong>+</strong> butonuna basarak ilk bildirim numaranızı (örn. 9000) oluşturabilirsiniz.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Numara</th>
                      <th className="px-4 py-3">Bildirim Adı</th>
                      <th className="px-4 py-3">Hedefler</th>
                      <th className="px-4 py-3">Anons</th>
                      <th className="px-4 py-3">Arama &amp; Tekrar</th>
                      <th className="px-4 py-3">Tuşlar (DTMF)</th>
                      <th className="px-4 py-3">Güvenlik / Limit</th>
                      <th className="px-4 py-3 text-right">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {profiles.map((p) => {
                      const intCnt = (p.targets || []).filter((t) => t.type === "internal").length;
                      const gsmCnt = (p.targets || []).filter((t) => t.type === "gsm").length;
                      const matchedAnn = announcements.find(
                        (a) =>
                          String(a.filename || "") === String(p.announcement_file || "") ||
                          String(a.id || "") === String(p.announcement_file || "")
                      );
                      const annLabel =
                        p.announcement_type === "tts"
                          ? "TTS Anons"
                          : matchedAnn?.name || matchedAnn?.title || p.announcement_file || "Anons seçilmedi";
                      const matchedTrigAnn = announcements.find(
                        (a) =>
                          String(a.filename || "") === String(p.trigger_announcement_file || "") ||
                          String(a.id || "") === String(p.trigger_announcement_file || "")
                      );
                      const trigAnnLabel =
                        p.trigger_announcement_type === "tts"
                          ? "Başlatıcı: TTS"
                          : p.trigger_announcement_type === "recorded"
                          ? `Başlatıcı: ${matchedTrigAnn?.name || matchedTrigAnn?.title || p.trigger_announcement_file || "Anons"}`
                          : "";
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-xl font-mono text-xs font-black border ${lightBg} ${text} ${borderLight}`}>
                              {p.extension}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-extrabold text-slate-800 dark:text-white">{p.name}</div>
                            {p.description && <div className="text-[11px] text-slate-400 truncate max-w-[220px]">{p.description}</div>}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${lightBg} ${text} ${borderLight}`}>
                              {intCnt} Dahili • {gsmCnt} GSM
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold max-w-[220px] truncate" title={annLabel}>
                                <Volume2 size={11} className="shrink-0" />
                                <span className="truncate">{annLabel}</span>
                              </span>
                              {trigAnnLabel && (
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold max-w-[220px] truncate ${lightBg} ${text} ${borderLight}`} title={trigAnnLabel}>
                                  <PhoneCall size={9} className="shrink-0" />
                                  <span className="truncate">{trigAnnLabel}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              <Clock size={11} className="text-slate-400 shrink-0" />
                              {p.ring_timeout_sec}sn çal • {p.max_retries} tekrar ({p.retry_interval_sec}sn)
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-mono text-[11px] font-bold">
                              {Object.keys(p.dtmf_options || {}).join(", ") || "—"}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {p.pin_enabled && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800" title="PIN Korumalı">
                                  <Lock size={10} /> PIN
                                </span>
                              )}
                              {p.allowed_callers_enabled && (
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${lightBg} ${text} ${borderLight}`} title="Sadece yetkili numaralar arayabilir">
                                  <Shield size={10} /> Yetkili: {(p.allowed_callers || []).length}
                                </span>
                              )}
                              {p.double_trigger_guard_enabled !== false && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800" title="Aktif oturum kilidi ve çift tetikleme koruması açık">
                                  <Clock size={10} /> {Number(p.cooldown_sec ?? 60) > 0 ? `${p.cooldown_sec ?? 60}sn Kilit` : "Aktif Kilit"}
                                </span>
                              )}
                              {p.concurrency_limit_enabled && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                  <Layers size={10} /> Maks {p.max_concurrent_calls}
                                </span>
                              )}
                              {!p.pin_enabled && !p.allowed_callers_enabled && p.double_trigger_guard_enabled === false && !p.concurrency_limit_enabled && (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canWrite && (
                                <button
                                  type="button"
                                  disabled={triggerBusy}
                                  onClick={() => handleRequestTrigger(p)}
                                  title="Şimdi Tetikle"
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white ${bg} ${hover} transition cursor-pointer disabled:opacity-50`}
                                >
                                  <Play size={11} className="fill-current" />
                                  <span>Tetikle</span>
                                </button>
                              )}
                              {canWrite && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition cursor-pointer"
                                  title="Düzenle"
                                >
                                  <Edit2 size={14} />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(p)}
                                  className="h-8 w-8 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center transition cursor-pointer"
                                  title="Sil"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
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
      )}

      {/* ==================== ADD / EDIT PROFILE MODAL (LEFT-TABBED QUEUE STYLE) ==================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl h-[82vh] max-h-[760px] flex flex-col overflow-hidden">
            {/* Sticky Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl text-white ${bg}`}>
                  <BellRing size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-white">
                    {form.id ? "Acil Durum Bildirimini Düzenle" : "Yeni Acil Durum Bildirimi Ekle"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Dahili telefonlardan aranabilir veya Gelen Arama Kuralından (DID) doğrudan yönlendirilebilir.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{modalError}</span>
                </div>
                <button type="button" onClick={() => setModalError("")} className="p-0.5 hover:text-rose-900 cursor-pointer">
                  <X size={13} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="flex flex-col flex-1 overflow-hidden">
              {/* Split Body: Left Sidebar Tabs + Right Content */}
              <div className="flex flex-1 overflow-hidden">
                {/* Left Sidebar Navigation */}
                <div className="w-60 bg-slate-50/60 dark:bg-slate-950/30 border-r border-slate-100 dark:border-slate-800/70 p-4 shrink-0 overflow-y-auto">
                  <nav className="space-y-1">
                    {[
                      { id: "general", label: "Genel", icon: Settings },
                      {
                        id: "announcement",
                        label: "Anons & Tuşlama",
                        icon: Volume2,
                        badge: Object.keys(form.dtmf_options || {}).length
                      },
                      {
                        id: "targets",
                        label: "Aranacak Numaralar",
                        icon: Users,
                        badge: (form.targets || []).length
                      },
                      { id: "retry", label: "Tekrar Arama", icon: Clock },
                      {
                        id: "security",
                        label: "Güvenlik & Limit",
                        icon: Shield,
                        dot: Boolean(form.pin_enabled || form.concurrency_limit_enabled)
                      }
                    ].map((tabItem) => {
                      const Icon = tabItem.icon;
                      const isActive = modalTab === tabItem.id;
                      return (
                        <button
                          key={tabItem.id}
                          type="button"
                          onClick={() => setModalTab(tabItem.id)}
                          className={
                            "w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer " +
                            (isActive
                              ? `bg-white dark:bg-slate-800 ${text} shadow-sm border border-slate-200 dark:border-slate-700`
                              : "text-slate-500 hover:bg-white/60 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent")
                          }
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon size={15} className="shrink-0" />
                            <span className="truncate">{tabItem.label}</span>
                          </span>
                          {typeof tabItem.badge === "number" && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black shrink-0 ${
                                isActive
                                  ? `${lightBg} ${text}`
                                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-500"
                              }`}
                            >
                              {tabItem.badge}
                            </span>
                          )}
                          {tabItem.dot && (
                            <span className={`w-2 h-2 rounded-full ${bg} shrink-0`} />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {/* Right Content Pane */}
                <div className="flex-1 overflow-y-auto bg-white dark:bg-slate-900 p-6 space-y-5">
                  {/* TAB 1: GENERAL */}
                  {modalTab === "general" && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">Genel Bilgiler</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Bildirim numarası dahili telefonlardan aranır ve Gelen Arama Kuralından (DID) yönlendirilebilir.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        <div className="sm:col-span-4 flex flex-col gap-1.5">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Bildirim Numarası *</label>
                          <input
                            type="text"
                            required
                            value={form.extension}
                            onChange={(e) => setForm((p) => ({ ...p, extension: e.target.value.replace(/[^\d]/g, "") }))}
                            placeholder="Örn: 9000"
                            className={`px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                          />
                        </div>
                        <div className="sm:col-span-8 flex flex-col gap-1.5">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Bildirim Adı *</label>
                          <input
                            type="text"
                            required
                            value={form.name}
                            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                            placeholder="Örn: Yangın Tahliye / Nöbetçi Ekip"
                            className={`px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-extrabold uppercase text-slate-500">Açıklama (Opsiyonel)</label>
                        <input
                          type="text"
                          value={form.description || ""}
                          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                          placeholder="Örn: Fabrika gece vardiyası acil müdahale ekibini topluca arar"
                          className={`px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-extrabold uppercase text-slate-500">GSM Aramaları İçin Dış Hat (Trunk)</label>
                        <select
                          value={form.outbound_trunk_id}
                          onChange={(e) => setForm((p) => ({ ...p, outbound_trunk_id: e.target.value }))}
                          className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                        >
                          <option value="auto">Otomatik (Giden Arama Kuralı)</option>
                          {trunks.map((tr) => (
                            <option key={tr.id} value={String(tr.trunk_name || tr.name || tr.id)}>
                              {tr.name || tr.trunk_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ANNOUNCEMENT & DTMF */}
                  {modalTab === "announcement" && (
                    <div className="space-y-5">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">Okunacak Anons &amp; Tuşlama (DTMF)</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Çağrıyı açanlara dinletilecek anonsu ve toplanacak tuşlama seçeneklerini belirleyin. Tüm tuşlamalar otomatik olarak raporlanır.
                        </p>
                      </div>

                      {/* Announcement Source */}
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: "recorded", lbl: "Kayıtlı Anons Dosyası" },
                            { id: "tts", lbl: "Ses Sentezleme (TTS)" }
                          ].map((at) => (
                            <button
                              key={at.id}
                              type="button"
                              onClick={() => setForm((p) => ({ ...p, announcement_type: at.id }))}
                              className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                form.announcement_type === at.id
                                  ? `${lightBg} ${text} ${borderLight}`
                                  : "bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800"
                              }`}
                            >
                              {at.lbl}
                            </button>
                          ))}
                        </div>

                        {form.announcement_type === "recorded" ? (
                          <select
                            value={form.announcement_file}
                            onChange={(e) => setForm((p) => ({ ...p, announcement_file: e.target.value }))}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
                          >
                            <option value="">-- Anons Dosyası Seçin --</option>
                            {announcements.map((a) => (
                              <option key={a.id || a.filename} value={a.filename || a.id}>
                                {a.name || a.title || a.filename} ({a.filename || a.id})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <textarea
                            rows={3}
                            value={form.tts_text}
                            onChange={(e) => setForm((p) => ({ ...p, tts_text: e.target.value }))}
                            placeholder="Örn: Acil durum bildirimi! Onaylamak için 1'e, müsait değilseniz 2'ye, destek gerekiyorsa 3'e basınız."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-white focus:outline-none"
                          />
                        )}
                      </div>

                      {/* Repeat & Wait Timing */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Anons Tekrar Sayısı</label>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={form.announcement_repeat}
                            onChange={(e) => setForm((p) => ({ ...p, announcement_repeat: Math.max(1, Math.min(5, parseInt(e.target.value, 10) || 2)) }))}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-bold text-slate-800 dark:text-white"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tuşlama Bekleme Süresi (sn)</label>
                          <input
                            type="number"
                            min={3}
                            max={30}
                            value={form.dtmf_timeout_sec}
                            onChange={(e) => setForm((p) => ({ ...p, dtmf_timeout_sec: Math.max(3, Math.min(30, parseInt(e.target.value, 10) || 8)) }))}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-bold text-slate-800 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Caller / Trigger Confirmation Announcement */}
                      <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h5 className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                              <PhoneCall size={13} className={text} />
                              <span>Başlatıcıya (Arayana) Çalınacak Anons</span>
                            </h5>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Bildirim numarasını ({form.extension || "9000"}) telefon veya Web Phone&apos;dan tuşlayıp acil durumu başlatan kişiye dinletilecek onay anonsu.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: "none", lbl: "Yok (Çift Onay Tonu)" },
                            { id: "recorded", lbl: "Kayıtlı Anons" },
                            { id: "tts", lbl: "Ses Sentezleme (TTS)" }
                          ].map((tat) => (
                            <button
                              key={tat.id}
                              type="button"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  trigger_announcement_type: tat.id,
                                  trigger_announcement_file:
                                    tat.id === "recorded" && !p.trigger_announcement_file
                                      ? announcements[0]?.filename || announcements[0]?.id || ""
                                      : p.trigger_announcement_file
                                }))
                              }
                              className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                                (form.trigger_announcement_type || "none") === tat.id
                                  ? `${lightBg} ${text} ${borderLight}`
                                  : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                              }`}
                            >
                              {tat.lbl}
                            </button>
                          ))}
                        </div>

                        {form.trigger_announcement_type === "recorded" && (
                          <select
                            value={form.trigger_announcement_file || ""}
                            onChange={(e) => setForm((p) => ({ ...p, trigger_announcement_file: e.target.value }))}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                          >
                            <option value="">-- Başlatıcıya Çalınacak Anons Dosyası Seçin --</option>
                            {announcements.map((a) => (
                              <option key={a.id || a.filename} value={a.filename || a.id}>
                                {a.name || a.title || a.filename} ({a.filename || a.id})
                              </option>
                            ))}
                          </select>
                        )}

                        {form.trigger_announcement_type === "tts" && (
                          <textarea
                            rows={2}
                            value={form.trigger_tts_text || ""}
                            onChange={(e) => setForm((p) => ({ ...p, trigger_tts_text: e.target.value }))}
                            placeholder="Örn: Acil durum bildiriminiz başarıyla başlatılmıştır. Tanımlı tüm numaralar aranıyor."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none"
                          />
                        )}
                      </div>

                      {/* DTMF Options List (Editable Key + Label + Per-Key Confirmation & Action) */}
                      <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                            Tanımlı Tuş Seçenekleri, Onay Anonsu &amp; Aksiyonlar
                          </label>
                          <span className="text-[10px] font-mono font-bold text-slate-400">
                            {Object.keys(form.dtmf_options || {}).length} tuş aktif
                          </span>
                        </div>

                        <div className="space-y-2">
                          {Object.entries(form.dtmf_options || {}).length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400 italic">
                              Henüz tuş seçeneği tanımlanmadı. Aşağıdan ekleyebilirsiniz.
                            </div>
                          ) : (
                            Object.entries(form.dtmf_options || {}).map(([dk, dlbl]) => {
                              const isEditingRow = editingDtmfKey === dk;
                              const act = getDtmfAction(dk);
                              const chips = getDtmfActionSummary(dk);
                              const rowKeyChoices = ALL_DTMF_KEYS.filter(
                                (k) => k === dk || !Object.prototype.hasOwnProperty.call(form.dtmf_options || {}, k)
                              );
                              return (
                                <div
                                  key={dk}
                                  className={`rounded-2xl border transition-all ${
                                    isEditingRow
                                      ? `${borderLight} ${lightBg} shadow-sm`
                                      : "bg-slate-50/80 dark:bg-slate-950/50 border-slate-200/80 dark:border-slate-800"
                                  }`}
                                >
                                  {/* Row Summary Bar */}
                                  <div className="flex items-center justify-between gap-2.5 px-3 py-2.5">
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <span className={`w-7 h-7 rounded-lg font-mono text-xs font-black text-white flex items-center justify-center shrink-0 ${bg}`}>
                                        {dk}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                          {dlbl || `Tuş ${dk}`}
                                        </div>
                                        {chips.length > 0 && (
                                          <div className="flex flex-wrap items-center gap-1 mt-1">
                                            {chips.map((ch, idx) => (
                                              <span
                                                key={idx}
                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                                                  ch.kind === "confirm"
                                                    ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                    : `bg-white dark:bg-slate-900 ${text} ${borderLight}`
                                                }`}
                                              >
                                                {ch.kind === "confirm" ? <Volume2 size={10} /> : <PhoneCall size={10} />}
                                                <span>{ch.text}</span>
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        title={`Tuş ${dk} düzenle (numara, isim, onay anonsu ve aksiyon)`}
                                        onClick={() => setEditingDtmfKey(isEditingRow ? null : dk)}
                                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                                          isEditingRow
                                            ? `${bg} text-white shadow-sm`
                                            : "text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800"
                                        }`}
                                      >
                                        <Edit2 size={13} />
                                      </button>
                                      <button
                                        type="button"
                                        title={`Tuş ${dk} seçeneğini kaldır`}
                                        onClick={() => {
                                          if (editingDtmfKey === dk) setEditingDtmfKey(null);
                                          setForm((p) => {
                                            const nextOpts = { ...(p.dtmf_options || {}) };
                                            delete nextOpts[dk];
                                            const nextActs = { ...(p.dtmf_actions || {}) };
                                            delete nextActs[dk];
                                            return { ...p, dtmf_options: nextOpts, dtmf_actions: nextActs };
                                          });
                                        }}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Expanded Inline Editor */}
                                  {isEditingRow && (
                                    <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 rounded-b-2xl space-y-3">
                                      {/* Key Number + Key Label */}
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                        <div className="sm:col-span-3 flex flex-col gap-1">
                                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tuş Numarası</label>
                                          <select
                                            value={dk}
                                            onChange={(e) => remapDtmfKey(dk, e.target.value)}
                                            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-black text-slate-800 dark:text-white"
                                          >
                                            {rowKeyChoices.map((k) => (
                                              <option key={k} value={k}>Tuş {k}</option>
                                            ))}
                                          </select>
                                        </div>
                                        <div className="sm:col-span-9 flex flex-col gap-1">
                                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tuş İsmi / Rapor Anlamı</label>
                                          <input
                                            type="text"
                                            value={dlbl}
                                            onChange={(e) =>
                                              setForm((p) => ({
                                                ...p,
                                                dtmf_options: { ...(p.dtmf_options || {}), [dk]: e.target.value }
                                              }))
                                            }
                                            placeholder={`Tuş ${dk} anlamını yazın...`}
                                            className={`px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                                          />
                                        </div>
                                      </div>

                                      {/* Confirmation Announcement */}
                                      <div className="space-y-2 pt-1">
                                        <label className="text-[10px] font-extrabold uppercase text-slate-500 block">
                                          Tuşlama Sonrası Onay Anonsu
                                        </label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                          {[
                                            { id: "none", lbl: "Yok (Bip Sesi)" },
                                            { id: "recorded", lbl: "Kayıtlı Anons" },
                                            { id: "tts", lbl: "Ses Sentezleme (TTS)" }
                                          ].map((cm) => (
                                            <button
                                              key={cm.id}
                                              type="button"
                                              onClick={() => updateDtmfAction(dk, { confirm_type: cm.id })}
                                              className={`py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                                                act.confirm_type === cm.id
                                                  ? `${lightBg} ${text} ${borderLight}`
                                                  : "bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800"
                                              }`}
                                            >
                                              {cm.lbl}
                                            </button>
                                          ))}
                                        </div>

                                        {act.confirm_type === "recorded" && (
                                          <select
                                            value={act.confirm_file}
                                            onChange={(e) => updateDtmfAction(dk, { confirm_file: e.target.value })}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
                                          >
                                            <option value="">-- Onay Anonsu Seçin --</option>
                                            {announcements.map((a) => (
                                              <option key={a.id || a.filename} value={a.filename || a.id}>
                                                {a.name || a.title || a.filename} ({a.filename || a.id})
                                              </option>
                                            ))}
                                          </select>
                                        )}

                                        {act.confirm_type === "tts" && (
                                          <input
                                            type="text"
                                            value={act.confirm_text}
                                            onChange={(e) => updateDtmfAction(dk, { confirm_text: e.target.value })}
                                            placeholder="Örn: Onayınız kaydedildi, teşekkür ederiz."
                                            className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                                          />
                                        )}
                                      </div>

                                      {/* Post-DTMF Action */}
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                                        <div className="sm:col-span-5 flex flex-col gap-1">
                                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tuşlama Sonrası Aksiyon</label>
                                          <select
                                            value={act.action_type}
                                            onChange={(e) => updateDtmfAction(dk, { action_type: e.target.value, action_target: "" })}
                                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
                                          >
                                            <option value="hangup">Çağrıyı Kapat (Varsayılan)</option>
                                            <option value="extension">Dahiliye Bağla</option>
                                            <option value="queue">Kuyruğa Bağla</option>
                                            <option value="ring_group">Çalma Grubuna Bağla</option>
                                          </select>
                                        </div>

                                        {act.action_type !== "hangup" && (
                                          <div className="sm:col-span-7 flex flex-col gap-1">
                                            <label className="text-[10px] font-extrabold uppercase text-slate-500">
                                              {act.action_type === "extension"
                                                ? "Hedef Dahili"
                                                : act.action_type === "queue"
                                                ? "Hedef Kuyruk"
                                                : "Hedef Çalma Grubu"}
                                            </label>
                                            <select
                                              value={act.action_target}
                                              onChange={(e) => updateDtmfAction(dk, { action_target: e.target.value })}
                                              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
                                            >
                                              <option value="">-- Hedef Seçin --</option>
                                              {act.action_type === "extension" &&
                                                users.map((u) => (
                                                  <option key={u.extension} value={String(u.extension)}>
                                                    {u.extension} — {u.full_name || u.username || `Dahili ${u.extension}`}
                                                  </option>
                                                ))}
                                              {act.action_type === "queue" &&
                                                queues.map((q) => {
                                                  const qExt = String(q.extension || q.number || q.id || "");
                                                  return (
                                                    <option key={q.id || qExt} value={qExt}>
                                                      {qExt} — {q.name || `Kuyruk ${qExt}`}
                                                    </option>
                                                  );
                                                })}
                                              {act.action_type === "ring_group" &&
                                                ringGroups.map((rg) => {
                                                  const rgExt = String(rg.extension || rg.number || rg.id || "");
                                                  return (
                                                    <option key={rg.id || rgExt} value={rgExt}>
                                                      {rgExt} — {rg.name || `Çalma Grubu ${rgExt}`}
                                                    </option>
                                                  );
                                                })}
                                            </select>
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex justify-end pt-1">
                                        <button
                                          type="button"
                                          onClick={() => setEditingDtmfKey(null)}
                                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white ${bg} ${hover} transition cursor-pointer`}
                                        >
                                          <CheckCircle size={13} />
                                          <span>Tamam</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Add New Key (Only Unused Keys Shown) */}
                        {availableDtmfKeys.length > 0 && (
                          <div className="flex items-center gap-2 pt-1">
                            <select
                              value={effectiveNewDtmfKey}
                              onChange={(e) => setNewDtmfKey(e.target.value)}
                              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-bold text-slate-800 dark:text-white"
                            >
                              {availableDtmfKeys.map((k) => (
                                <option key={k} value={k}>Tuş {k}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={newDtmfLabel}
                              onChange={(e) => setNewDtmfLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddDtmfOption();
                                }
                              }}
                              placeholder="Tuş anlamı (örn: Güvenli Bölgedeyim)"
                              className={`flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                            />
                            <button
                              type="button"
                              onClick={handleAddDtmfOption}
                              disabled={!newDtmfLabel.trim()}
                              className={`px-3.5 py-2 rounded-xl text-xs font-bold text-white ${bg} ${hover} transition cursor-pointer disabled:opacity-40 shrink-0`}
                            >
                              Tuş Ekle
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 3: TARGETS (INTERNAL + CONTACTS GSM + MANUAL GSM) */}
                  {modalTab === "targets" && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">Aranacak Numaralar</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Dahili aboneler, Rehber GSM kayıtları veya manuel cep telefonları ekleyin.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const src = targetPickerTab === "internal" ? availableInternals : availableContacts;
                              src.forEach((item) => addTarget(item));
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-white ${bg} ${hover} cursor-pointer`}
                          >
                            <ChevronsRight size={13} /> Tümünü Ekle
                          </button>
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, targets: [] }))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <ChevronsLeft size={13} /> Tümünü Kaldır
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* Left: Available Internal / Contacts */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
                          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2 bg-slate-50 dark:bg-slate-950/50">
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setTargetPickerTab("internal")}
                                className={`py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                                  targetPickerTab === "internal" ? `${lightBg} ${text} ${borderLight}` : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                Dahililer ({availableInternals.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setTargetPickerTab("contacts")}
                                className={`py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                                  targetPickerTab === "contacts" ? `${lightBg} ${text} ${borderLight}` : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                Rehber GSM ({availableContacts.length})
                              </button>
                            </div>
                            <div className="relative">
                              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={targetSearch}
                                onChange={(e) => setTargetSearch(e.target.value)}
                                placeholder="İsim veya numara ara..."
                                className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                            {(targetPickerTab === "internal" ? availableInternals : availableContacts).length === 0 ? (
                              <div className="py-10 text-center text-xs text-slate-400 italic">Eklenecek kayıt bulunamadı</div>
                            ) : (
                              (targetPickerTab === "internal" ? availableInternals : availableContacts).map((item) => (
                                <button
                                  key={`${item.type}:${item.number}`}
                                  type="button"
                                  onClick={() => addTarget(item)}
                                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer"
                                >
                                  <div className="min-w-0 flex items-center gap-2">
                                    <span className="font-mono text-[11px] font-black text-slate-700 dark:text-slate-200 shrink-0">{item.number}</span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.name}</span>
                                  </div>
                                  <ArrowRight size={13} className={`shrink-0 ${text}`} />
                                </button>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Right: Selected Targets */}
                        <div className={`rounded-2xl border ${borderLight} bg-white dark:bg-slate-900 overflow-hidden flex flex-col`}>
                          <div className={`px-3.5 py-2.5 border-b ${borderLight} ${lightBg} flex items-center justify-between`}>
                            <span className={`text-[11px] font-extrabold uppercase ${lightText}`}>Aranacak Seçili Numaralar</span>
                            <span className={`px-2 py-0.5 rounded-lg font-mono text-[11px] font-black bg-white dark:bg-slate-900 ${text} border ${borderLight}`}>
                              {(form.targets || []).length}
                            </span>
                          </div>
                          <div className="h-[304px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 flex-1">
                            {(form.targets || []).length === 0 ? (
                              <div className="py-12 text-center text-xs text-slate-400 italic">Soldan dahili veya rehber GSM seçin</div>
                            ) : (
                              form.targets.map((t) => (
                                <button
                                  key={`${t.type}:${t.number}`}
                                  type="button"
                                  onClick={() => removeTarget(t.type, t.number)}
                                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer"
                                >
                                  <div className="min-w-0 flex items-center gap-1.5">
                                    <ArrowLeft size={12} className="text-slate-400 shrink-0" />
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                                      {t.type === "internal" ? "DAHİLİ" : "GSM"}
                                    </span>
                                    <span className={`font-mono text-[11px] font-black shrink-0 ${text}`}>{t.number}</span>
                                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate">{t.name}</span>
                                  </div>
                                  <X size={12} className="text-slate-400 shrink-0" />
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Manual GSM Quick Add */}
                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={manualGsmName}
                          onChange={(e) => setManualGsmName(e.target.value)}
                          placeholder="Manuel Kişi Adı"
                          className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <input
                          type="text"
                          value={manualGsmNum}
                          onChange={(e) => setManualGsmNum(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddManualGsm();
                            }
                          }}
                          placeholder="GSM Numarası (örn: 05321234567)"
                          className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddManualGsm}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold text-white ${bg} ${hover} cursor-pointer`}
                        >
                          GSM Ekle
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: RETRY POLICY */}
                  {modalTab === "retry" && (
                    <div className="space-y-5">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">Arama Süresi &amp; Tekrar Deneme Politikası</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Çağrıyı açmayan veya meşgul olan numaraların ne kadar süre çaldırılıp kaç kez tekrar aranacağını belirleyin.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Çaldırma Süresi (sn)</label>
                          <input
                            type="number"
                            min={10}
                            max={90}
                            value={form.ring_timeout_sec}
                            onChange={(e) => setForm((p) => ({ ...p, ring_timeout_sec: Math.max(10, parseInt(e.target.value, 10) || 30) }))}
                            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-bold text-slate-800 dark:text-white"
                          />
                          <span className="text-[10px] text-slate-400">Her denemede telefonun çalma süresi</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tekrar Arama Adedi</label>
                          <input
                            type="number"
                            min={0}
                            max={10}
                            value={form.max_retries}
                            onChange={(e) => setForm((p) => ({ ...p, max_retries: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-bold text-slate-800 dark:text-white"
                          />
                          <span className="text-[10px] text-slate-400">0 = tekrar arama yapılmaz</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">Tekrar Aralığı (sn)</label>
                          <input
                            type="number"
                            min={10}
                            max={600}
                            value={form.retry_interval_sec}
                            onChange={(e) => setForm((p) => ({ ...p, retry_interval_sec: Math.max(10, parseInt(e.target.value, 10) || 45) }))}
                            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-bold text-slate-800 dark:text-white"
                          />
                          <span className="text-[10px] text-slate-400">İki deneme arası bekleme süresi</span>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                        <label className="flex items-center justify-between gap-3 cursor-pointer">
                          <div>
                            <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                              Tuşlama Yapmadan Kapatanları da Tekrar Ara
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Çağrıyı açıp herhangi bir tuşa basmadan kapatan kullanıcılar tekrar deneme kuyruğuna alınır.
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={form.retry_on_no_dtmf}
                            onClick={() => setForm((p) => ({ ...p, retry_on_no_dtmf: !p.retry_on_no_dtmf }))}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${form.retry_on_no_dtmf ? bg : "bg-slate-300 dark:bg-slate-700"}`}
                          >
                            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.retry_on_no_dtmf ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                          </button>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: SECURITY (PIN) & CONCURRENCY LIMIT */}
                  {modalTab === "security" && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">Güvenlik &amp; Eşzamanlı Kanal Limiti</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Yanlışlıkla tetiklemeyi önlemek için PIN koruması ve dış hat kapasitesini yönetmek için eşzamanlı kanal limiti ayarlayın.
                        </p>
                      </div>

                      {/* PIN Protection */}
                      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                              <Lock size={15} />
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-slate-800 dark:text-white">PIN Koruması</div>
                              <div className="text-[11px] text-slate-400">
                                Aktifken bildirim numarası arandığında veya webden tetiklendiğinde PIN doğrulaması istenir.
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={form.pin_enabled}
                            onClick={() => setForm((p) => ({ ...p, pin_enabled: !p.pin_enabled }))}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${form.pin_enabled ? bg : "bg-slate-300 dark:bg-slate-700"}`}
                          >
                            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.pin_enabled ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                          </button>
                        </div>
                        {form.pin_enabled && (
                          <div className="pt-1">
                            <label className="text-[10px] font-extrabold uppercase text-slate-500 block mb-1">Sayısal PIN Kodu</label>
                            <input
                              type="text"
                              value={form.pin_code}
                              onChange={(e) => setForm((p) => ({ ...p, pin_code: e.target.value.replace(/[^\d]/g, "").slice(0, 10) }))}
                              placeholder="Örn: 1905"
                              className={`w-full sm:w-64 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                            />
                          </div>
                        )}
                      </div>

                      {/* Allowed Callers Whitelist (ACL) */}
                      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                              <Shield size={15} />
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                                Yetkili Arayan Kısıtlaması (Whitelist)
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Açıkken yalnızca aşağıdaki dahili ve dış numaralar bu acil durum numarasını ({form.extension || "9000"}) tetikleyebilir; diğer tüm aramalar yetkisiz anonsuyla reddedilir.
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(form.allowed_callers_enabled)}
                            onClick={() => setForm((p) => ({ ...p, allowed_callers_enabled: !p.allowed_callers_enabled }))}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${form.allowed_callers_enabled ? bg : "bg-slate-300 dark:bg-slate-700"}`}
                          >
                            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.allowed_callers_enabled ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                          </button>
                        </div>

                        {form.allowed_callers_enabled && (
                          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                            {/* Selected Authorized Callers Chips */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                                  Yetkili Numaralar ({(form.allowed_callers || []).length})
                                </span>
                                {(form.allowed_callers || []).length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, allowed_callers: [] }))}
                                    className="text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                  >
                                    Tümünü Temizle
                                  </button>
                                )}
                              </div>
                              {(form.allowed_callers || []).length === 0 ? (
                                <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-[11px] text-slate-400 italic">
                                  Henüz yetkili numara eklenmedi. Aşağıdan dahili, rehber veya manuel dış numara ekleyin.
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                  {(form.allowed_callers || []).map((ac) => (
                                    <span
                                      key={`${ac.type}:${ac.number}`}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                        ac.type === "internal"
                                          ? `${lightBg} ${text} ${borderLight}`
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                                      }`}
                                    >
                                      {ac.type === "internal" ? <PhoneIncoming size={10} /> : <Smartphone size={10} />}
                                      <span className="font-mono font-black">{ac.number}</span>
                                      {ac.name && ac.name !== ac.number && (
                                        <span className="opacity-80 truncate max-w-[110px]">({ac.name})</span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => removeAllowedCaller(ac.type, ac.number)}
                                        className="ml-0.5 hover:text-rose-600 cursor-pointer"
                                        title="Yetkili listeden çıkar"
                                      >
                                        <X size={11} />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Picker Tabs: Internal vs External/Contacts */}
                            <div className="grid grid-cols-2 gap-2">
                              {[
                                { id: "internal", lbl: `Dahili Aboneler (${availableAllowedInternals.length})` },
                                { id: "contacts", lbl: `Dış Numaralar / Rehber (${availableAllowedContacts.length})` }
                              ].map((pt) => (
                                <button
                                  key={pt.id}
                                  type="button"
                                  onClick={() => {
                                    setAllowedPickerTab(pt.id);
                                    setAllowedSearch("");
                                  }}
                                  className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                                    allowedPickerTab === pt.id
                                      ? `${lightBg} ${text} ${borderLight}`
                                      : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                                  }`}
                                >
                                  {pt.lbl}
                                </button>
                              ))}
                            </div>

                            {/* Search Input */}
                            <div className="relative">
                              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={allowedSearch}
                                onChange={(e) => setAllowedSearch(e.target.value)}
                                placeholder={allowedPickerTab === "internal" ? "Dahili veya isim ara..." : "Rehberde isim veya numara ara..."}
                                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none"
                              />
                            </div>

                            {/* Selectable List */}
                            <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                              {(allowedPickerTab === "internal" ? availableAllowedInternals : availableAllowedContacts).length === 0 ? (
                                <div className="p-3 text-center text-[11px] text-slate-400 italic">
                                  Eklenecek kayıt bulunamadı.
                                </div>
                              ) : (
                                (allowedPickerTab === "internal" ? availableAllowedInternals : availableAllowedContacts).map((item) => (
                                  <button
                                    key={`${item.type}:${item.number}`}
                                    type="button"
                                    onClick={() => addAllowedCaller(item)}
                                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition cursor-pointer"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{item.name}</div>
                                      <div className="text-[10px] font-mono text-slate-500">{item.number}</div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border shrink-0 ${lightBg} ${text} ${borderLight}`}>
                                      + Ekle
                                    </span>
                                  </button>
                                ))
                              )}
                            </div>

                            {/* Manual External / Internal Number Entry */}
                            <div className="pt-1 space-y-1.5">
                              <label className="text-[10px] font-extrabold uppercase text-slate-500 block">
                                Manuel Dış / GSM Numarası Ekle
                              </label>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={manualAllowedName}
                                  onChange={(e) => setManualAllowedName(e.target.value)}
                                  placeholder="Yetkili Adı (opsiyonel)"
                                  className="sm:w-44 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={manualAllowedNum}
                                  onChange={(e) => setManualAllowedNum(e.target.value.replace(/[^\d+\s-]/g, ""))}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleAddManualAllowedCaller();
                                    }
                                  }}
                                  placeholder="Örn: 05321234567 veya 0212..."
                                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={handleAddManualAllowedCaller}
                                  title="Yetkili Numara Ekle"
                                  className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 self-center transition cursor-pointer"
                                >
                                  <Plus size={16} />
                                </button>
                              </div>
                              <p className="text-[10px] text-slate-400">
                                Dış numaralarda <code className="font-mono">+90</code>, <code className="font-mono">90</code> ve <code className="font-mono">0</code> önekleri otomatik normalize edilir (son 10 hane eşleşmesi). Yetkisiz tüm girişimler Sistem Günlükleri&apos;ne kaydedilir.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Double-Trigger Guard (Active Session Lock & Cooldown) */}
                      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                              <Clock size={15} />
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                                Çift Tetikleme Koruması (Aktif Oturum Kilidi)
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Bu bildirim halihazırda devam ederken veya bekleme süresi dolmadan ikinci kez tetiklenirse mükerrer arama gönderilmez; arayana bilgi anonsu çalınır.
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={form.double_trigger_guard_enabled !== false}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                double_trigger_guard_enabled: p.double_trigger_guard_enabled === false ? true : false
                              }))
                            }
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${form.double_trigger_guard_enabled !== false ? bg : "bg-slate-300 dark:bg-slate-700"}`}
                          >
                            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.double_trigger_guard_enabled !== false ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                          </button>
                        </div>

                        {form.double_trigger_guard_enabled !== false && (
                          <div className="pt-1 space-y-1.5">
                            <label className="text-[10px] font-extrabold uppercase text-slate-500 block">
                              Tekrar Tetikleme Bekleme Süresi (Cooldown)
                            </label>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <input
                                type="number"
                                min={0}
                                max={3600}
                                value={form.cooldown_sec ?? 60}
                                onChange={(e) =>
                                  setForm((p) => ({
                                    ...p,
                                    cooldown_sec: Math.max(0, Math.min(3600, parseInt(e.target.value, 10) || 0))
                                  }))
                                }
                                className={`w-28 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                              />
                              <span className="text-xs font-semibold text-slate-500">
                                saniye (0 = sadece oturum aktifken engelle)
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400">
                              Oturum manuel olarak &quot;Durdur&quot; ile sonlandırılırsa bekleme süresi sıfırlanır ve anında yeniden başlatılabilir.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Concurrency Limit */}
                      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                              <Layers size={15} />
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-slate-800 dark:text-white">Eşzamanlı Arama Limiti</div>
                              <div className="text-[11px] text-slate-400">
                                Açıkken en fazla belirtilen sayıda numara aynı anda aranır; çağrıyı tamamlayan kanal anında sıradaki numarayı arar.
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={form.concurrency_limit_enabled}
                            onClick={() => setForm((p) => ({ ...p, concurrency_limit_enabled: !p.concurrency_limit_enabled }))}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${form.concurrency_limit_enabled ? bg : "bg-slate-300 dark:bg-slate-700"}`}
                          >
                            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.concurrency_limit_enabled ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                          </button>
                        </div>
                        {form.concurrency_limit_enabled && (
                          <div className="flex items-center gap-2.5 pt-1">
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={form.max_concurrent_calls}
                              onChange={(e) => setForm((p) => ({ ...p, max_concurrent_calls: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                              className={`w-28 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                            />
                            <span className="text-xs font-semibold text-slate-500">numarayı aynı anda ara</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex items-center justify-between gap-3 shrink-0">
                <div className="text-[11px] text-slate-500 font-medium hidden sm:flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-lg font-mono font-black border ${lightBg} ${text} ${borderLight}`}>
                    {form.extension || "---"}
                  </span>
                  <span>{(form.targets || []).length} hedef</span>
                  <span>•</span>
                  <span>{Object.keys(form.dtmf_options || {}).length} tuş</span>
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} shadow-sm cursor-pointer disabled:opacity-50`}
                  >
                    <Save size={14} />
                    <span>{saving ? "Kaydediliyor..." : "Kaydet"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PIN Prompt Modal for Manual Trigger */}
      {pinModalProfile && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                <Lock size={18} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-800 dark:text-white">PIN Doğrulaması</h3>
                <p className="text-[11px] text-slate-500">[{pinModalProfile.extension}] {pinModalProfile.name}</p>
              </div>
            </div>
            <input
              type="password"
              autoFocus
              value={pinInputVal}
              onChange={(e) => setPinInputVal(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="PIN kodunu giriniz..."
              className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-black tracking-widest text-center focus:outline-none focus:ring-2 ${ring}`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinModalProfile(null)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={triggerBusy || !pinInputVal}
                onClick={() => executeTrigger(pinModalProfile, pinInputVal)}
                className={`px-4 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} cursor-pointer disabled:opacity-40`}
              >
                Onayla &amp; Başlat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Acil Durum Bildirimini Sil"
        message={deleteTarget ? `"${deleteTarget.name}" (${deleteTarget.extension}) bildirim profilini silmek istediğinize emin misiniz?` : ""}
      />
    </div>
  );
}
