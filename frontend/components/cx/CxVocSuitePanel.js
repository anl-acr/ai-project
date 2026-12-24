import React, { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  Plus,
  Trash2,
  Send,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Shield,
  MessageSquare,
  Star,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Users,
  Globe,
  BarChart3,
  ClipboardList,
  Ticket,
  Phone,
  X
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import InfoTooltip from "../common/InfoTooltip";

function buildApiBase(backendHost) {
  if (typeof window === "undefined") return `http://${backendHost || "localhost:8000"}`;
  const proto = window.location.protocol || "http:";
  const host = backendHost || window.location.host;
  if (host.startsWith("http://") || host.startsWith("https://")) return host.replace(/\/+$/, "");
  return `${proto}//${host}`;
}

const CASE_STATUS_META = {
  open: { label: "Açık", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" },
  in_progress: { label: "İnceleniyor", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  contacted: { label: "Müşteriye Dönüldü", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  verification_sent: { label: "Teyit Anketi Gönderildi", cls: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400" },
  closed: { label: "Döngü Kapandı", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" }
};

const PLATFORM_LABELS = {
  google_business: "Google Haritalar",
  instagram_comments: "Instagram Yorumlar",
  facebook_comments: "Facebook Yorumlar",
  app_store: "App Store",
  google_play: "Google Play",
  webhook_custom: "Evrensel Webhook (Şikayetvar / Pazar Yeri)"
};

export default function CxVocSuitePanel({
  backendHost,
  canWrite = true,
  canDelete = true
}) {
  const { bg, hover, text, lightBg, lightText, borderLight } = useTheme();
  const apiBase = buildApiBase(backendHost);

  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  // Data states
  const [overview, setOverview] = useState(null);
  const [surveys, setSurveys] = useState([]);
  const [selectedSurveyResps, setSelectedSurveyResps] = useState(null);
  const [cases, setCases] = useState([]);
  const [caseStatusFilter, setCaseStatusFilter] = useState("all");
  const [activeCase, setActiveCase] = useState(null);
  const [exData, setExData] = useState(null);
  const [sources, setSources] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [competitive, setCompetitive] = useState(null);

  // Modals
  const [surveyModalOpen, setSurveyModalOpen] = useState(false);
  const [inviteModalSurvey, setInviteModalSurvey] = useState(null);
  const [inviteResult, setInviteResult] = useState(null);
  const [caseModalOpen, setCaseModalOpen] = useState(false);
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind, id, title }
  const [copiedKey, setCopiedKey] = useState("");

  // Forms
  const [surveyForm, setSurveyForm] = useState({
    title: "",
    description: "",
    survey_type: "cx_nps",
    is_anonymous: false,
    auto_trigger: "call_end",
    low_score_auto_case: true,
    default_case_department: "Müşteri İlişkileri",
    default_sla_hours: 4,
    questions: [
      { id: "q_nps", type: "nps", text: "Hizmetimizi tavsiye etme olasılığınız nedir? (0-10)", required: true, options: [] },
      { id: "q_csat", type: "csat", text: "Görüşmenizden ne kadar memnun kaldınız?", required: true, options: [] },
      {
        id: "q_reason",
        type: "choice",
        text: "Hangi alanda iyileştirme yapmamızı istersiniz?",
        required: false,
        options: ["Hız & Bekleme", "Temsilci İletişimi", "Fiyat / Fatura", "Kargo / Teslimat", "Ürün Kalitesi"],
        branch_if: { source_question_id: "q_nps", operator: "lte", value: 6 }
      },
      { id: "q_comment", type: "text", text: "Eklemek istediğiniz görüş veya öneriniz:", required: false, options: [] }
    ]
  });

  const [inviteForm, setInviteForm] = useState({
    recipient_name: "",
    recipient_contact: "",
    department: "",
    channel: "web"
  });

  const [caseForm, setCaseForm] = useState({
    title: "",
    customer_name: "",
    customer_phone: "",
    topic_tag: "Müşteri Hizmetleri",
    priority: "high",
    assigned_department: "Müşteri İlişkileri",
    sla_hours: 4,
    description: ""
  });

  const [caseCommentDraft, setCaseCommentDraft] = useState("");
  const [resolutionDraft, setResolutionDraft] = useState("");
  const [sendVerSurvey, setSendVerSurvey] = useState(true);

  const [sourceForm, setSourceForm] = useState({
    name: "",
    platform: "google_business",
    brand_name: "",
    is_competitor: false,
    external_id: ""
  });

  const [reviewForm, setReviewForm] = useState({
    brand_name: "Markamız",
    is_competitor: false,
    platform: "google_business",
    author_name: "",
    rating: 5,
    review_text: ""
  });

  const [replyDrafts, setReplyDrafts] = useState({});
  const [exDeptInput, setExDeptInput] = useState("");

  const notify = (msg, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const copyText = async (key, val) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch (_) {}
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovR, svR, csR, exR, srcR, revR, cmpR] = await Promise.all([
        fetch(`${apiBase}/api/cx/overview`),
        fetch(`${apiBase}/api/cx/surveys`),
        fetch(`${apiBase}/api/cx/cases?status_filter=${caseStatusFilter}`),
        fetch(`${apiBase}/api/cx/ex/analytics`),
        fetch(`${apiBase}/api/cx/reputation/sources`),
        fetch(`${apiBase}/api/cx/reputation/reviews`),
        fetch(`${apiBase}/api/cx/competitive/dashboard`)
      ]);
      if (ovR.ok) setOverview(await ovR.json());
      if (svR.ok) setSurveys((await svR.json()).surveys || []);
      if (csR.ok) setCases((await csR.json()).cases || []);
      if (exR.ok) setExData(await exR.json());
      if (srcR.ok) setSources((await srcR.json()).sources || []);
      if (revR.ok) setReviews((await revR.json()).reviews || []);
      if (cmpR.ok) setCompetitive(await cmpR.json());
    } catch (e) {
      notify(`Veri yükleme hatası: ${e.message}`, false);
    } finally {
      setLoading(false);
    }
  }, [apiBase, caseStatusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSeedTemplates = async () => {
    const res = await fetch(`${apiBase}/api/cx/surveys/seed-templates`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      notify(`${d.created || 0} hazır kurumsal anket şablonu eklendi.`);
      await loadAll();
    } else {
      notify(d.detail || "Şablon eklenemedi.", false);
    }
  };

  const handleCreateSurvey = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/api/cx/surveys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(surveyForm)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return notify(d.detail || "Anket kaydedilemedi.", false);
    setSurveyModalOpen(false);
    setSurveyForm((p) => ({ ...p, title: "", description: "" }));
    notify("Anket oluşturuldu.");
    await loadAll();
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteModalSurvey) return;
    const res = await fetch(`${apiBase}/api/cx/surveys/${inviteModalSurvey.id}/send-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inviteForm)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return notify(d.detail || "Davet oluşturulamadı.", false);
    setInviteResult(d);
    notify(d.dispatch_note || "Anket bağlantısı oluşturuldu.");
    await loadAll();
  };

  const openSurveyResponses = async (sv) => {
    const res = await fetch(`${apiBase}/api/cx/surveys/${sv.id}/responses`);
    if (res.ok) {
      const d = await res.json();
      setSelectedSurveyResps({ survey: sv, responses: d.responses || [] });
    }
  };

  const handleCreateCase = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/api/cx/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(caseForm)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return notify(d.detail || "Vaka açılamadı.", false);
    setCaseModalOpen(false);
    setCaseForm({
      title: "",
      customer_name: "",
      customer_phone: "",
      topic_tag: "Müşteri Hizmetleri",
      priority: "high",
      assigned_department: "Müşteri İlişkileri",
      sla_hours: 4,
      description: ""
    });
    notify(`Kapalı döngü vaka açıldı: ${d.case?.case_no}`);
    await loadAll();
  };

  const handleCaseStatusChange = async (caseItem, nextStatus) => {
    const res = await fetch(`${apiBase}/api/cx/cases/${caseItem.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus })
    });
    if (res.ok) {
      const d = await res.json();
      setActiveCase(d.case);
      notify("Vaka durumu güncellendi.");
      await loadAll();
    }
  };

  const handleAddCaseComment = async () => {
    if (!activeCase || !caseCommentDraft.trim()) return;
    const res = await fetch(`${apiBase}/api/cx/cases/${activeCase.id}/comment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: caseCommentDraft.trim() })
    });
    if (res.ok) {
      const d = await res.json();
      setActiveCase(d.case);
      setCaseCommentDraft("");
      await loadAll();
    }
  };

  const handleCloseLoop = async () => {
    if (!activeCase) return;
    const res = await fetch(`${apiBase}/api/cx/cases/${activeCase.id}/close-loop`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resolution_note: resolutionDraft.trim() || "Müşteriye dönüş yapılarak çözüm sağlandı.",
        send_verification: sendVerSurvey
      })
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setActiveCase(d.case);
      setResolutionDraft("");
      notify(d.verification_url ? "Teyit anketi linki oluşturuldu ve vaka güncellendi." : "Döngü kapatıldı!");
      await loadAll();
    }
  };

  const handleSendExBatch = async (surveyId) => {
    const res = await fetch(`${apiBase}/api/cx/surveys/${surveyId}/send-ex-batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ department: exDeptInput.trim() })
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      notify(`${d.invited_count || 0} çalışan için anonim davet linki üretildi.`);
      await loadAll();
    } else {
      notify(d.detail || "Toplu davet üretilemedi.", false);
    }
  };

  const handleCreateSource = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/api/cx/reputation/sources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sourceForm)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return notify(d.detail || "Kaynak eklenemedi.", false);
    setSourceModalOpen(false);
    setSourceForm({ name: "", platform: "google_business", brand_name: "", is_competitor: false, external_id: "" });
    notify("İtibar / Rakip kaynağı eklendi.");
    await loadAll();
  };

  const handleImportReview = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/api/cx/reputation/reviews/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reviewForm)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return notify(d.detail || "Yorum eklenemedi.", false);
    setReviewModalOpen(false);
    setReviewForm({ brand_name: "Markamız", is_competitor: false, platform: "google_business", author_name: "", rating: 5, review_text: "" });
    notify("Yorum eklendi ve AI özellik/duygu analizi tamamlandı.");
    await loadAll();
  };

  const handleReplyReview = async (rev) => {
    const replyText = replyDrafts[rev.id] ?? rev.ai_suggested_reply;
    const res = await fetch(`${apiBase}/api/cx/reputation/reviews/${rev.id}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply_text: replyText })
    });
    if (res.ok) {
      notify("Yoruma yanıt kaydedildi.");
      await loadAll();
    }
  };

  const handleCreateCaseFromReview = async (rev) => {
    const res = await fetch(`${apiBase}/api/cx/reputation/reviews/${rev.id}/create-case`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      notify(`Yorumdan kapalı döngü vaka açıldı: ${d.case?.case_no}`);
      await loadAll();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const urlMap = {
      survey: `${apiBase}/api/cx/surveys/${deleteTarget.id}`,
      case: `${apiBase}/api/cx/cases/${deleteTarget.id}`,
      source: `${apiBase}/api/cx/reputation/sources/${deleteTarget.id}`
    };
    const res = await fetch(urlMap[deleteTarget.kind], { method: "DELETE" });
    if (res.ok) {
      notify("Kayıt silindi.");
      if (deleteTarget.kind === "case" && activeCase?.id === deleteTarget.id) setActiveCase(null);
      await loadAll();
    }
    setDeleteTarget(null);
  };

  const kpis = overview?.kpis || {};
  const tabs = [
    { id: "overview", label: "VoC Genel Bakış", icon: BarChart3 },
    { id: "surveys", label: "Anket Stüdyosu (NPS/CSAT/CES)", icon: ClipboardList },
    { id: "cases", label: `Kapalı Döngü Vakalar (${kpis.open_cases || 0})`, icon: Ticket },
    { id: "ex", label: "Çalışan Deneyimi (EX / eNPS)", icon: Users },
    { id: "reputation", label: "İtibar & Yorum Merkezi", icon: Globe },
    { id: "competitive", label: "Rakip Kıyaslama", icon: Sparkles }
  ];

  return (
    <div className="w-full space-y-5">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 ${
            toast.ok
              ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-100"
              : "bg-rose-950/95 border-rose-500/40 text-rose-100"
          }`}
        >
          {toast.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-11 h-11 rounded-2xl ${lightBg} ${borderLight} border flex items-center justify-center ${lightText}`}>
            <Sparkles size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">
                Nornia CX / VoC Suite
              </h1>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${lightBg} ${lightText}`}>
                Eklenti Lisans Modülü
              </span>
              <InfoTooltip text="Müşteri & Çalışan Deneyimi (NPS/CSAT/CES/eNPS), Kapalı Döngü Vaka & SLA Yönetimi, Resmi İtibar Merkezi ve AI Rakip Kıyaslama platformu." />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Anket Stüdyosu • Kapalı Döngü Şikâyet/SLA • Anonim Çalışan Nabzı (EX) • İtibar &amp; Rakip İstihbaratı
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          <span>Yenile</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
            {[
              { label: "NPS Skoru", val: kpis.nps ?? "—", sub: `${kpis.total_cx_responses || 0} CX yanıtı` },
              { label: "CSAT Ort.", val: kpis.csat_avg ? `${kpis.csat_avg}/5` : "—", sub: "Memnuniyet" },
              { label: "CES Ort.", val: kpis.ces_avg ? `${kpis.ces_avg}/7` : "—", sub: "Çaba skoru" },
              { label: "Anonim eNPS", val: kpis.enps ?? "—", sub: `${kpis.total_ex_responses || 0} çalışan` },
              { label: "Döngü Kapanma", val: `%${kpis.closed_loop_rate_pct ?? 100}`, sub: `${kpis.open_cases || 0} açık • ${kpis.sla_breached_cases || 0} SLA` },
              { label: "İtibar Puanı", val: kpis.reputation_avg_rating ? `${kpis.reputation_avg_rating}★` : "—", sub: `${kpis.reputation_unreplied || 0} yanıt bekliyor` }
            ].map((card, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{card.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{card.val}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{card.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                AI Konu &amp; Kök Neden Dağılımı
              </h3>
              {(overview?.top_topics || []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Henüz geri bildirim verisi yok. Anket Stüdyosu&apos;ndan hazır şablonları yükleyip ilk anketi başlatabilirsiniz.
                </p>
              ) : (
                <div className="space-y-2">
                  {overview.top_topics.map((tp, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{tp.topic}</span>
                      <span className={`px-2 py-0.5 rounded-md font-bold ${lightBg} ${lightText}`}>{tp.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Genel Duygu Dağılımı (Anket + İtibar)
              </h3>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {overview?.sentiment_breakdown?.positive || 0}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Pozitif</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/10 border border-slate-500/20">
                  <div className="text-lg font-black text-slate-700 dark:text-slate-200">
                    {overview?.sentiment_breakdown?.neutral || 0}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">Nötr</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                  <div className="text-lg font-black text-rose-600 dark:text-rose-400">
                    {overview?.sentiment_breakdown?.negative || 0}
                  </div>
                  <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">Negatif</div>
                </div>
              </div>
              {canWrite && surveys.length === 0 && (
                <button
                  type="button"
                  onClick={handleSeedTemplates}
                  className={`w-full py-2.5 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}
                >
                  3 Hazır Kurumsal Anket Şablonunu Tek Tıkla Yükle (NPS, CES, Anonim eNPS)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SURVEY STUDIO */}
      {activeTab === "surveys" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Çok Kanallı Dallanan Anket Stüdyosu
              </h2>
              <p className="text-xs text-slate-500">
                Çağrı sonu otomatik tetik, dallanan sorular ve düşük puanda otomatik Kapalı Döngü Vaka açma
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canWrite && (
                <button
                  type="button"
                  onClick={handleSeedTemplates}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hazır Şablon Yükle
                </button>
              )}
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setSurveyModalOpen(true)}
                  title="Yeni Anket Oluştur"
                  className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white shadow-sm cursor-pointer ${bg} ${hover}`}
                >
                  <Plus size={16} />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {surveys.map((sv) => (
              <div key={sv.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${lightBg} ${lightText}`}>
                      {sv.is_anonymous ? "EX • Anonim" : sv.survey_type}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {(sv.questions || []).length} soru • {sv.response_count || 0} yanıt
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{sv.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{sv.description}</p>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      Tetik: {sv.auto_trigger}
                    </span>
                    {sv.low_score_auto_case && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        Düşük Puanda Oto-Vaka ({sv.default_sla_hours}s SLA)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => {
                          setInviteResult(null);
                          setInviteModalSurvey(sv);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer ${bg} ${hover}`}
                      >
                        <Send size={12} />
                        <span>Link / Gönder</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openSurveyResponses(sv)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Yanıtlar ({sv.response_count || 0})
                    </button>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: "survey", id: sv.id, title: sv.title })}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                      title="Anketi Sil"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {selectedSurveyResps && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Yanıtlar — {selectedSurveyResps.survey.title}
                </h3>
                <button type="button" onClick={() => setSelectedSurveyResps(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              {selectedSurveyResps.responses.length === 0 ? (
                <p className="text-xs text-slate-500">Bu ankete henüz yanıt gelmedi.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="py-2 pr-3">Katılımcı</th>
                        <th className="py-2 pr-3">NPS</th>
                        <th className="py-2 pr-3">CSAT</th>
                        <th className="py-2 pr-3">Duygu</th>
                        <th className="py-2 pr-3">Konu</th>
                        <th className="py-2">Yorum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSurveyResps.responses.map((r) => (
                        <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/60">
                          <td className="py-2 pr-3 font-bold">{r.respondent_name}</td>
                          <td className="py-2 pr-3 font-mono">{r.nps_score ?? "-"}</td>
                          <td className="py-2 pr-3 font-mono">{r.csat_score ? `${r.csat_score}/5` : "-"}</td>
                          <td className="py-2 pr-3 capitalize">{r.ai_sentiment}</td>
                          <td className="py-2 pr-3">{(r.ai_topics || []).join(", ")}</td>
                          <td className="py-2 text-slate-600 dark:text-slate-300">{r.comment_text || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CLOSED-LOOP CASES */}
      {activeTab === "cases" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {["all", "open", "in_progress", "contacted", "verification_sent", "closed"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCaseStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    caseStatusFilter === st
                      ? `${bg} text-white`
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {st === "all" ? "Tümü" : CASE_STATUS_META[st]?.label || st}
                </button>
              ))}
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setCaseModalOpen(true)}
                title="Yeni Kapalı Döngü Vaka Oluştur"
                className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white shadow-sm cursor-pointer ${bg} ${hover}`}
              >
                <Plus size={16} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-2.5">
              {cases.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                  Bu filtrede vaka bulunmuyor. Düşük anket puanı veya olumsuz yorum geldiğinde otomatik vaka açılır.
                </div>
              ) : (
                cases.map((c) => {
                  const meta = CASE_STATUS_META[c.status] || CASE_STATUS_META.open;
                  return (
                    <div
                      key={c.id}
                      onClick={() => setActiveCase(c)}
                      className={`p-4 rounded-2xl border bg-white dark:bg-slate-900 cursor-pointer transition ${
                        activeCase?.id === c.id ? `border-primary ring-1 ring-primary/30` : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-black text-slate-500">{c.case_no}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${meta.cls}`}>{meta.label}</span>
                          {c.sla_breached && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                              SLA İHLALİ
                            </span>
                          )}
                        </div>
                        {c.sla_remaining_min !== null && !c.sla_breached && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-600 dark:text-amber-400">
                            <Clock size={12} /> {c.sla_remaining_min} dk
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-1.5">{c.title}</div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-3">
                        <span>Müşteri: <strong>{c.customer_name || "-"}</strong></span>
                        <span>Departman: <strong>{c.assigned_department}</strong></span>
                        <span>Konu: <strong>{c.topic_tag}</strong></span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="lg:col-span-5">
              {activeCase ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-slate-500">{activeCase.case_no} • {activeCase.assigned_department}</div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">{activeCase.title}</h3>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: "case", id: activeCase.id, title: activeCase.case_no })}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl">
                    {activeCase.description || "Açıklama yok."}
                  </p>

                  {activeCase.customer_phone && (
                    <a
                      href={`/?tab=cagri-merkezi&dial=${encodeURIComponent(activeCase.customer_phone)}`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white ${bg} ${hover}`}
                    >
                      <Phone size={13} />
                      <span>Müşteriyi Ara: {activeCase.customer_phone}</span>
                    </a>
                  )}

                  {canWrite && (
                    <div className="flex flex-wrap gap-1.5">
                      {["open", "in_progress", "contacted"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleCaseStatusChange(activeCase, st)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            activeCase.status === st ? `${bg} text-white border-transparent` : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {CASE_STATUS_META[st].label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Timeline */}
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {(activeCase.comments || []).map((cm, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 text-[11px]">
                        <div className="font-bold text-slate-700 dark:text-slate-200">{cm.author}</div>
                        <div className="text-slate-600 dark:text-slate-400">{cm.text}</div>
                      </div>
                    ))}
                  </div>

                  {canWrite && activeCase.status !== "closed" && (
                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={caseCommentDraft}
                          onChange={(e) => setCaseCommentDraft(e.target.value)}
                          placeholder="İşlem notu ekle..."
                          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddCaseComment}
                          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          Ekle
                        </button>
                      </div>

                      <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
                        <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          Döngüyü Kapat (Closed-Loop Resolution)
                        </div>
                        <textarea
                          rows={2}
                          value={resolutionDraft}
                          onChange={(e) => setResolutionDraft(e.target.value)}
                          placeholder="Müşteriye sağlanan çözüm özeti..."
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                        />
                        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <input type="checkbox" checked={sendVerSurvey} onChange={(e) => setSendVerSurvey(e.target.checked)} />
                          <span>Çözüm sonrası teyit anketi linki üret</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleCloseLoop}
                          className={`w-full py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}
                        >
                          Çözümü Kaydet &amp; Döngüyü Kapat
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                  Detaylarını görmek ve döngüyü kapatmak için soldan bir vaka seçin.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMPLOYEE EXPERIENCE (EX / eNPS) */}
      {activeTab === "ex" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Shield size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                  Anonimlik Kalkanı Aktif (Min. {exData?.min_anon_group_size || 5} Katılımcı Kuralı)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Çalışan yanıtları kimliksiz saklanır; {exData?.min_anon_group_size || 5} kişiden az yanıt veren departmanların skorları gizlilik gereği otomatik maskelenir.
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-slate-500">Kurum eNPS</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">{exData?.enps ?? "—"}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Departman Bazlı eNPS Kırılımı</h3>
              {(exData?.departments || []).length === 0 ? (
                <p className="text-xs text-slate-500">Henüz anonim çalışan yanıtı yok.</p>
              ) : (
                <div className="space-y-2">
                  {exData.departments.map((d, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{d.department}</div>
                        <div className="text-[11px] text-slate-500">{d.response_count} yanıt</div>
                      </div>
                      {d.masked_for_anonymity ? (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                          Gizlilik Maskeli (&lt;{exData.min_anon_group_size})
                        </span>
                      ) : (
                        <span className="font-black text-sm text-emerald-600 dark:text-emerald-400">eNPS: {d.enps}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Departmana Toplu Anonim Nabız Başlat</h3>
              <input
                type="text"
                value={exDeptInput}
                onChange={(e) => setExDeptInput(e.target.value)}
                placeholder="Departman adı (boş bırakırsanız tüm şirket)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
              {(exData?.surveys || []).length === 0 ? (
                <button
                  type="button"
                  onClick={handleSeedTemplates}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}
                >
                  Hazır Anonim eNPS Şablonunu Yükle
                </button>
              ) : (
                exData.surveys.map((sv) => (
                  <div key={sv.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{sv.title}</div>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => handleSendExBatch(sv.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold text-white shrink-0 cursor-pointer ${bg} ${hover}`}
                      >
                        Anonim Link Üret
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: REPUTATION HUB */}
      {activeTab === "reputation" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                İtibar &amp; Yorum Merkezi (Resmi API + Evrensel Webhook)
              </h2>
              <p className="text-xs text-slate-500">
                Google Haritalar, Instagram/Facebook yorumları, App Store/Google Play ve dış webhook yorumları tek gelen kutusunda
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Yorum Ekle / İçe Aktar
                </button>
              )}
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setSourceModalOpen(true)}
                  title="Yeni İtibar veya Rakip Kaynağı Ekle"
                  className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white shadow-sm cursor-pointer ${bg} ${hover}`}
                >
                  <Plus size={16} />
                </button>
              )}
            </div>
          </div>

          {sources.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sources.map((src) => (
                <div key={src.id} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">{src.name}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${src.is_competitor ? "bg-amber-500/15 text-amber-600" : `${lightBg} ${lightText}`}`}>
                        {src.is_competitor ? "Rakip" : PLATFORM_LABELS[src.platform] || src.platform}
                      </span>
                    </div>
                    {canDelete && (
                      <button type="button" onClick={() => setDeleteTarget({ kind: "source", id: src.id, title: src.name })} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg">
                    <span className="truncate text-slate-600 dark:text-slate-300">{src.webhook_url}</span>
                    <button type="button" onClick={() => copyText(`wh-${src.id}`, `${src.webhook_url}?secret=${src.webhook_secret}`)} className={`font-bold shrink-0 cursor-pointer ${text}`}>
                      {copiedKey === `wh-${src.id}` ? "Kopyalandı" : "Webhook Kopyala"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {reviews.filter((r) => !r.is_competitor).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                Henüz marka yorumu alınmadı. Webhook bağlayabilir veya &quot;Yorum Ekle / İçe Aktar&quot; ile AI yanıt ve analizini hemen test edebilirsiniz.
              </div>
            ) : (
              reviews.filter((r) => !r.is_competitor).map((rev) => (
                <div key={rev.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-xs text-slate-900 dark:text-white">{rev.author_name}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-black text-xs">
                        {rev.rating} <Star size={12} className="fill-amber-400" />
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                        {PLATFORM_LABELS[rev.platform] || rev.platform}
                      </span>
                      {(rev.ai_topics || []).map((tp, i) => (
                        <span key={i} className={`px-2 py-0.5 rounded text-[10px] font-bold ${lightBg} ${lightText}`}>{tp}</span>
                      ))}
                    </div>
                    {canWrite && !rev.linked_case_id && (
                      <button
                        type="button"
                        onClick={() => handleCreateCaseFromReview(rev)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        Vaka (Ticket) Aç
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{rev.review_text}</p>

                  {rev.reply_text ? (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-200">
                      <strong>Gönderilen Yanıt ({rev.replied_by}):</strong> {rev.reply_text}
                    </div>
                  ) : (
                    canWrite && (
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                          <MessageSquare size={12} className={text} /> AI Yanıt Önerisi (Düzenleyip Onaylayabilirsiniz):
                        </div>
                        <textarea
                          rows={2}
                          value={replyDrafts[rev.id] ?? rev.ai_suggested_reply}
                          onChange={(e) => setReplyDrafts((p) => ({ ...p, [rev.id]: e.target.value }))}
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyReview(rev)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer ${bg} ${hover}`}
                        >
                          Yanıtı Kaydet / Yayınla
                        </button>
                      </div>
                    )
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: COMPETITIVE INTELLIGENCE */}
      {activeTab === "competitive" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Marka &amp; Rakip Özellik Bazlı Kıyaslama (Competitive Intelligence)
              </h2>
              <p className="text-xs text-slate-500">
                Kendi markanız ve takip ettiğiniz rakiplerin AI özellik puanları (0–100) ve zayıf noktaları
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setReviewForm((p) => ({ ...p, is_competitor: true, brand_name: "Rakip A" }));
                  setReviewModalOpen(true);
                }}
                title="Rakip Yorumu Ekle"
                className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white shadow-sm cursor-pointer ${bg} ${hover}`}
              >
                <Plus size={16} />
              </button>
            )}
          </div>

          {(competitive?.brands || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              Kıyaslama matrisi için kendi markanız ve rakipler için yorum ekleyin veya Webhook bağlayın.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="p-3">Marka</th>
                    <th className="p-3">Yorum</th>
                    <th className="p-3">Ort. Yıldız</th>
                    <th className="p-3">Pozitif %</th>
                    {(competitive.attributes || []).map((a) => (
                      <th key={a} className="p-3">{a}</th>
                    ))}
                    <th className="p-3">Zayıf Nokta (AI)</th>
                  </tr>
                </thead>
                <tbody>
                  {competitive.brands.map((b, idx) => (
                    <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="p-3 font-extrabold text-slate-900 dark:text-white">
                        {b.brand_name}{" "}
                        <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] ${b.is_competitor ? "bg-amber-500/15 text-amber-600" : `${lightBg} ${lightText}`}`}>
                          {b.is_competitor ? "Rakip" : "Siz"}
                        </span>
                      </td>
                      <td className="p-3 font-mono">{b.review_count}</td>
                      <td className="p-3 font-black text-amber-500">{b.avg_rating}★</td>
                      <td className="p-3 font-bold text-emerald-600">%{b.positive_pct}</td>
                      {(competitive.attributes || []).map((a) => (
                        <td key={a} className="p-3 font-mono">
                          {b.attributes?.[a] !== undefined ? `${b.attributes[a]}/100` : "—"}
                        </td>
                      ))}
                      <td className="p-3 text-rose-600 dark:text-rose-400 font-semibold">
                        {(b.weakest_points || []).map((w) => `${w.attribute} (${w.score})`).join(", ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: Create Survey */}
      {surveyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateSurvey} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Yeni Anket Oluştur</h3>
              <button type="button" onClick={() => setSurveyModalOpen(false)} className="text-slate-400 cursor-pointer"><X size={16} /></button>
            </div>
            <input
              required
              type="text"
              placeholder="Anket başlığı (örn: Çağrı Sonu Memnuniyet Anketi)"
              value={surveyForm.title}
              onChange={(e) => setSurveyForm({ ...surveyForm, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="Kısa açıklama"
              value={surveyForm.description}
              onChange={(e) => setSurveyForm({ ...surveyForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={surveyForm.survey_type}
                onChange={(e) => setSurveyForm({ ...surveyForm, survey_type: e.target.value, is_anonymous: e.target.value.startsWith("ex_") })}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              >
                <option value="cx_nps">Müşteri NPS + CSAT (Dallanan)</option>
                <option value="cx_ces">Müşteri Çaba Skoru (CES)</option>
                <option value="ex_enps">Çalışan Deneyimi (Anonim eNPS)</option>
              </select>
              <select
                value={surveyForm.auto_trigger}
                onChange={(e) => setSurveyForm({ ...surveyForm, auto_trigger: e.target.value })}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              >
                <option value="call_end">Tetik: Çağrı Sonu Otomatik</option>
                <option value="chat_end">Tetik: WhatsApp/Chat Sonu</option>
                <option value="manual">Tetik: Manuel / Kampanya</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={surveyForm.low_score_auto_case} onChange={(e) => setSurveyForm({ ...surveyForm, low_score_auto_case: e.target.checked })} />
              <span>Düşük puanda (NPS ≤ 6 veya CSAT ≤ 2) otomatik Kapalı Döngü Vaka aç</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSurveyModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer">Vazgeç</button>
              <button type="submit" className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}>Kaydet</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Send Invite */}
      {inviteModalSurvey && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSendInvite} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Anket Davet Linki Üret / Gönder</h3>
              <button type="button" onClick={() => setInviteModalSurvey(null)} className="text-slate-400 cursor-pointer"><X size={16} /></button>
            </div>
            <input
              type="text"
              placeholder="Alıcı Adı (opsiyonel)"
              value={inviteForm.recipient_name}
              onChange={(e) => setInviteForm({ ...inviteForm, recipient_name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Telefon (WhatsApp) veya E-posta"
              value={inviteForm.recipient_contact}
              onChange={(e) => setInviteForm({ ...inviteForm, recipient_contact: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <select
              value={inviteForm.channel}
              onChange={(e) => setInviteForm({ ...inviteForm, channel: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option value="web">Sadece Tek Kullanımlık Web Linki Üret</option>
              <option value="whatsapp">WhatsApp ile Gönder</option>
              <option value="email">E-Posta (SMTP) ile Gönder</option>
            </select>
            {inviteResult?.survey_url && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 text-xs">
                <div className="font-mono break-all text-emerald-700 dark:text-emerald-300">{inviteResult.survey_url}</div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => copyText("inv", inviteResult.survey_url)} className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer">
                    {copiedKey === "inv" ? <Check size={12} /> : <Copy size={12} />} Kopyala
                  </button>
                  <a href={inviteResult.survey_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-sky-600">
                    <ExternalLink size={12} /> Önizle / Test Et
                  </a>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInviteModalSurvey(null)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer">Kapat</button>
              <button type="submit" className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}>Üret &amp; Gönder</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Create Case */}
      {caseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateCase} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Yeni Kapalı Döngü Vaka</h3>
              <button type="button" onClick={() => setCaseModalOpen(false)} className="text-slate-400 cursor-pointer"><X size={16} /></button>
            </div>
            <input required type="text" placeholder="Vaka başlığı" value={caseForm.title} onChange={(e) => setCaseForm({ ...caseForm, title: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="Müşteri adı" value={caseForm.customer_name} onChange={(e) => setCaseForm({ ...caseForm, customer_name: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
              <input type="text" placeholder="Telefon" value={caseForm.customer_phone} onChange={(e) => setCaseForm({ ...caseForm, customer_phone: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="Departman" value={caseForm.assigned_department} onChange={(e) => setCaseForm({ ...caseForm, assigned_department: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
              <input type="number" min={1} max={168} placeholder="SLA (Saat)" value={caseForm.sla_hours} onChange={(e) => setCaseForm({ ...caseForm, sla_hours: Number(e.target.value) })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            </div>
            <textarea rows={2} placeholder="Şikayet / detay..." value={caseForm.description} onChange={(e) => setCaseForm({ ...caseForm, description: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCaseModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer">Vazgeç</button>
              <button type="submit" className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}>Vaka Aç</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Create Reputation Source */}
      {sourceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateSource} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">İtibar / Rakip Kaynağı Ekle</h3>
              <button type="button" onClick={() => setSourceModalOpen(false)} className="text-slate-400 cursor-pointer"><X size={16} /></button>
            </div>
            <input required type="text" placeholder="Kaynak adı (örn: İstanbul Şube Google Maps)" value={sourceForm.name} onChange={(e) => setSourceForm({ ...sourceForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            <input type="text" placeholder="Marka adı" value={sourceForm.brand_name} onChange={(e) => setSourceForm({ ...sourceForm, brand_name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            <select value={sourceForm.platform} onChange={(e) => setSourceForm({ ...sourceForm, platform: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs">
              {Object.entries(PLATFORM_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={sourceForm.is_competitor} onChange={(e) => setSourceForm({ ...sourceForm, is_competitor: e.target.checked })} />
              <span>Bu kaynak bir Rakip Markaya aittir (Rakip Kıyaslama)</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSourceModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer">Vazgeç</button>
              <button type="submit" className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}>Kaydet</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Import / Add Review */}
      {reviewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleImportReview} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Yorum Ekle &amp; AI Analiz Et</h3>
              <button type="button" onClick={() => setReviewModalOpen(false)} className="text-slate-400 cursor-pointer"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required type="text" placeholder="Marka adı" value={reviewForm.brand_name} onChange={(e) => setReviewForm({ ...reviewForm, brand_name: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
              <input type="text" placeholder="Yazar adı" value={reviewForm.author_name} onChange={(e) => setReviewForm({ ...reviewForm, author_name: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={reviewForm.platform} onChange={(e) => setReviewForm({ ...reviewForm, platform: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs">
                {Object.entries(PLATFORM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs">
                {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{r} Yıldız</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={reviewForm.is_competitor} onChange={(e) => setReviewForm({ ...reviewForm, is_competitor: e.target.checked })} />
              <span>Rakip Marka Yorumu</span>
            </label>
            <textarea required rows={3} placeholder="Yorum metni..." value={reviewForm.review_text} onChange={(e) => setReviewForm({ ...reviewForm, review_text: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer">Vazgeç</button>
              <button type="submit" className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${bg} ${hover}`}>Analiz Et &amp; Kaydet</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Kaydı Sil"
        message={`"${deleteTarget?.title || ""}" kaydını silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
