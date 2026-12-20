import React, { useState, useEffect } from "react";
import { Plus, Trash2, Edit2, Check, X, Coffee, Save, CheckCircle, Palette } from "lucide-react";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import { useTheme } from "../../utils/theme";

const CURATED_COLORS = [
  { name: "Turuncu", hex: "#f59e0b" },
  { name: "Mavi", hex: "#3b82f6" },
  { name: "Yeşil", hex: "#10b981" },
  { name: "Kızıl/Pembe", hex: "#ec4899" },
  { name: "Mor", hex: "#8b5cf6" },
  { name: "Kırmızı", hex: "#ef4444" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "İndigo", hex: "#6366f1" }
];

export default function BreakDefinitions({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const [breaks, setBreaks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  // Delete confirmation
  const [deleteTargetId, setDeleteTargetId] = useState(null);

  // New break form states
  const [name, setName] = useState("");
  const [color, setColor] = useState("#f59e0b");
  const [customColor, setCustomColor] = useState("");
  const [maxDurationMinutes, setMaxDurationMinutes] = useState(0);
  const [dailyQuotaMinutes, setDailyQuotaMinutes] = useState(0);
  const [countsAsBreak, setCountsAsBreak] = useState(true);
  const [dailyPoolMinutes, setDailyPoolMinutes] = useState(0);
  const [poolSaving, setPoolSaving] = useState(false);
  const [poolSaved, setPoolSaved] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [editMaxDuration, setEditMaxDuration] = useState(0);
  const [editDailyQuota, setEditDailyQuota] = useState(0);
  const [editCountsAsBreak, setEditCountsAsBreak] = useState(true);

  const API_BASE = `${window.location.protocol}//${backendHost}`;

  useEffect(() => {
    fetchBreaks();
    fetch(`${API_BASE}/api/settings/breaks/policy`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.daily_pool_minutes !== undefined) {
          setDailyPoolMinutes(Number(data.daily_pool_minutes) || 0);
        }
      })
      .catch(() => {});
  }, []);

  const handleSavePool = async () => {
    setPoolSaving(true);
    try {
      const val = Math.max(0, Math.min(720, parseInt(dailyPoolMinutes, 10) || 0));
      const res = await fetch(`${API_BASE}/api/settings/breaks/policy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daily_pool_minutes: val })
      });
      if (res.ok) {
        setDailyPoolMinutes(val);
        setPoolSaved(true);
        setTimeout(() => setPoolSaved(false), 3000);
      }
    } catch (err) {
      console.error("Mola havuzu kaydedilemedi:", err);
    } finally {
      setPoolSaving(false);
    }
  };

  const fetchBreaks = () => {
    setLoading(true);
    fetch(`${API_BASE}/api/settings/breaks`)
      .then((res) => res.json())
      .then((data) => {
        setBreaks(Array.isArray(data) ? data : (data?.breaks || []));
      })
      .catch((err) => console.error("Molalar yüklenemedi:", err))
      .finally(() => setLoading(false));
  };

  const handleSaveAll = async (updatedBreaks) => {
    try {
      const res = await fetch(`${API_BASE}/api/settings/breaks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedBreaks)
      });
      if (res.ok) {
        const data = await res.json();
        setBreaks(Array.isArray(data?.breaks) ? data.breaks : (Array.isArray(data) ? data : updatedBreaks));
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      }
    } catch (err) {
      console.error("Mola ayarları kaydedilemedi:", err);
    }
  };

  const handleAddBreak = (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    const chosenColor = customColor ? customColor : color;
    const newId = breaks.length > 0 ? Math.max(...breaks.map(b => b.id || 0)) + 1 : 1;
    const newBreak = {
      id: newId,
      name: name.trim(),
      color: chosenColor,
      max_duration_minutes: Math.max(0, parseInt(maxDurationMinutes, 10) || 0),
      daily_quota_minutes: Math.max(0, parseInt(dailyQuotaMinutes, 10) || 0),
      counts_as_break: Boolean(countsAsBreak)
    };

    const newBreaksList = [...breaks, newBreak];
    setBreaks(newBreaksList);
    setName("");
    setCustomColor("");
    setMaxDurationMinutes(0);
    setDailyQuotaMinutes(0);
    setCountsAsBreak(true);
    handleSaveAll(newBreaksList);
  };

  const handleDeleteBreak = (id) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteBreak = () => {
    if (deleteTargetId) {
      const filtered = breaks.filter((b) => b.id !== deleteTargetId);
      setBreaks(filtered);
      handleSaveAll(filtered);
      setDeleteTargetId(null);
    }
  };

  const startEdit = (b) => {
    setEditingId(b.id);
    setEditName(b.name);
    setEditColor(b.color);
    setEditMaxDuration(b.max_duration_minutes || 0);
    setEditDailyQuota(b.daily_quota_minutes || 0);
    setEditCountsAsBreak(b.counts_as_break !== false);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
    setEditColor("");
    setEditMaxDuration(0);
    setEditDailyQuota(0);
  };

  const saveEdit = (id) => {
    if (!editName.trim()) return;
    const updated = breaks.map((b) => {
      if (b.id === id) {
        return {
          ...b,
          name: editName.trim(),
          color: editColor,
          max_duration_minutes: Math.max(0, parseInt(editMaxDuration, 10) || 0),
          daily_quota_minutes: Math.max(0, parseInt(editDailyQuota, 10) || 0),
          counts_as_break: Boolean(editCountsAsBreak)
        };
      }
      return b;
    });
    setBreaks(updated);
    setEditingId(null);
    handleSaveAll(updated);
  };

  return (
    <div className="w-full space-y-6">
      {/* Title Card */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 ${lightBg} ${text} rounded-xl`}>
            <Coffee size={20} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-wider">MOLA TANIMLARI &amp; AUX STATÜLERİ</h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Temsilci mola/statü tiplerini, tek seferlik sınırları, günlük kotaları ve ortak mola havuzuna dahil olup olmayacağını yönetin.
            </p>
          </div>
        </div>
        <div className={`flex flex-wrap items-center gap-2.5 p-3 rounded-xl border ${borderLight} ${lightBg}`}>
          <div>
            <label className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Günlük Ortak Mola Havuzu (Dk)
            </label>
            <span className="text-[9px] text-slate-500 dark:text-slate-400">
              0 = Kapalı • Dolunca yönetici onayına düşer
            </span>
          </div>
          <input
            type="number"
            min={0}
            max={720}
            value={dailyPoolMinutes}
            onChange={(e) => setDailyPoolMinutes(e.target.value)}
            placeholder="90"
            className={`w-20 text-xs font-mono font-bold px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
          />
          <button
            type="button"
            onClick={handleSavePool}
            disabled={poolSaving}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white ${bg} ${hover} shadow-sm transition-all disabled:opacity-50`}
          >
            <Save size={13} />
            <span>{poolSaved ? "Kaydedildi" : "Kaydet"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add New Break Card */}
        <div className="lg:col-span-1 p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm h-fit">
          <h4 className="font-bold text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wider pb-3 border-b border-slate-100 dark:border-slate-800/60 mb-4">
            Yeni Mola Tipi Ekle
          </h4>
          <form onSubmit={handleAddBreak} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                Mola Adı
              </label>
              <input
                type="text"
                placeholder="Örn: Kahve Molası, Yemek Arası"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} dark:focus:ring-rose-400/25 transition-all`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Tek Sefer Maks (Dk)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0 = Sınırsız"
                  value={maxDurationMinutes}
                  onChange={(e) => setMaxDurationMinutes(e.target.value)}
                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-[9px] text-slate-400">0 = Sınırsız (Aşım uyarısı)</span>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Günlük Kota (Dk)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0 = Sınırsız"
                  value={dailyQuotaMinutes}
                  onChange={(e) => setDailyQuotaMinutes(e.target.value)}
                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                />
                <span className="text-[9px] text-slate-400">0 = Sınırsız (Kota engeli)</span>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 cursor-pointer">
              <input
                type="checkbox"
                checked={countsAsBreak}
                onChange={(e) => setCountsAsBreak(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <div>
                <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Mola Kotasına &amp; Toplamına Dahil Et
                </span>
                <span className="block text-[9px] text-slate-400 leading-snug">
                  Yemek / İhtiyaç gibi gerçek molalarda açık bırakın. İşlem, Eğitim, Toplantı gibi iş içi (AUX) statülerde kapatın.
                </span>
              </div>
            </label>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                Renk Seçimi
              </label>
              <div className="grid grid-cols-4 gap-2 mb-3">
                {CURATED_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      setColor(c.hex);
                      setCustomColor("");
                    }}
                    className={`h-7 rounded-lg border flex items-center justify-center transition-all ${
                      color === c.hex && !customColor
                        ? "border-slate-800 dark:border-slate-200 scale-105"
                        : "border-transparent hover:scale-102"
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                  >
                    {color === c.hex && !customColor && (
                      <Check size={14} className="text-white drop-shadow-md" />
                    )}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[9px] font-semibold text-slate-400 dark:text-slate-500 mb-1">
                  Veya Renk Paleti / Özel Renk Kodu (HEX)
                </label>
                {(() => {
                  const rawHex = String(customColor || color || "#f59e0b").trim();
                  const effectiveHex = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex : (color || "#f59e0b");
                  return (
                    <div className="flex items-center gap-2">
                      <label
                        title={`Renk Paletinden Özel Renk Seç (${effectiveHex})`}
                        className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/60 cursor-pointer shrink-0 shadow-sm transition-all"
                      >
                        <Palette size={13} className={text} />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: effectiveHex }}
                        />
                        <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200">
                          Palet
                        </span>
                        <input
                          type="color"
                          value={effectiveHex}
                          onChange={(e) => {
                            const picked = e.target.value;
                            setColor(picked);
                            setCustomColor(picked);
                          }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </label>
                      <input
                        type="text"
                        placeholder="#f59e0b"
                        value={customColor}
                        onChange={(e) => {
                          const v = e.target.value;
                          setCustomColor(v);
                          if (/^#[0-9a-fA-F]{6}$/.test(v.trim())) {
                            setColor(v.trim());
                          }
                        }}
                        className="flex-1 text-xs font-mono px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  );
                })()}
              </div>
            </div>

            <button
              type="submit"
              className={`w-full flex items-center justify-center gap-1.5 py-2.5 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm`}
            >
              <Plus size={14} />
              <span>Listeye Ekle</span>
            </button>
          </form>
        </div>

        {/* Breaks List Column */}
        <div className="lg:col-span-2 p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/60 mb-4">
              <h4 className="font-bold text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Mola Tanımları Listesi
              </h4>
              {success && (
                <span className="text-[10px] text-primary dark:text-emerald-400 font-bold flex items-center gap-1 animate-pulse">
                  <CheckCircle size={12} /> Değişiklikler Kaydedildi
                </span>
              )}
            </div>

            {loading ? (
              <div className="text-center py-10 text-xs text-slate-500">Yükleniyor...</div>
            ) : breaks.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-xl text-slate-500 text-xs">
                Mola tanımı bulunmuyor. Sol taraftan yeni bir tane ekleyin.
              </div>
            ) : (
              <div className="space-y-2">
                {breaks.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 hover:bg-slate-50 dark:hover:bg-slate-950/40 transition-colors"
                  >
                    {editingId === b.id ? (
                      <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Mola Adı"
                          className="flex-1 text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400">Maks(Dk):</span>
                          <input
                            type="number"
                            min={0}
                            value={editMaxDuration}
                            onChange={(e) => setEditMaxDuration(e.target.value)}
                            className="w-16 text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400">Kota(Dk):</span>
                          <input
                            type="number"
                            min={0}
                            value={editDailyQuota}
                            onChange={(e) => setEditDailyQuota(e.target.value)}
                            className="w-16 text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={editCountsAsBreak}
                            onChange={(e) => setEditCountsAsBreak(e.target.checked)}
                          />
                          <span>Mola Havuzu</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <label
                            title={`Renk Paletinden Renk Seç (${editColor || "#f59e0b"})`}
                            className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/60 cursor-pointer shrink-0 shadow-sm transition-all"
                          >
                            <Palette size={12} className={text} />
                            <span
                              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(String(editColor || "")) ? editColor : "#f59e0b" }}
                            />
                            <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200">
                              Palet
                            </span>
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(String(editColor || "")) ? editColor : "#f59e0b"}
                              onChange={(e) => setEditColor(e.target.value)}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                          </label>
                          <button
                            onClick={() => saveEdit(b.id)}
                            className="p-1.5 bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-400 rounded-lg hover:scale-105 cursor-pointer"
                            title="Kaydet"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="p-1.5 bg-slate-50 dark:bg-slate-800 text-slate-500 rounded-lg hover:scale-105 cursor-pointer"
                            title="İptal"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className="h-3 w-3 rounded-full border border-slate-200/20 shadow-sm shrink-0"
                            style={{ backgroundColor: b.color }}
                          />
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{b.name}</span>
                          {Number(b.max_duration_minutes) > 0 && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Maks: {b.max_duration_minutes} dk
                            </span>
                          )}
                          {Number(b.daily_quota_minutes) > 0 && (
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                              Günlük Kota: {b.daily_quota_minutes} dk
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            b.counts_as_break !== false
                              ? `${lightBg} ${lightText} ${borderLight}`
                              : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300/70 dark:border-slate-700"
                          }`}>
                            {b.counts_as_break !== false ? "Mola Havuzu" : "İş İçi / AUX"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => startEdit(b)}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 rounded-lg"
                            title="Düzenle"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleDeleteBreak(b.id)}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-primary dark:hover:text-primary rounded-lg"
                            title="Sil"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={!!deleteTargetId}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteBreak}
        title="Mola Tipini Sil"
        message="Seçilen mola tanımını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
      />
    </div>
  );
}
