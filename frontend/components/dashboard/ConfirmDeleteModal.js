import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, AlertTriangle } from "lucide-react";

export default function ConfirmDeleteModal({
  isOpen,
  onClose,
  onCancel,
  onConfirm,
  title = "Kaydı Sil",
  message,
  description,
  confirmText = "Sil",
  cancelText = "Vazgeç",
  loading = false,
  isLoading = false
}) {
  const handleClose = onClose || onCancel;
  const isBusy = Boolean(loading || isLoading);
  const displayMessage =
    message ||
    description ||
    "Bu kaydı silmek istediğinize emin misiniz? Bu işlem geri alınamaz.";

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !isBusy && typeof handleClose === "function") {
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isBusy, handleClose]);

  if (!isOpen) return null;
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      data-no-info-collapse="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy && typeof handleClose === "function") {
          handleClose();
        }
      }}
      className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 transition-all duration-300"
    >
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-950/20">
          <h3 className="text-xs font-bold text-slate-700 dark:text-white uppercase tracking-wider">
            {title}
          </h3>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => !isBusy && typeof handleClose === "function" && handleClose()}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-500 rounded-2xl animate-pulse">
            <AlertTriangle size={28} />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-800 dark:text-white">İşlemi Onaylayın</h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
              {displayMessage}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="px-6 pb-6 pt-2 flex gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => !isBusy && typeof handleClose === "function" && handleClose()}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => !isBusy && typeof onConfirm === "function" && onConfirm()}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-all shadow-sm shadow-rose-600/10 cursor-pointer disabled:opacity-50"
          >
            {isBusy ? "Siliniyor..." : confirmText}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
