import React, { useState, useEffect } from "react";
import {
  Bot,
  Save,
  CheckCircle,
  Plus,
  Trash2,
  Zap,
  MessageSquare,
  History,
  RefreshCw,
  Copy,
  Check,
  Radio,
  FileText,
  Sparkles,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";

const DEFAULT_PRESETS = [
  {
    id: "wp-1",
    title: "İndirim / Sadakat Teklifi",
    category: "Satış",
    text: "Müşteriye mevcut paketinde %10 sadakat indirimi tanımlayabileceğimizi nazikçe ilet.",
  },
  {
    id: "wp-2",
    title: "KVKK Onayı Teyit Et",
    category: "Uyumluluk",
    text: "Görüşmeye devam etmeden önce müşteriden KVKK aydınlatma ve ses kayıt onayını net şekilde tekrar al.",
  },
  {
    id: "wp-3",
    title: "Sakinleştir & Temsilciye Aktar",
    category: "Kriz",
    text: "Müşterinin hassasiyetini anladığını belirterek özür dile ve uzman canlı temsilciye aktaracağını söyle.",
  },
  {
    id: "wp-4",
    title: "Fiyat & Detay Doğrula",
    category: "Bilgi",
    text: "Verdiğin fiyat ve kampanya bilgisini kısaca özetleyerek müşteriden anlaşıldığına dair teyit al.",
  },
];

export default function WhisperSettings({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();

  const [settings, setSettings] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [copiedId, setCopiedId] = useState("");

  // New preset composer
  const [showAddPreset, setShowAddPreset] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Satış");
  const [newText, setNewText] = useState("");
  const [deleteTargetId, setDeleteTargetId] = useState(null);

  const API_BASE = `${window.location.protocol}//${backendHost}`;

  const fetchHistory = async (showSpin = false) => {
    if (showSpin) setHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/whisper/history?limit=30`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
      }
    } catch (err) {
      console.error("[WhisperSettings] History load error:", err);
    } finally {
      if (showSpin) setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetch(`${API_BASE}/api/settings/pbx`)
      .then((res) => res.json())
      .then((data) => {
        if (data) {
          setSettings({
            ...data,
            auto_whisper_enabled: data.auto_whisper_enabled !== false,
            whisper_priority_mode: data.whisper_priority_mode || "gentle",
            whisper_save_to_transcript: data.whisper_save_to_transcript !== false,
            whisper_presets:
              Array.isArray(data.whisper_presets) && data.whisper_presets.length > 0
                ? data.whisper_presets
                : DEFAULT_PRESETS,
          });
        }
      })
      .catch((err) => console.error("[WhisperSettings] Load error:", err));

    fetchHistory(true);
  }, [backendHost]);

  const persistSettings = async (nextSettings) => {
    if (!nextSettings) return;
    setLoading(true);
    setSuccess(false);
    try {
      const res = await fetch(`${API_BASE}/api/settings/pbx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextSettings),
      });
      if (res.ok) {
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      }
    } catch (err) {
      console.error("[WhisperSettings] Save error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = () => persistSettings(settings);

  const handleAddPreset = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newText.trim() || !settings) return;
    const created = {
      id: `wp-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory || "Genel",
      text: newText.trim(),
    };
    const next = {
      ...settings,
      whisper_presets: [...(settings.whisper_presets || []), created],
    };
    setSettings(next);
    setNewTitle("");
    setNewText("");
    setShowAddPreset(false);
    await persistSettings(next);
  };

  const confirmDeletePreset = async () => {
    if (!deleteTargetId || !settings) return;
    const next = {
      ...settings,
      whisper_presets: (settings.whisper_presets || []).filter((p) => p.id !== deleteTargetId),
    };
    setSettings(next);
    setDeleteTargetId(null);
    await persistSettings(next);
  };

  const handleCopyPreset = (p) => {
    navigator.clipboard?.writeText(p.text);
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(""), 1500);
  };

  if (!settings) {
    return (
      <div className="text-center py-12 text-xs text-slate-400 dark:text-slate-500 font-bold animate-pulse">
        AI Fısıldama ayarları yükleniyor...
      </div>
    );
  }

  const presets = Array.isArray(settings.whisper_presets) ? settings.whisper_presets : [];
  const historyItems = Array.isArray(historyData?.items) ? historyData.items : [];

  return (
    <div className="flex flex-col gap-6 text-slate-800 dark:text-slate-100 w-full animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className={`p-3 ${lightBg} ${text} border ${borderLight} rounded-2xl shrink-0`}>
            <Bot size={22} />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              AI Fısıldama Yönetimi (Whispering)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Süpervizörlerin canlı çağrı sırasında yapay zeka asistanına anlık direktif iletmesini, hazır sufle şablonlarını ve denetim geçmişini yönetin.
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <span
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1.5 ${
              settings.auto_whisper_enabled
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
            }`}
          >
            <Radio size={12} className={settings.auto_whisper_enabled ? "animate-pulse" : ""} />
            {settings.auto_whisper_enabled ? "Servis Aktif" : "Devre Dışı"}
          </span>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Bugün Gönderilen Sufle</p>
            <p className="text-2xl font-black text-slate-800 dark:text-white mt-1">
              {historyData?.today_whispers ?? 0}
            </p>
          </div>
          <div className={`w-10 h-10 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center`}>
            <Zap size={18} />
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Hazır Sufle Şablonu</p>
            <p className="text-2xl font-black text-slate-800 dark:text-white mt-1">{presets.length}</p>
          </div>
          <div className={`w-10 h-10 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center`}>
            <Sparkles size={18} />
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Kayıtlı AI Temsilci</p>
            <p className="text-2xl font-black text-slate-800 dark:text-white mt-1">
              {historyData?.active_ai_agents ?? 0}
            </p>
          </div>
          <div className={`w-10 h-10 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center`}>
            <Bot size={18} />
          </div>
        </div>
      </div>

      {/* Main Policy & Behavior Card */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm space-y-6">
        {/* Master Toggle */}
        <div className="flex items-center justify-between gap-6">
          <div className="space-y-1">
            <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              AI Fısıldama Servisi Durumu
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Açık olduğunda yetkili süpervizörler Canlı İzleme / Wallboard ekranından aktif AI görüşmelerine arka planda anlık direktif gönderebilir.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettings((prev) => ({ ...prev, auto_whisper_enabled: !prev.auto_whisper_enabled }))}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none shrink-0 cursor-pointer ${
              settings.auto_whisper_enabled ? bg : "bg-slate-200 dark:bg-slate-800"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
                settings.auto_whisper_enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Injection Priority Mode */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div>
            <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              Direktif Enjeksiyon Modu
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Süpervizör tarafından iletilen suflelerin Gemini Live oturumuna hangi öncelik tonuyla aktarılacağını belirleyin.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                id: "gentle",
                title: "Doğal Akışa Yedir (Standart)",
                desc: "AI, müşterinin cümlesi bittiğinde direktifi konuşmanın doğal akışını bozmadan uygular.",
              },
              {
                id: "immediate",
                title: "Anında Uygula (Yüksek Öncelik)",
                desc: "AI, bir sonraki ilk yanıtında süpervizör direktifini öncelikli kural olarak hemen uygular.",
              },
            ].map((mode) => {
              const active = (settings.whisper_priority_mode || "gentle") === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, whisper_priority_mode: mode.id }))}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    active
                      ? `${lightBg} ${border} ring-1 ${ring}`
                      : "bg-slate-50/50 dark:bg-slate-950/30 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-extrabold ${active ? text : "text-slate-800 dark:text-slate-200"}`}>
                      {mode.title}
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        active ? `${border} ${bg}` : "border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-snug">
                    {mode.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Transcript Audit Toggle */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-6">
          <div className="space-y-1">
            <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <FileText size={14} className={text} />
              Çağrı Dökümünde (Transkript) Sakla
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Açık olduğunda her süpervizör suflesi veritabanına kaydedilir ve görüşme dökümünde denetim amaçlı görüntülenir.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                whisper_save_to_transcript: !prev.whisper_save_to_transcript,
              }))
            }
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none shrink-0 cursor-pointer ${
              settings.whisper_save_to_transcript ? bg : "bg-slate-200 dark:bg-slate-800"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
                settings.whisper_save_to_transcript ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Save Bar */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className={`flex items-center gap-2 px-5 py-2.5 ${bg} ${hover} text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50`}
          >
            <Save size={14} />
            <span>{loading ? "Kaydediliyor..." : "Ayarları Kaydet"}</span>
          </button>

          {success && (
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
              <CheckCircle size={14} />
              <span>AI fısıldama ayarları kaydedildi.</span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Supervisor Whisper Presets */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <MessageSquare size={15} className={text} />
              Hazır Süpervizör Sufle Şablonları
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Canlı çağrı sırasında hızlıca kullanılacak standart süpervizör direktiflerini tanımlayın.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddPreset((v) => !v)}
            className={`${bg} ${hover} text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer`}
            title="Yeni Sufle Şablonu Ekle"
          >
            <Plus size={16} />
          </button>
        </div>

        {showAddPreset && (
          <form
            onSubmit={handleAddPreset}
            className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Şablon Başlığı
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Örn: Ek İndirim Yetkisi"
                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Kategori
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                >
                  <option value="Satış">Satış</option>
                  <option value="Uyumluluk">Uyumluluk</option>
                  <option value="Kriz">Kriz</option>
                  <option value="Bilgi">Bilgi</option>
                  <option value="Genel">Genel</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                AI Asistanına Fısıldanacak Direktif Metni
              </label>
              <textarea
                required
                rows={2}
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder="Örn: Müşteriye mevcut teklifte %15 peşin ödeme indirimi sunabileceğimizi söyle."
                className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddPreset(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                className={`px-4 py-1.5 rounded-xl text-xs font-bold ${bg} ${hover} text-white transition cursor-pointer`}
              >
                Şablonu Ekle
              </button>
            </div>
          </form>
        )}

        {presets.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl">
            Henüz hazır sufle şablonu eklenmemiş. Sağ üstteki + butonu ile yeni şablon oluşturabilirsiniz.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {presets.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{p.title}</span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                      {p.category || "Genel"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyPreset(p)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Direktifi Kopyala"
                    >
                      {copiedId === p.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(p.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                      title="Şablonu Sil"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{p.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Audit Log of Sent Whispers */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <History size={15} className={text} />
              Son Fısıldama (Sufle) Denetim Geçmişi
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Canlı AI görüşmeleri sırasında süpervizörler tarafından gönderilen son direktif kayıtları.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchHistory(true)}
            disabled={historyLoading}
            className={`px-3 py-1.5 rounded-xl border ${borderLight} ${lightBg} ${text} text-[11px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition cursor-pointer disabled:opacity-50`}
          >
            <RefreshCw size={12} className={historyLoading ? "animate-spin" : ""} />
            <span>Yenile</span>
          </button>
        </div>

        {historyItems.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl">
            Henüz canlı görüşmede gönderilmiş bir AI fısıldama kaydı bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b border-slate-200 dark:border-slate-800 ${lightBg}`}>
                  <th className={`p-3 text-[10px] font-extrabold uppercase tracking-wider ${text}`}>Tarih / Saat</th>
                  <th className={`p-3 text-[10px] font-extrabold uppercase tracking-wider ${text}`}>Arayan</th>
                  <th className={`p-3 text-[10px] font-extrabold uppercase tracking-wider ${text}`}>AI Temsilci</th>
                  <th className={`p-3 text-[10px] font-extrabold uppercase tracking-wider ${text}`}>İletilen Direktif</th>
                </tr>
              </thead>
              <tbody>
                {historyItems.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800/70 text-xs">
                    <td className="p-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{row.timestamp_tr}</td>
                    <td className="p-3 font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{row.caller_number}</td>
                    <td className="p-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">{row.agent_name}</td>
                    <td className="p-3 text-slate-700 dark:text-slate-200">{row.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDeletePreset}
        title="Sufle Şablonunu Sil"
        message="Bu hazır süpervizör sufle şablonunu silmek istediğinize emin misiniz?"
      />
    </div>
  );
}
