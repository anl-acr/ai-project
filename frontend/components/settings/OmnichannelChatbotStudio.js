import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Bot,
  Plus,
  Sparkles,
  Trash2,
  Save,
  Send,
  RotateCcw,
  Check,
  Copy,
  Globe,
  MessageSquare,
  ListOrdered,
  FileText,
  ShieldCheck,
  GitBranch,
  Webhook,
  Headphones,
  Star,
  CheckCircle2,
  X,
  AlertTriangle,
  Sliders,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Code2,
  LayoutTemplate,
  Mail,
  Send as TelegramIcon,
  Instagram,
  Facebook,
  PhoneCall,
  Activity,
  Users,
  Wand2,
  Play,
  Layers,
  Power,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { tenantFetch, getApiBaseUrl } from "../../utils/apiHost";
import { AnimatedNumber } from "../../utils/uiMotion";

const NODE_TYPE_META = {
  greeting: { label: "Karşılama Mesajı", icon: MessageSquare, color: "text-emerald-600 dark:text-emerald-400", bgCls: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60" },
  menu: { label: "Buton / Liste Menüsü", icon: ListOrdered, color: "text-indigo-600 dark:text-indigo-400", bgCls: "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/60" },
  ai_rag: { label: "AI & Bilgi Bankası (RAG)", icon: Sparkles, color: "text-violet-600 dark:text-violet-400", bgCls: "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800/60" },
  kvkk: { label: "KVKK / Açık Rıza Onayı", icon: ShieldCheck, color: "text-amber-600 dark:text-amber-400", bgCls: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60" },
  collect_input: { label: "Form / Veri Toplama", icon: FileText, color: "text-sky-600 dark:text-sky-400", bgCls: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60" },
  condition: { label: "Koşullu Dallanma", icon: GitBranch, color: "text-orange-600 dark:text-orange-400", bgCls: "bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60" },
  webhook: { label: "API / ERP Sorgusu", icon: Webhook, color: "text-cyan-600 dark:text-cyan-400", bgCls: "bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-800/60" },
  message: { label: "Bilgi / Medya Mesajı", icon: MessageSquare, color: "text-slate-600 dark:text-slate-300", bgCls: "bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700" },
  transfer: { label: "Canlı Temsilci Aktarımı", icon: Headphones, color: "text-rose-600 dark:text-rose-400", bgCls: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60" },
  csat: { label: "Memnuniyet Anketi (CSAT)", icon: Star, color: "text-yellow-600 dark:text-yellow-400", bgCls: "bg-yellow-50 dark:bg-yellow-950/40 border-yellow-200 dark:border-yellow-800/60" },
  end: { label: "Sohbeti Kapat", icon: CheckCircle2, color: "text-teal-600 dark:text-teal-400", bgCls: "bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800/60" },
};

const CHANNEL_OPTIONS = [
  { id: "whatsapp", label: "WhatsApp", desc: "Etkileşimli butonlar & Cloud API", icon: PhoneCall, badgeCls: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40" },
  { id: "webchat", label: "Web Sitesi Widget", desc: "Sitenize 1 satır kodla eklenir", icon: Globe, badgeCls: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40" },
  { id: "instagram", label: "Instagram DM", desc: "Meta Direct otomatik yanıt", icon: Instagram, badgeCls: "text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/40" },
  { id: "telegram", label: "Telegram Bot", desc: "Hızlı menü & komut desteği", icon: TelegramIcon, badgeCls: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40" },
  { id: "facebook", label: "Facebook Messenger", desc: "Sayfa mesajları otomasyonu", icon: Facebook, badgeCls: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40" },
  { id: "email", label: "E-Posta", desc: "Otomatik AI & bilgi yanıtı", icon: Mail, badgeCls: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40" },
];

const AI_PRESETS = [
  "Klinik için WhatsApp ve web sitesi randevu botu oluştur; KVKK onayı alsın, ad-telefon toplayıp rehbere kaydetsin, fiyat sorularını bilgi bankasından yanıtlasın ve isterse canlı temsilciye aktarsın.",
  "E-ticaret mağazası için sipariş takip, kargo bilgisi ve iade asistanı kur; sipariş numarası sorsun, ürün sorularını AI ile yanıtlasın.",
  "B2B yazılım firması için web sitesi satış ve demo talep botu yap; ad, telefon, e-posta toplayıp CRM'e kaydetsin ve satış ekibine aktarsın.",
  "7/24 teknik destek botu oluştur; mesai saatini kontrol etsin, önce AI ile çözüm önersin, çözülmezse arıza kaydı alıp destek kuyruğuna yönlendirsin.",
];

const WIDGET_COLOR_SWATCHES = ["#4f46e5", "#0ea5e9", "#10b981", "#e11d48", "#f59e0b", "#7c3aed", "#0f172a"];

function makeDefaultNode(type) {
  const id = `n_${type}_${Math.random().toString(36).slice(2, 7)}`;
  switch (type) {
    case "greeting":
      return { id, type, title: "Karşılama Mesajı", text: "Merhaba! 👋 Size nasıl yardımcı olabilirim?", next_node_id: "" };
    case "menu":
      return {
        id,
        type,
        title: "Etkileşimli Menü",
        prompt: "Lütfen işlem yapmak istediğiniz konuyu seçin:",
        options: [
          { id: `o_${Math.random().toString(36).slice(2, 6)}`, label: "Bilgi Al", value: "bilgi", keywords: ["bilgi", "fiyat"], next_node_id: "" },
          { id: `o_${Math.random().toString(36).slice(2, 6)}`, label: "Canlı Temsilci", value: "temsilci", keywords: ["temsilci", "canlı"], next_node_id: "" },
        ],
      };
    case "ai_rag":
      return {
        id,
        type,
        title: "AI & Bilgi Bankası Yanıtı",
        system_prompt: "Şirket bilgi bankasındaki bilgileri kullanarak müşteriye net, kibar ve Türkçe yanıt ver.",
        use_rag: true,
        handoff_keywords: ["temsilci", "canlı destek", "şikayet"],
        next_node_id: "",
      };
    case "kvkk":
      return {
        id,
        type,
        title: "KVKK Onayı",
        prompt: "Kişisel verilerinizin KVKK kapsamında işlenmesine onay veriyor musunuz?",
        approve_label: "Evet, Onaylıyorum",
        decline_label: "Hayır, Vazgeç",
        on_approve_node_id: "",
        on_decline_node_id: "",
      };
    case "collect_input":
      return {
        id,
        type,
        title: "Form Verisi Al",
        prompt: "Adınızı ve soyadınızı yazar mısınız?",
        field_key: "full_name",
        validation: "text",
        save_to_crm: true,
        next_node_id: "",
      };
    case "condition":
      return {
        id,
        type,
        title: "Koşullu Dallanma",
        condition_type: "work_hours",
        condition_value: "open",
        true_node_id: "",
        false_node_id: "",
      };
    case "webhook":
      return {
        id,
        type,
        title: "Harici API / ERP Sorgu",
        method: "GET",
        url: "https://api.ornek.com/siparis/{{order_no}}",
        body_template: "",
        response_var: "api_result",
        success_text: "Sorgu sonucu: {{api_result}}",
        fail_text: "Şu an dış servise ulaşılamadı, temsilcimiz yardımcı olacaktır.",
        next_node_id: "",
      };
    case "transfer":
      return {
        id,
        type,
        title: "Canlı Temsilci Aktarımı",
        target_queue: "Müşteri Hizmetleri",
        transfer_message: "Sizi hemen müsait bir müşteri temsilcimize aktarıyorum, lütfen bekleyin. 🎧",
        include_ai_summary: true,
      };
    case "csat":
      return {
        id,
        type,
        title: "Memnuniyet Anketi (CSAT)",
        prompt: "Aldığınız dijital asistan hizmetini 1-5 arasında puanlar mısınız?",
        thank_you_message: "Değerli puanınız için çok teşekkür ederiz! 🌟",
      };
    case "end":
      return { id, type, title: "Sohbet Sonu", text: "Görüşmemiz tamamlandı. İyi günler dileriz!" };
    default:
      return { id, type: "message", title: "Bilgi Mesajı", text: "Mesaj içeriğini buraya yazın.", next_node_id: "" };
  }
}

export default function OmnichannelChatbotStudio({
  backendHost = "localhost:8000",
  userPermissions = ["*"],
  onNavigate,
}) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();

  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.includes("*") ||
    userPermissions.includes("omnichannel_chatbot:write");
  const canDelete =
    !Array.isArray(userPermissions) ||
    userPermissions.includes("*") ||
    userPermissions.includes("omnichannel_chatbot:delete");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [chatbots, setChatbots] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [analytics, setAnalytics] = useState({
    total_bots: 0,
    active_bots: 0,
    total_sessions: 0,
    bot_resolved: 0,
    handed_off: 0,
    containment_rate: 0,
    forms_collected: 0,
    avg_csat: 0,
  });
  const [aiAgents, setAiAgents] = useState([]);
  const [queues, setQueues] = useState([]);
  const [waAccounts, setWaAccounts] = useState([]);

  const [selectedBotId, setSelectedBotId] = useState(null);
  const [draftBot, setDraftBot] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [studioTab, setStudioTab] = useState("flow"); // "flow" | "channels" | "settings"
  const [dirty, setDirty] = useState(false);

  // Modals
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showAiGenModal, setShowAiGenModal] = useState(false);
  const [aiPromptText, setAiPromptText] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [showAddNodeMenu, setShowAddNodeMenu] = useState(false);
  const [deleteTargetBot, setDeleteTargetBot] = useState(null);

  // Toast feedback
  const [toast, setToast] = useState(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  // Live Simulator State
  const [simChannel, setSimChannel] = useState("webchat");
  const [simSessionId, setSimSessionId] = useState(() => `sim-${Date.now()}`);
  const [simMessages, setSimMessages] = useState([]);
  const [simInput, setSimInput] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [simTrace, setSimTrace] = useState([]);
  const [simVars, setSimVars] = useState({});
  const [simStatus, setSimStatus] = useState("bot"); // "bot" | "transferred" | "closed"
  const simScrollRef = useRef(null);

  const showToast = useCallback((type, msg) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3600);
  }, []);

  const apiBase = useMemo(() => {
    if (typeof window === "undefined") return `http://${backendHost}`;
    return getApiBaseUrl() || `${window.location.protocol}//${backendHost}`;
  }, [backendHost]);

  const publicOrigin = useMemo(() => {
    if (typeof window === "undefined") return `https://${backendHost}`;
    return window.location.origin;
  }, [backendHost]);

  const fetchAll = useCallback(
    async (preserveSelectionId = null) => {
      try {
        const [cbRes, agRes, qRes, chRes] = await Promise.all([
          tenantFetch(`${apiBase}/api/omnichannel/chatbots`).catch(() => null),
          tenantFetch(`${apiBase}/api/settings/ai-agents`).catch(() => null),
          tenantFetch(`${apiBase}/api/settings/queues`).catch(() => null),
          tenantFetch(`${apiBase}/api/settings/channels`).catch(() => null),
        ]);

        if (cbRes && cbRes.ok) {
          const data = await cbRes.json();
          const list = Array.isArray(data?.chatbots) ? data.chatbots : [];
          setChatbots(list);
          setTemplates(Array.isArray(data?.templates) ? data.templates : []);
          if (data?.analytics) setAnalytics(data.analytics);

          const targetId = preserveSelectionId || selectedBotId || (list[0]?.id ?? null);
          const found = list.find((b) => b.id === targetId) || list[0] || null;
          setSelectedBotId(found?.id || null);
          setDraftBot(found ? JSON.parse(JSON.stringify(found)) : null);
          setSelectedNodeId(found?.nodes?.[0]?.id || null);
          setDirty(false);
        }
        if (agRes && agRes.ok) {
          const d = await agRes.json();
          setAiAgents(Array.isArray(d) ? d : Array.isArray(d?.ai_agents) ? d.ai_agents : []);
        }
        if (qRes && qRes.ok) {
          const d = await qRes.json();
          setQueues(Array.isArray(d) ? d : Array.isArray(d?.queues) ? d.queues : []);
        }
        if (chRes && chRes.ok) {
          const d = await chRes.json();
          setWaAccounts(Array.isArray(d?.whatsapp_accounts) ? d.whatsapp_accounts : []);
        }
      } catch (err) {
        console.error("Chatbot Studio yükleme hatası:", err);
      } finally {
        setLoading(false);
      }
    },
    [apiBase, selectedBotId]
  );

  useEffect(() => {
    fetchAll();
  }, []);

  useEffect(() => {
    if (simScrollRef.current) {
      simScrollRef.current.scrollTop = simScrollRef.current.scrollHeight;
    }
  }, [simMessages, simBusy]);

  const handleSelectBot = (bot) => {
    setSelectedBotId(bot.id);
    setDraftBot(JSON.parse(JSON.stringify(bot)));
    setSelectedNodeId(bot.nodes?.[0]?.id || null);
    setDirty(false);
    // Reset simulator for newly selected bot
    setSimMessages([]);
    setSimTrace([]);
    setSimVars({});
    setSimStatus("bot");
    setSimSessionId(`sim-${bot.id}-${Date.now()}`);
  };

  const updateDraft = (updater) => {
    setDraftBot((prev) => {
      if (!prev) return prev;
      const next = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
      return next;
    });
    setDirty(true);
  };

  const handleCreateFromTemplate = async (templateId, customName = "") => {
    if (!canWrite) return;
    setSaving(true);
    try {
      const res = await tenantFetch(`${apiBase}/api/omnichannel/chatbots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: templateId, name: customName || undefined }),
      });
      if (res.ok) {
        const d = await res.json();
        setShowTemplatesModal(false);
        showToast("success", `"${d.chatbot?.name}" oluşturuldu ve canlı test için hazır!`);
        await fetchAll(d.chatbot?.id);
        if (d.chatbot?.id) {
          setTimeout(() => runSimulationTurn(d.chatbot.id, "Merhaba", null, true), 250);
        }
      } else {
        showToast("error", "Chatbot oluşturulamadı.");
      }
    } catch {
      showToast("error", "Bağlantı hatası oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateWithAI = async () => {
    if (!canWrite || !aiPromptText.trim()) return;
    setAiGenerating(true);
    try {
      const res = await tenantFetch(`${apiBase}/api/omnichannel/chatbots/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPromptText.trim(), auto_save: true }),
      });
      if (res.ok) {
        const d = await res.json();
        setShowAiGenModal(false);
        setAiPromptText("");
        showToast("success", `AI Chatbot "${d.chatbot?.name}" otomatik oluşturuldu!`);
        await fetchAll(d.chatbot?.id);
        if (d.chatbot?.id) {
          setTimeout(() => runSimulationTurn(d.chatbot.id, "Merhaba", null, true), 250);
        }
      } else {
        const e = await res.json().catch(() => ({}));
        showToast("error", e.detail || "AI chatbot oluşturulamadı.");
      }
    } catch {
      showToast("error", "Sunucu hatası oluştu.");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!canWrite || !draftBot) return;
    setSaving(true);
    try {
      const res = await tenantFetch(`${apiBase}/api/omnichannel/chatbots/${draftBot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftBot),
      });
      if (res.ok) {
        const d = await res.json();
        setChatbots((prev) => prev.map((b) => (b.id === draftBot.id ? d.chatbot : b)));
        setDraftBot(JSON.parse(JSON.stringify(d.chatbot)));
        setDirty(false);
        showToast("success", "Chatbot akışı ve ayarları kaydedildi.");
      } else {
        showToast("error", "Kaydetme başarısız oldu.");
      }
    } catch {
      showToast("error", "Kaydetme sırasında hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canDelete || !deleteTargetBot) return;
    setSaving(true);
    try {
      const res = await tenantFetch(`${apiBase}/api/omnichannel/chatbots/${deleteTargetBot.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const deletedId = deleteTargetBot.id;
        setDeleteTargetBot(null);
        showToast("success", "Chatbot silindi.");
        await fetchAll(selectedBotId === deletedId ? null : selectedBotId);
      } else {
        showToast("error", "Silme işlemi başarısız oldu.");
      }
    } catch {
      showToast("error", "Sunucu hatası oluştu.");
    } finally {
      setSaving(false);
    }
  };

  // Node Editor Helpers
  const handleAddNode = (type) => {
    if (!canWrite || !draftBot) return;
    const newNode = makeDefaultNode(type);
    updateDraft((prev) => {
      const nodes = [...(prev.nodes || [])];
      if (nodes.length > 0 && !nodes[nodes.length - 1].next_node_id && ["greeting", "message", "collect_input", "webhook"].includes(nodes[nodes.length - 1].type)) {
        nodes[nodes.length - 1] = { ...nodes[nodes.length - 1], next_node_id: newNode.id };
      }
      nodes.push(newNode);
      return { ...prev, nodes };
    });
    setSelectedNodeId(newNode.id);
    setShowAddNodeMenu(false);
  };

  const handleUpdateNode = (nodeId, patch) => {
    if (!canWrite) return;
    updateDraft((prev) => ({
      ...prev,
      nodes: (prev.nodes || []).map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
    }));
  };

  const handleDeleteNode = (nodeId) => {
    if (!canWrite) return;
    updateDraft((prev) => {
      const filtered = (prev.nodes || []).filter((n) => n.id !== nodeId);
      return { ...prev, nodes: filtered };
    });
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  };

  const handleMoveNode = (idx, delta) => {
    if (!canWrite || !draftBot) return;
    const target = idx + delta;
    const list = [...(draftBot.nodes || [])];
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(target, 0, moved);
    updateDraft((prev) => ({ ...prev, nodes: list }));
  };

  // Simulator Execution
  const runSimulationTurn = async (botIdOverride, textVal, buttonVal = null, isReset = false) => {
    const targetBotId = botIdOverride || draftBot?.id;
    if (!targetBotId) return;

    // Auto-save unsaved edits before simulating so user always tests their latest changes!
    if (dirty && draftBot && !botIdOverride) {
      await handleSaveDraft();
    }

    const activeSimId = isReset ? `sim-${targetBotId}-${Date.now()}` : simSessionId;
    if (isReset) {
      setSimSessionId(activeSimId);
      setSimMessages([]);
      setSimTrace([]);
      setSimVars({});
      setSimStatus("bot");
    } else if (textVal) {
      setSimMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, sender: "user", text: textVal, time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) },
      ]);
    }

    setSimBusy(true);
    try {
      const hist = simMessages.slice(-8).map((m) => `${m.sender === "user" ? "Müşteri" : "Bot"}: ${m.text}`);
      const res = await tenantFetch(`${apiBase}/api/omnichannel/chatbots/${targetBotId}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: activeSimId,
          message: textVal || "Merhaba",
          button_value: buttonVal,
          channel: simChannel,
          reset: isReset,
          history: hist,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.reply_text) {
          setSimMessages((prev) => [
            ...prev,
            {
              id: `b-${Date.now()}`,
              sender: "bot",
              text: d.reply_text,
              buttons: Array.isArray(d.buttons) ? d.buttons : [],
              action: d.action,
              targetQueue: d.target_queue,
              time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
        }
        if (Array.isArray(d.trace)) {
          setSimTrace((prev) => [...prev.slice(-10), ...d.trace]);
        }
        if (d.collected_variables && typeof d.collected_variables === "object") {
          setSimVars(d.collected_variables);
        }
        if (d.action === "transfer") setSimStatus("transferred");
        else if (d.action === "close") setSimStatus("closed");
      } else {
        showToast("error", "Test simülatörü yanıt veremedi.");
      }
    } catch {
      showToast("error", "Simülasyon bağlantı hatası.");
    } finally {
      setSimBusy(false);
    }
  };

  const handleSendSimInput = (e) => {
    e.preventDefault();
    const val = simInput.trim();
    if (!val || simBusy) return;
    setSimInput("");
    runSimulationTurn(null, val, null, simMessages.length === 0);
  };

  const selectedNode = useMemo(() => {
    if (!draftBot?.nodes?.length) return null;
    return draftBot.nodes.find((n) => n.id === selectedNodeId) || draftBot.nodes[0];
  }, [draftBot, selectedNodeId]);

  const embedCode = useMemo(() => {
    if (!draftBot) return "";
    const tid = draftBot.tenant_id || "tenant-default";
    return `<script src="${publicOrigin}/sdk/nornia-chatbot.js" data-bot="${draftBot.id}" data-tenant="${tid}" async></script>`;
  }, [draftBot, publicOrigin]);

  const handleCopyEmbed = () => {
    if (!embedCode) return;
    navigator.clipboard?.writeText(embedCode).catch(() => {});
    setCopiedEmbed(true);
    setTimeout(() => setCopiedEmbed(false), 2000);
  };

  return (
    <div className="w-full space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[9999] px-4 py-3 rounded-2xl border shadow-xl text-xs font-extrabold flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200 ${
            toast.type === "error"
              ? "bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200"
              : "bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200"
          }`}
        >
          {toast.type === "error" ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className={`bg-white dark:bg-slate-900 p-5 rounded-2xl border ${borderLight} shadow-sm flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`w-11 h-11 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
            <Bot size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              Omnichannel Chatbot Stüdyosu
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              WhatsApp, Web Sitesi Widget, Instagram, Telegram ve E-posta için kural + AI (RAG) hibrit sohbet botları tasarlayın ve canlı test edin.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("omnichannel")}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer flex items-center gap-1.5"
            >
              <MessageSquare size={14} className={text} />
              <span>Gelen Kutusuna Git</span>
            </button>
          )}
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => setShowTemplatesModal(true)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer flex items-center gap-1.5"
              >
                <LayoutTemplate size={14} className={text} />
                <span>Hazır Şablonlar</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAiGenModal(true)}
                className={`px-3 py-1.5 rounded-xl border ${borderLight} ${lightBg} ${text} text-xs font-extrabold hover:opacity-90 transition cursor-pointer flex items-center gap-1.5`}
              >
                <Wand2 size={14} />
                <span>AI ile Bot Tasarla</span>
              </button>
              <button
                type="button"
                onClick={() => handleCreateFromTemplate("corporate_support_appointment")}
                title="Yeni Chatbot Oluştur"
                className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white shadow-sm transition cursor-pointer ${bg} ${hover}`}
              >
                <Plus size={16} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Chatbot KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border ${borderLight} shadow-sm flex items-center justify-between`}>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Aktif Chatbot</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              <AnimatedNumber value={analytics.active_bots || 0} />
              <span className="text-xs font-bold text-slate-400 ml-1">/ <AnimatedNumber value={analytics.total_bots || 0} /></span>
            </p>
          </div>
          <div className={`p-2.5 rounded-xl ${lightBg} ${text}`}><Bot size={18} /></div>
        </div>

        <div className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border ${borderLight} shadow-sm flex items-center justify-between`}>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Bot Sohbeti</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              <AnimatedNumber value={analytics.total_sessions || 0} />
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400"><Activity size={18} /></div>
        </div>

        <div className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border ${borderLight} shadow-sm flex items-center justify-between`}>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Bot Çözüm Oranı</p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              <AnimatedNumber value={analytics.containment_rate || 0} prefix="%" />
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"><CheckCircle2 size={18} /></div>
        </div>

        <div className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border ${borderLight} shadow-sm flex items-center justify-between`}>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Toplanan Lead / Form</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              <AnimatedNumber value={analytics.forms_collected || 0} />
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400"><Users size={18} /></div>
        </div>

        <div className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border ${borderLight} shadow-sm flex items-center justify-between`}>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Ortalama CSAT</p>
            <p className="text-2xl font-black text-amber-500 mt-1">
              <AnimatedNumber value={Number(analytics.avg_csat || 0)} decimals={1} />
              <span className="text-xs font-bold text-slate-400 ml-1">/ 5</span>
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500"><Star size={18} /></div>
        </div>
      </div>

      {/* Empty State — 1-Click Turnkey Template Gallery */}
      {!loading && chatbots.length === 0 ? (
        <div className={`bg-white dark:bg-slate-900 p-6 rounded-3xl border ${borderLight} shadow-sm space-y-6`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                İlk Omnichannel Chatbot&apos;unuzu Tek Tıkla Kurun
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Hiç teknik bilgi gerekmez — aşağıdaki kurumsal şablonlardan birini seçin veya yapay zekaya ne istediğinizi Türkçe yazın; botunuz 5 saniyede yayına hazır olsun.
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setShowAiGenModal(true)}
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-sm flex items-center gap-2 shrink-0 cursor-pointer ${bg} ${hover}`}
              >
                <Wand2 size={15} />
                <span>AI ile Sıfırdan Tasarla</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.template_id}
                className="p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-4 hover:shadow-md transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${lightBg} ${text}`}>
                      {tpl.category}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      {tpl.badge}
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                    {tpl.name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(tpl.channels || []).map((ch) => (
                      <span key={ch} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>

                {canWrite && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleCreateFromTemplate(tpl.template_id)}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold text-white flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer ${bg} ${hover}`}
                  >
                    <Play size={13} />
                    <span>Tek Tıkla Kur &amp; Test Et</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : draftBot ? (
        <>
          {/* Bot Roster Selector Strip */}
          <div className={`bg-white dark:bg-slate-900 p-3.5 rounded-2xl border ${borderLight} shadow-sm flex flex-wrap items-center justify-between gap-3`}>
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              {chatbots.map((bot) => {
                const isSelected = bot.id === draftBot.id;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => handleSelectBot(bot)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? `${bg} text-white border-transparent shadow-sm`
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${bot.enabled ? (isSelected ? "bg-white" : "bg-emerald-500") : "bg-slate-400"}`} />
                    <span className="truncate max-w-[200px]">{bot.name}</span>
                    {bot.is_default && (
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isSelected ? "bg-white/20 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`}>
                        Varsayılan
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canWrite && (
                <button
                  type="button"
                  onClick={() => updateDraft((p) => ({ ...p, enabled: !p.enabled }))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                    draftBot.enabled
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <Power size={13} />
                  <span>{draftBot.enabled ? "Aktif" : "Pasif"}</span>
                </button>
              )}
              {canWrite && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveDraft}
                  className={`px-4 py-1.5 rounded-xl text-xs font-extrabold text-white shadow-sm flex items-center gap-1.5 transition cursor-pointer ${bg} ${hover}`}
                >
                  <Save size={14} />
                  <span>{saving ? "Kaydediliyor..." : dirty ? "Kaydet *" : "Kaydet"}</span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setDeleteTargetBot(draftBot)}
                  title="Chatbotu Sil"
                  className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Main 2-Column Studio: Left Editor (7 cols) + Right Live Interactive Simulator (5 cols) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT: Visual Flow Designer / Channels & Web Widget / Settings */}
            <div className={`xl:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
              {/* Studio Sub-tabs */}
              <div className="flex items-center gap-1 p-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 overflow-x-auto">
                {[
                  { id: "flow", label: "Görsel Akış Tasarımcısı", icon: Layers },
                  { id: "channels", label: "Kanallar & Web Widget", icon: Globe },
                  { id: "settings", label: "AI, Mesai & Genel Ayarlar", icon: Sliders },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = studioTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStudioTab(t.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                        active
                          ? `${bg} text-white shadow-sm`
                          : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900"
                      }`}
                    >
                      <Icon size={14} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: VISUAL FLOW BUILDER */}
              {studioTab === "flow" && (
                <div className="p-5 space-y-5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
                        Sohbet Akışı Adımları ({(draftBot.nodes || []).length})
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Düzenlemek istediğiniz adıma tıklayın veya yeni bir adım ekleyin.
                      </p>
                    </div>
                    {canWrite && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowAddNodeMenu((v) => !v)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 shadow-sm cursor-pointer ${bg} ${hover}`}
                        >
                          <Plus size={14} />
                          <span>Adım Ekle</span>
                        </button>
                        {showAddNodeMenu && (
                          <div className="absolute right-0 top-10 z-40 w-64 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl grid grid-cols-1 gap-1 max-h-80 overflow-y-auto">
                            {Object.entries(NODE_TYPE_META).map(([ntype, meta]) => {
                              const NIcon = meta.icon;
                              return (
                                <button
                                  key={ntype}
                                  type="button"
                                  onClick={() => handleAddNode(ntype)}
                                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                                >
                                  <span className={`p-1.5 rounded-lg border ${meta.bgCls} ${meta.color}`}>
                                    <NIcon size={13} />
                                  </span>
                                  <span>{meta.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Flow Pipeline List + Selected Node Inspector */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Left: Visual Step Cards */}
                    <div className="lg:col-span-5 space-y-2 max-h-[560px] overflow-y-auto pr-1 scrollbar-thin">
                      {(draftBot.nodes || []).map((node, idx) => {
                        const meta = NODE_TYPE_META[node.type] || NODE_TYPE_META.message;
                        const NIcon = meta.icon;
                        const isSel = selectedNode?.id === node.id;
                        return (
                          <div key={node.id} className="space-y-1.5">
                            <div
                              onClick={() => setSelectedNodeId(node.id)}
                              className={`p-3 rounded-xl border transition cursor-pointer ${
                                isSel
                                  ? `${border} ring-2 ${ring} bg-slate-50/90 dark:bg-slate-800/70`
                                  : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`p-1.5 rounded-lg border shrink-0 ${meta.bgCls} ${meta.color}`}>
                                    <NIcon size={13} />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                      {idx + 1}. {node.title || meta.label}
                                    </div>
                                    <div className="text-[10px] font-semibold text-slate-400 truncate">
                                      {meta.label}
                                    </div>
                                  </div>
                                </div>
                                {canWrite && (
                                  <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveNode(idx, -1)}
                                      disabled={idx === 0}
                                      className="p-1 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      title="Yukarı Taşı"
                                    >
                                      <ArrowUp size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveNode(idx, 1)}
                                      disabled={idx === (draftBot.nodes?.length || 1) - 1}
                                      className="p-1 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      title="Aşağı Taşı"
                                    >
                                      <ArrowDown size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteNode(node.id)}
                                      className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                                      title="Adımı Sil"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Mini preview of options/text */}
                              {node.type === "menu" && Array.isArray(node.options) && node.options.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {node.options.map((o) => (
                                    <span key={o.id || o.label} className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[9px] font-bold">
                                      {o.label}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {(node.text || node.prompt) && node.type !== "menu" && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                                  {node.text || node.prompt}
                                </p>
                              )}
                            </div>
                            {idx < (draftBot.nodes?.length || 0) - 1 && (
                              <div className="flex justify-center">
                                <div className="w-0.5 h-3 bg-slate-200 dark:bg-slate-800 rounded-full" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Right: Selected Node Inspector */}
                    <div className="lg:col-span-7 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-4">
                      {!selectedNode ? (
                        <div className="py-12 text-center text-xs text-slate-400">
                          Düzenlemek için soldan bir akış adımı seçin.
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-slate-800">
                            <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                              Adım Ayarları — {(NODE_TYPE_META[selectedNode.type] || NODE_TYPE_META.message).label}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">{selectedNode.id}</span>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              Adım Başlığı
                            </label>
                            <input
                              type="text"
                              disabled={!canWrite}
                              value={selectedNode.title || ""}
                              onChange={(e) => handleUpdateNode(selectedNode.id, { title: e.target.value })}
                              className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                            />
                          </div>

                          {/* Greeting / Message / End */}
                          {["greeting", "message", "end"].includes(selectedNode.type) && (
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                Mesaj Metni <span className="text-slate-400 font-normal">(Değişken: {"{{full_name}}"}, {"{{phone}}"}, {"{{order_no}}"})</span>
                              </label>
                              <textarea
                                rows={4}
                                disabled={!canWrite}
                                value={selectedNode.text || ""}
                                onChange={(e) => handleUpdateNode(selectedNode.id, { text: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                              />
                            </div>
                          )}

                          {/* Menu Options */}
                          {selectedNode.type === "menu" && (
                            <div className="space-y-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  Menü Sorusu
                                </label>
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  value={selectedNode.prompt || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { prompt: e.target.value })}
                                  className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                />
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                    Etkileşimli Butonlar / Seçenekler
                                  </label>
                                  {canWrite && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const opts = [...(selectedNode.options || [])];
                                        opts.push({
                                          id: `opt_${Math.random().toString(36).slice(2, 6)}`,
                                          label: "Yeni Seçenek",
                                          value: `secenek_${opts.length + 1}`,
                                          keywords: [],
                                          next_node_id: "",
                                        });
                                        handleUpdateNode(selectedNode.id, { options: opts });
                                      }}
                                      className={`text-[11px] font-extrabold ${text} hover:underline cursor-pointer`}
                                    >
                                      + Seçenek Ekle
                                    </button>
                                  )}
                                </div>

                                {(selectedNode.options || []).map((opt, oIdx) => (
                                  <div key={opt.id || oIdx} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="text"
                                        disabled={!canWrite}
                                        value={opt.label || ""}
                                        placeholder="Buton Etiketi"
                                        onChange={(e) => {
                                          const nextOpts = [...(selectedNode.options || [])];
                                          nextOpts[oIdx] = { ...opt, label: e.target.value };
                                          handleUpdateNode(selectedNode.id, { options: nextOpts });
                                        }}
                                        className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                      />
                                      {canWrite && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextOpts = (selectedNode.options || []).filter((_, i) => i !== oIdx);
                                            handleUpdateNode(selectedNode.id, { options: nextOpts });
                                          }}
                                          className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <select
                                        disabled={!canWrite}
                                        value={opt.next_node_id || ""}
                                        onChange={(e) => {
                                          const nextOpts = [...(selectedNode.options || [])];
                                          nextOpts[oIdx] = { ...opt, next_node_id: e.target.value };
                                          handleUpdateNode(selectedNode.id, { options: nextOpts });
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg text-[11px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                                      >
                                        <option value="">Hedef Adım Seç...</option>
                                        {(draftBot.nodes || [])
                                          .filter((n) => n.id !== selectedNode.id)
                                          .map((n) => (
                                            <option key={n.id} value={n.id}>
                                              → {n.title || n.id}
                                            </option>
                                          ))}
                                      </select>
                                      <input
                                        type="text"
                                        disabled={!canWrite}
                                        value={Array.isArray(opt.keywords) ? opt.keywords.join(", ") : opt.keywords || ""}
                                        placeholder="Anahtar kelimeler (virgülle)"
                                        onChange={(e) => {
                                          const nextOpts = [...(selectedNode.options || [])];
                                          nextOpts[oIdx] = {
                                            ...opt,
                                            keywords: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                                          };
                                          handleUpdateNode(selectedNode.id, { options: nextOpts });
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg text-[11px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* AI RAG Node */}
                          {selectedNode.type === "ai_rag" && (
                            <div className="space-y-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  Yapay Zeka Yanıt Talimatı
                                </label>
                                <textarea
                                  rows={3}
                                  disabled={!canWrite}
                                  value={selectedNode.system_prompt || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { system_prompt: e.target.value })}
                                  className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                />
                              </div>
                              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canWrite}
                                  checked={selectedNode.use_rag !== false}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { use_rag: e.target.checked })}
                                  className="rounded"
                                />
                                <span>Bilgi Bankası (RAG) dökümanlarından otomatik yanıt üret</span>
                              </label>
                            </div>
                          )}

                          {/* KVKK Node */}
                          {selectedNode.type === "kvkk" && (
                            <div className="space-y-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  KVKK Onay Metni
                                </label>
                                <textarea
                                  rows={3}
                                  disabled={!canWrite}
                                  value={selectedNode.prompt || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { prompt: e.target.value })}
                                  className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold text-emerald-600 mb-1">Onaylarsa →</label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.on_approve_node_id || ""}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { on_approve_node_id: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="">Seçiniz...</option>
                                    {(draftBot.nodes || []).filter((n) => n.id !== selectedNode.id).map((n) => (
                                      <option key={n.id} value={n.id}>{n.title || n.id}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-rose-500 mb-1">Reddederse →</label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.on_decline_node_id || ""}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { on_decline_node_id: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="">Seçiniz...</option>
                                    {(draftBot.nodes || []).filter((n) => n.id !== selectedNode.id).map((n) => (
                                      <option key={n.id} value={n.id}>{n.title || n.id}</option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Collect Input / Form Node */}
                          {selectedNode.type === "collect_input" && (
                            <div className="space-y-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  Müşteriye Sorulacak Soru
                                </label>
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  value={selectedNode.prompt || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { prompt: e.target.value })}
                                  className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                    Değişken Adı
                                  </label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.field_key || "full_name"}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { field_key: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="full_name">Ad Soyad (full_name)</option>
                                    <option value="phone">Telefon (phone)</option>
                                    <option value="email">E-Posta (email)</option>
                                    <option value="order_no">Sipariş No (order_no)</option>
                                    <option value="issue_summary">Talep / Açıklama (issue_summary)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                    Doğrulama Tipi
                                  </label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.validation || "text"}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { validation: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="text">Serbest Metin</option>
                                    <option value="phone">Telefon Numarası</option>
                                    <option value="email">E-Posta Adresi</option>
                                    <option value="number">Sadece Sayı</option>
                                  </select>
                                </div>
                              </div>
                              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canWrite}
                                  checked={Boolean(selectedNode.save_to_crm)}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { save_to_crm: e.target.checked })}
                                  className="rounded"
                                />
                                <span>Toplanan bilgiyi otomatik olarak Rehber / CRM&apos;e kaydet</span>
                              </label>
                            </div>
                          )}

                          {/* Condition Node */}
                          {selectedNode.type === "condition" && (
                            <div className="space-y-3">
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Koşul Tipi</label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.condition_type || "work_hours"}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { condition_type: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="work_hours">Mesai Saati (Açık / Kapalı)</option>
                                    <option value="channel">Kanal Türü (whatsapp, webchat...)</option>
                                    <option value="keyword">Anahtar Kelime İçerir</option>
                                    <option value="variable">Form Değişkeni</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Değer</label>
                                  <input
                                    type="text"
                                    disabled={!canWrite}
                                    value={selectedNode.condition_value || ""}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { condition_value: e.target.value })}
                                    placeholder="open / whatsapp / acil"
                                    className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold text-emerald-600 mb-1">Doğruysa →</label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.true_node_id || ""}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { true_node_id: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="">Seçiniz...</option>
                                    {(draftBot.nodes || []).filter((n) => n.id !== selectedNode.id).map((n) => (
                                      <option key={n.id} value={n.id}>{n.title || n.id}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-rose-500 mb-1">Yanlışsa →</label>
                                  <select
                                    disabled={!canWrite}
                                    value={selectedNode.false_node_id || ""}
                                    onChange={(e) => handleUpdateNode(selectedNode.id, { false_node_id: e.target.value })}
                                    className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                  >
                                    <option value="">Seçiniz...</option>
                                    {(draftBot.nodes || []).filter((n) => n.id !== selectedNode.id).map((n) => (
                                      <option key={n.id} value={n.id}>{n.title || n.id}</option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Webhook Node */}
                          {selectedNode.type === "webhook" && (
                            <div className="space-y-2.5">
                              <div className="flex gap-2">
                                <select
                                  disabled={!canWrite}
                                  value={selectedNode.method || "GET"}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { method: e.target.value })}
                                  className="w-24 px-2.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                >
                                  <option value="GET">GET</option>
                                  <option value="POST">POST</option>
                                </select>
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  value={selectedNode.url || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { url: e.target.value })}
                                  placeholder="https://api.sirket.com/siparis/{{order_no}}"
                                  className={`flex-1 px-3 py-2 rounded-xl text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Başarılı Yanıt Mesajı</label>
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  value={selectedNode.success_text || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { success_text: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            </div>
                          )}

                          {/* Transfer Node */}
                          {selectedNode.type === "transfer" && (
                            <div className="space-y-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  Hedef Çağrı / Destek Kuyruğu
                                </label>
                                <select
                                  disabled={!canWrite}
                                  value={selectedNode.target_queue || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { target_queue: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                >
                                  <option value="Müşteri Hizmetleri">Müşteri Hizmetleri (Varsayılan)</option>
                                  {queues.map((q) => (
                                    <option key={q.id || q.name} value={q.name || q.queue_name}>
                                      {q.name || q.queue_name} {q.extension ? `(${q.extension})` : ""}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  Aktarım Bilgilendirme Mesajı
                                </label>
                                <textarea
                                  rows={2}
                                  disabled={!canWrite}
                                  value={selectedNode.transfer_message || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { transfer_message: e.target.value })}
                                  className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                                />
                              </div>
                            </div>
                          )}

                          {/* CSAT Node */}
                          {selectedNode.type === "csat" && (
                            <div className="space-y-2.5">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Anket Sorusu</label>
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  value={selectedNode.prompt || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { prompt: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Teşekkür Mesajı</label>
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  value={selectedNode.thank_you_message || ""}
                                  onChange={(e) => handleUpdateNode(selectedNode.id, { thank_you_message: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            </div>
                          )}

                          {/* Next Node Selector for linear nodes */}
                          {["greeting", "message", "collect_input", "ai_rag", "webhook"].includes(selectedNode.type) && (
                            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                Sonraki Adım
                              </label>
                              <select
                                disabled={!canWrite}
                                value={selectedNode.next_node_id || ""}
                                onChange={(e) => handleUpdateNode(selectedNode.id, { next_node_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                              >
                                <option value="">(Akış Burada Durur)</option>
                                {(draftBot.nodes || [])
                                  .filter((n) => n.id !== selectedNode.id)
                                  .map((n) => (
                                    <option key={n.id} value={n.id}>
                                      → {n.title || n.id}
                                    </option>
                                  ))}
                              </select>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CHANNELS & EMBEDDABLE WEB CHAT WIDGET */}
              {studioTab === "channels" && (
                <div className="p-5 space-y-6">
                  {/* Channel Bindings */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
                        Bağlı Omnichannel Kanalları
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Bu chatbot&apos;un otomatik yanıt vereceği kanalları tek tıkla açıp kapatın.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {CHANNEL_OPTIONS.map((ch) => {
                        const CIcon = ch.icon;
                        const active = (draftBot.channels || []).includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            disabled={!canWrite}
                            onClick={() => {
                              updateDraft((prev) => {
                                const cur = new Set(prev.channels || []);
                                if (cur.has(ch.id)) cur.delete(ch.id);
                                else cur.add(ch.id);
                                return { ...prev, channels: Array.from(cur) };
                              });
                            }}
                            className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                              active
                                ? `${border} ${lightBg}`
                                : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 opacity-70 hover:opacity-100"
                            }`}
                          >
                            <span className={`p-2 rounded-lg shrink-0 ${ch.badgeCls}`}>
                              <CIcon size={15} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold text-slate-800 dark:text-white truncate">{ch.label}</span>
                                <span className={`w-2 h-2 rounded-full shrink-0 ${active ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"}`} />
                              </div>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">{ch.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {waAccounts.length > 0 && (draftBot.channels || []).includes("whatsapp") && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                          Belirli WhatsApp Hatları (Boş bırakılırsa tüm WhatsApp hatlarında çalışır)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {waAccounts.map((acc) => {
                            const pid = String(acc.phone_number_id || acc.id || "");
                            const isPicked = (draftBot.line_ids || []).includes(pid);
                            return (
                              <button
                                key={pid}
                                type="button"
                                disabled={!canWrite}
                                onClick={() => {
                                  updateDraft((prev) => {
                                    const s = new Set(prev.line_ids || []);
                                    if (s.has(pid)) s.delete(pid);
                                    else s.add(pid);
                                    return { ...prev, line_ids: Array.from(s) };
                                  });
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                  isPicked
                                    ? `${bg} text-white border-transparent`
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                {acc.name || acc.phone_number || pid}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Embeddable Website Live Chat Widget Studio */}
                  <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                          <Code2 size={15} className={text} />
                          Web Sitesi Gömülü Chatbot Widget&apos;ı
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Aşağıdaki tek satırlık kodu müşterinizin web sitesine ekleyerek canlı sohbet &amp; bot penceresini anında yayınlayın.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Widget Marka Başlığı</label>
                        <input
                          type="text"
                          disabled={!canWrite}
                          value={draftBot.web_widget?.brand_name || ""}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              web_widget: { ...(p.web_widget || {}), brand_name: e.target.value },
                            }))
                          }
                          className={`w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Alt Başlık</label>
                        <input
                          type="text"
                          disabled={!canWrite}
                          value={draftBot.web_widget?.subtitle || ""}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              web_widget: { ...(p.web_widget || {}), subtitle: e.target.value },
                            }))
                          }
                          className={`w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Açılış Karşılama Balonu</label>
                        <input
                          type="text"
                          disabled={!canWrite}
                          value={draftBot.web_widget?.welcome_bubble || ""}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              web_widget: { ...(p.web_widget || {}), welcome_bubble: e.target.value },
                            }))
                          }
                          className={`w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>
                      <div className="flex items-end gap-3">
                        <div className="flex-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Konum</label>
                          <select
                            disabled={!canWrite}
                            value={draftBot.web_widget?.position || "right"}
                            onChange={(e) =>
                              updateDraft((p) => ({
                                ...p,
                                web_widget: { ...(p.web_widget || {}), position: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                          >
                            <option value="right">Sağ Alt Köşe</option>
                            <option value="left">Sol Alt Köşe</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Renk</label>
                          <div className="flex items-center gap-1.5 py-1">
                            {WIDGET_COLOR_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                disabled={!canWrite}
                                onClick={() =>
                                  updateDraft((p) => ({
                                    ...p,
                                    web_widget: { ...(p.web_widget || {}), primary_color: hex },
                                  }))
                                }
                                style={{ backgroundColor: hex }}
                                className={`w-5 h-5 rounded-full cursor-pointer transition ${
                                  draftBot.web_widget?.primary_color === hex ? "ring-2 ring-offset-2 ring-slate-400 scale-110" : ""
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Copyable Embed Script Snippet */}
                    <div className="p-3.5 rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Web Sitesi Yerleştirme Kodu (HTML &lt;/body&gt; öncesine yapıştırın)
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyEmbed}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer transition"
                        >
                          {copiedEmbed ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                          <span>{copiedEmbed ? "Kopyalandı" : "Kodu Kopyala"}</span>
                        </button>
                      </div>
                      <pre className="text-[11px] font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                        {embedCode}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: GENERAL, AI & WORK HOURS SETTINGS */}
              {studioTab === "settings" && (
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Chatbot Adı</label>
                      <input
                        type="text"
                        disabled={!canWrite}
                        value={draftBot.name || ""}
                        onChange={(e) => updateDraft({ name: e.target.value })}
                        className={`w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">AI Persona &amp; Üslup</label>
                      <select
                        disabled={!canWrite}
                        value={draftBot.persona || "samimi"}
                        onChange={(e) => updateDraft({ persona: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                      >
                        <option value="samimi">Samimi &amp; Yardımsever</option>
                        <option value="kurumsal">Resmi &amp; Kurumsal</option>
                        <option value="satis">Satış &amp; Teklif Odaklı</option>
                        <option value="destek">Sabırlı Teknik Destek</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Açıklama</label>
                    <input
                      type="text"
                      disabled={!canWrite}
                      value={draftBot.description || ""}
                      onChange={(e) => updateDraft({ description: e.target.value })}
                      className={`w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Bağlı AI Temsilcisi (Opsiyonel)
                      </label>
                      <select
                        disabled={!canWrite}
                        value={draftBot.ai_agent_id || ""}
                        onChange={(e) => updateDraft({ ai_agent_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                      >
                        <option value="">Varsayılan Bilgi Bankası (RAG) &amp; Persona</option>
                        {aiAgents.map((ag) => (
                          <option key={ag.id} value={ag.id}>
                            {ag.name || ag.title || `AI Temsilci #${ag.id}`}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Anlaşılamayan Mesaj Aktarım Limiti
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        disabled={!canWrite}
                        value={draftBot.max_fallback_before_handoff ?? 2}
                        onChange={(e) => updateDraft({ max_fallback_before_handoff: Number(e.target.value) || 2 })}
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={draftBot.fallback_to_ai !== false}
                        onChange={(e) => updateDraft({ fallback_to_ai: e.target.checked })}
                        className="rounded"
                      />
                      <span>Müşteri menü dışı serbest metin yazdığında Yapay Zeka (RAG) otomatik devreye girsin</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={draftBot.csat_enabled !== false}
                        onChange={(e) => updateDraft({ csat_enabled: e.target.checked })}
                        className="rounded"
                      />
                      <span>Sohbet sonunda 1-5 Memnuniyet Anketi (CSAT) gönder</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={Boolean(draftBot.is_default)}
                        onChange={(e) => updateDraft({ is_default: e.target.checked })}
                        className="rounded"
                      />
                      <span>Varsayılan Omnichannel Chatbot olarak işaretle</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: LIVE INTERACTIVE TEST SIMULATOR */}
            <div className={`xl:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden flex flex-col`}>
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider truncate">
                      Canlı Test Simülatörü
                    </h3>
                    <p className="text-[10px] text-slate-400">Yayına almadan gerçek zamanlı deneyin</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    value={simChannel}
                    onChange={(e) => setSimChannel(e.target.value)}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <option value="webchat">Web Sohbet</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="telegram">Telegram</option>
                    <option value="instagram">Instagram</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => runSimulationTurn(null, "Merhaba", null, true)}
                    title="Sohbeti Sıfırla ve Başlat"
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-extrabold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw size={11} />
                    <span>Başlat</span>
                  </button>
                </div>
              </div>

              {/* Simulated Chat Window */}
              <div className="flex flex-col h-[460px]">
                {/* Branded Preview Subheader */}
                <div
                  style={{ backgroundColor: draftBot.web_widget?.primary_color || "#4f46e5" }}
                  className="px-4 py-3 text-white flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                      <Bot size={17} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {draftBot.web_widget?.brand_name || draftBot.name}
                      </div>
                      <div className="text-[10px] opacity-85 truncate">
                        {simStatus === "transferred"
                          ? "Canlı Temsilciye Aktarıldı"
                          : simStatus === "closed"
                          ? "Sohbet Tamamlandı"
                          : draftBot.web_widget?.subtitle || "Çevrimiçi Asistan"}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[9px] font-black uppercase">
                    {simChannel}
                  </span>
                </div>

                {/* Chat Messages Body */}
                <div
                  ref={simScrollRef}
                  className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50 dark:bg-slate-950/60 scrollbar-thin"
                >
                  {simMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
                      <div className={`w-12 h-12 rounded-2xl ${lightBg} ${text} flex items-center justify-center`}>
                        <Play size={20} />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-slate-800 dark:text-white">
                          Chatbot&apos;u Canlı Test Etmeye Hazır
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Aşağıdaki butona basarak müşteri gözünden menüleri, formları ve AI yanıtlarını test edebilirsiniz.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => runSimulationTurn(null, "Merhaba", null, true)}
                        className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white shadow-sm cursor-pointer ${bg} ${hover}`}
                      >
                        Test Sohbetini Başlat
                      </button>
                    </div>
                  ) : (
                    simMessages.map((m) => (
                      <div key={m.id} className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"} gap-1.5`}>
                        <div
                          className={`max-w-[86%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap shadow-xs ${
                            m.sender === "user"
                              ? `${bg} text-white rounded-br-sm`
                              : "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800 rounded-bl-sm"
                          }`}
                        >
                          {m.text}
                          {m.action === "transfer" && (
                            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 text-[10px] font-extrabold text-rose-600 dark:text-rose-400">
                              <Headphones size={12} />
                              <span>Kuyruğa Devredildi: {m.targetQueue || "Müşteri Hizmetleri"}</span>
                            </div>
                          )}
                        </div>

                        {Array.isArray(m.buttons) && m.buttons.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                            {m.buttons.map((btn, bIdx) => (
                              <button
                                key={`${m.id}-b-${bIdx}`}
                                type="button"
                                disabled={simBusy}
                                onClick={() => runSimulationTurn(null, btn.label, btn.value, false)}
                                className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border ${borderLight} bg-white dark:bg-slate-900 ${text} hover:opacity-85 shadow-xs transition cursor-pointer`}
                              >
                                {btn.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}

                  {simBusy && (
                    <div className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit text-[11px] text-slate-400 font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:120ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:240ms]" />
                    </div>
                  )}
                </div>

                {/* Chat Input */}
                <form onSubmit={handleSendSimInput} className="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <input
                    type="text"
                    value={simInput}
                    onChange={(e) => setSimInput(e.target.value)}
                    placeholder="Müşteri gibi bir mesaj yazın..."
                    className={`flex-1 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  />
                  <button
                    type="submit"
                    disabled={simBusy || !simInput.trim()}
                    className={`p-2 rounded-xl text-white shadow-sm disabled:opacity-40 cursor-pointer ${bg} ${hover}`}
                  >
                    <Send size={15} />
                  </button>
                </form>
              </div>

              {/* Live Flow Execution Trace & Captured CRM Variables */}
              {(simTrace.length > 0 || Object.keys(simVars).length > 0) && (
                <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                  {simTrace.length > 0 && (
                    <div>
                      <div className="text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                        Canlı Akış İzi (Trace)
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {simTrace.slice(-6).map((tr, i) => (
                          <React.Fragment key={`${tr.node_id}-${i}`}>
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                              {tr.title}
                            </span>
                            {i < Math.min(simTrace.length, 6) - 1 && <ChevronRight size={11} className="text-slate-400" />}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                  {Object.keys(simVars).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
                        Toplanan CRM Verisi:
                      </span>
                      {Object.entries(simVars).map(([k, v]) => (
                        <span key={k} className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                          {k}: {String(v)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}

      {/* READY TEMPLATES MODAL */}
      {showTemplatesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                  <LayoutTemplate size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Hazır Kurumsal Chatbot Şablonları
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Tek tıkla kurun, hemen test simülatöründe deneyin ve yayınlayın.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplatesModal(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
              {templates.map((tpl) => (
                <div
                  key={tpl.template_id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${lightBg} ${text}`}>
                        {tpl.category}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        {tpl.nodes?.length || 0} Adım
                      </span>
                    </div>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{tpl.name}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tpl.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleCreateFromTemplate(tpl.template_id)}
                    className={`w-full py-2 rounded-xl text-xs font-extrabold text-white shadow-sm cursor-pointer ${bg} ${hover}`}
                  >
                    Bu Şablonla Oluştur
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AI CHATBOT GENERATOR MODAL */}
      {showAiGenModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                  <Wand2 size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    AI ile Doğal Dilden Chatbot Oluştur
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Nasıl bir bot istediğinizi Türkçe yazın; akışı, butonları ve AI düğümlerini otomatik kuralım.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAiGenModal(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <textarea
                rows={4}
                value={aiPromptText}
                onChange={(e) => setAiPromptText(e.target.value)}
                placeholder="Örn: Kliniğimiz için WhatsApp ve web sitesinde çalışan randevu botu oluştur. KVKK onayı alsın, ad-telefon toplayıp CRM'e kaydetsin, fiyat sorularını bilgi bankasından yanıtlasın..."
                className={`w-full p-3.5 rounded-2xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
              />
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase text-slate-400">Hızlı Örnek İstekler</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AI_PRESETS.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAiPromptText(p)}
                      className="p-2.5 rounded-xl text-left text-[11px] font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 line-clamp-2 cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAiGenModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={aiGenerating || !aiPromptText.trim()}
                  onClick={handleGenerateWithAI}
                  className={`px-5 py-2 rounded-xl text-xs font-extrabold text-white shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${bg} ${hover}`}
                >
                  <Sparkles size={14} />
                  <span>{aiGenerating ? "AI Oluşturuyor..." : "Botu Otomatik Oluştur"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION MODAL (AGENTS.md Mandatory Rule) */}
      {deleteTargetBot && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0 animate-pulse">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Chatbot Silinsin mi?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  <strong>{deleteTargetBot.name}</strong> chatbotu ve tüm görsel akış adımları kalıcı olarak silinecektir. Bu işlem geri alınamaz.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTargetBot(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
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
