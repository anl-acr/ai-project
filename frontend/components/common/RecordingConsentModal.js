import React, { useState, useEffect } from "react";
import { ShieldAlert, Headphones, Download, X, CheckCircle2, Phone, User, Calendar } from "lucide-react";
import { useTheme } from "../../utils/theme";

const QUICK_REASONS = [
  "Kalite Kontrol",
  "Müşteri Şikayeti",
  "Eğitim / Koçluk",
  "Operasyonel İnceleme",
];

export default function RecordingConsentModal({
  isOpen,
  mode = "play", // "play" | "download"
  callInfo = null, // { callId, callerNumber, conversant, callDate, sourceReport, segment }
  onConfirm,
  onCancel,
}) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const [selectedReason, setSelectedReason] = useState("");
  const [customNote, setCustomNote] = useState("");

  useEffect(() => {
    if (isOpen) {
      setSelectedReason("");
      setCustomNote("");
    }
  }, [isOpen, callInfo?.callId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isDownload = mode === "download";
  const effectiveReason = [selectedReason, customNote.trim()].filter(Boolean).join(" — ");

  return (
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${lightBg} ${borderLight} border flex items-center justify-center shrink-0`}>
              {isDownload ? (
                <Download size={18} className={text} />
              ) : (
                <Headphones size={18} className={text} />
              )}
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isDownload ? "Ses Kaydı İndirme Onayı" : "Ses Kaydı Dinleme Onayı"}
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                KVKK &amp; Erişim Denetim Bilgilendirmesi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition cursor-pointer"
            title="Vazgeç"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Mandatory Warning Banner */}
          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 flex items-start gap-3">
            <ShieldAlert size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong className="block font-extrabold mb-0.5">
                {isDownload
                  ? "Ses kaydını indirmek istediğinizi onaylayın."
                  : "Ses kaydını dinlemek istediğinizi onaylayın."}
              </strong>
              Onayınız (kullanıcı adınız, tarih/saat, IP adresiniz ve erişilen çağrı bilgisi) KVKK ve güvenlik denetimi kapsamında kayıt altına alınarak <strong>Ses Kaydı Erişim &amp; Dinleme Raporu</strong>&apos;nda raporlanacaktır.
            </div>
          </div>

          {/* Call Context Summary */}
          {callInfo && (
            <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 grid grid-cols-2 gap-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Phone size={13} className="text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Numara</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100 truncate block">
                    {callInfo.callerNumber || "-"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <User size={13} className="text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Görüşen</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate block">
                    {callInfo.conversant || "-"}
                  </span>
                </div>
              </div>
              {callInfo.callDate && (
                <div className="col-span-2 flex items-center gap-2 min-w-0 pt-1 border-t border-slate-200/60 dark:border-slate-800/70">
                  <Calendar size={13} className="text-slate-400 shrink-0" />
                  <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                    {callInfo.callDate}
                  </span>
                  {callInfo.sourceReport && (
                    <span className={`ml-auto px-2 py-0.5 rounded-md text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                      {callInfo.sourceReport}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Optional Access Purpose */}
          <div className="space-y-2">
            <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Erişim Nedeni (Opsiyonel)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((r) => {
                const active = selectedReason === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedReason(active ? "" : r)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      active
                        ? `${bg} text-white border-transparent shadow-sm`
                        : "bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="İsteğe bağlı kısa açıklama..."
              className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={() => onConfirm?.(effectiveReason)}
            className={`px-5 py-2 rounded-xl text-xs font-extrabold ${bg} ${hover} text-white shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer`}
          >
            <CheckCircle2 size={14} />
            <span>{isDownload ? "Onayla ve İndir" : "Onayla ve Dinle"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
