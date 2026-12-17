import React from "react";
import { ShieldAlert, Lock, X, Gauge } from "lucide-react";
import { useTheme } from "../../utils/theme";

export default function LicenseQuotaModal({
  isOpen,
  onClose,
  label = "Kaynak",
  used = 0,
  limit = 0,
  tenantName = "",
}) {
  const { bg, hover } = useTheme();
  if (!isOpen) return null;

  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-5 pb-3">
          <div className="flex items-center gap-3.5">
            <div className="relative flex items-center justify-center w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 shrink-0">
              <span className="absolute inset-0 rounded-2xl bg-amber-400/20 animate-ping" style={{ animationDuration: "2.4s" }} />
              <ShieldAlert size={22} className="text-amber-600 dark:text-amber-400 relative z-10" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Lisans Kotası Doldu
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tenantName ? `${tenantName} • ` : ""}Yeni kayıt ekleme limiti aşıldı
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Kapat"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-3 space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>{label}</strong> için tanımlı lisans adetiniz dolmuştur. Mevcut kayıtları düzenleyebilir veya silebilirsiniz; yeni kayıt ekleyebilmek için lisans kotanızın yükseltilmesi gerekmektedir.
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                <Gauge size={14} className="text-amber-500" />
                {label} Kullanımı
              </span>
              <span className="font-mono font-extrabold text-rose-600 dark:text-rose-400">
                {used} / {limit}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Lock size={11} />
                Kalan Hak: <strong>0</strong>
              </span>
              <span>Doluluk: %{pct}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-slate-50/70 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all ${bg} ${hover}`}
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
}
