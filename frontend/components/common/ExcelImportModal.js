import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Info,
  FileUp,
  Table2
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import {
  EXCEL_IMPORT_TEMPLATES,
  downloadExcelImportTemplate
} from "../../utils/excelImportTemplates";

/**
 * Merkezi Excel (.xlsx) İçe Aktarma Rehberi & Dosya Yükleme Modalı.
 * Her ekran kendi templateKey değerini vererek:
 *  - Beklenen dosya formatını (.xlsx)
 *  - Sütun adlarını, zorunluluk durumlarını ve örnek değerleri
 *  - O ekrana özel tek tıkla "Örnek Şablon İndir (.xlsx)" butonunu
 *  - Sürükle-bırak / dosya seçerek doğrudan içe aktarma alanını
 * tek bir tutarlı arayüzde sunar.
 */
export default function ExcelImportModal({
  isOpen,
  onClose,
  templateKey,
  templateOverride = null,
  onImportFile,
  isImporting = false
}) {
  const { bg, hover, text, border, lightBg, lightText, borderLight } = useTheme();
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState("");
  const [downloadingSample, setDownloadingSample] = useState(false);
  const inputRef = useRef(null);

  const template = templateOverride || EXCEL_IMPORT_TEMPLATES[templateKey];

  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null);
      setFileError("");
      setDragActive(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }, [isOpen, templateKey]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !isImporting) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isImporting, onClose]);

  if (!isOpen || !template) return null;

  const validateAndPickFile = (file) => {
    setFileError("");
    if (!file) return;
    const lower = String(file.name || "").toLowerCase();
    if (!lower.endsWith(".xlsx")) {
      setSelectedFile(null);
      setFileError(
        "Lütfen yalnızca .xlsx formatında Excel dosyası seçin. Eski .xls veya .csv dosyalarını Excel'de 'Farklı Kaydet > Excel Çalışma Kitabı (.xlsx)' şeklinde kaydedebilir veya yukarıdan örnek şablonu indirebilirsiniz."
      );
      return;
    }
    setSelectedFile(file);
  };

  const handleInputChange = (e) => {
    const f = e.target.files?.[0];
    validateAndPickFile(f);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const f = e.dataTransfer?.files?.[0];
    validateAndPickFile(f);
  };

  const handleDownloadSample = async () => {
    setDownloadingSample(true);
    try {
      await downloadExcelImportTemplate(template);
    } catch (err) {
      console.error("[ExcelImportModal] Sample template download error:", err);
      setFileError("Örnek şablon oluşturulurken bir hata oluştu.");
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleStartImport = () => {
    if (!selectedFile || isImporting) return;
    const fileToSend = selectedFile;
    onClose?.();
    // Mevcut handleImportExcel(e) işleyicileriyle %100 geriye dönük uyumlu çağrı
    if (typeof onImportFile === "function") {
      onImportFile(fileToSend);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const requiredCount = (template.columns || []).filter((c) => c.required).length;

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isImporting) onClose?.();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`h-10 w-10 rounded-xl ${lightBg} ${lightText} border ${borderLight} flex items-center justify-center shrink-0`}>
              <FileSpreadsheet size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {template.title}
                </h3>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${lightBg} ${lightText} ${borderLight}`}>
                  .xlsx (Excel)
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {template.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isImporting && onClose?.()}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Kapat"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Top Action Strip: Format Info + Download Sample Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-lg ${lightBg} ${lightText} shrink-0 mt-0.5`}>
                <Table2 size={16} />
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Hazır Şablon ile Hızlı Başlayın
                </div>
                <div>
                  Dosya formatı: <strong>Excel (.xlsx)</strong> — İlk satır sütun başlıkları olmalı, veriler 2. satırdan başlamalıdır.
                  Toplam <strong>{template.columns.length} sütun</strong> ({requiredCount} zorunlu).
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              disabled={downloadingSample}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all shrink-0 cursor-pointer disabled:opacity-60 ${bg} ${hover}`}
            >
              <Download size={14} />
              <span>{downloadingSample ? "Hazırlanıyor..." : "Örnek Dosyayı İndir (.xlsx)"}</span>
            </button>
          </div>

          {/* Column Guide Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Sütun Yapısı &amp; Beklenen Bilgiler
              </h4>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Örnek şablonda 2. sekmede de açıklamalar yer alır
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300 w-[28%]">Sütun Başlığı</th>
                      <th className="py-2 px-2.5 font-bold text-slate-600 dark:text-slate-300 w-[14%]">Durum</th>
                      <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300">Açıklama</th>
                      <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300 w-[24%]">Örnek</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {template.columns.map((col, idx) => (
                      <tr
                        key={col.header || idx}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2 px-3 font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {col.header}
                        </td>
                        <td className="py-2 px-2.5">
                          {col.required ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                              Zorunlu
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                              Opsiyonel
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                          {col.desc}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                          {col.example || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Notes */}
          {Array.isArray(template.notes) && template.notes.length > 0 && (
            <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Info size={14} className={text} />
                <span>İçe Aktarma Notları</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[11.5px] text-slate-600 dark:text-slate-400">
                {template.notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* File Dropzone */}
          <div>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleInputChange}
            />
            <div
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={`relative rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-all ${
                dragActive
                  ? `${border} ${lightBg}`
                  : selectedFile
                    ? `${border} bg-slate-50/80 dark:bg-slate-800/60`
                    : "border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/40 dark:bg-slate-800/30"
              }`}
            >
              {selectedFile ? (
                <div className="flex items-center justify-between gap-3 text-left">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-10 w-10 rounded-xl ${lightBg} ${lightText} border ${borderLight} flex items-center justify-center shrink-0`}>
                      <CheckCircle2 size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatBytes(selectedFile.size)} • İçe aktarmaya hazır (değiştirmek için tıklayın)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFile(null);
                      if (inputRef.current) inputRef.current.value = "";
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors shrink-0"
                  >
                    Kaldır
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-1.5 py-1">
                  <div className={`h-10 w-10 rounded-xl ${lightBg} ${lightText} flex items-center justify-center`}>
                    <FileUp size={20} />
                  </div>
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Doldurduğunuz <span className={text}>.xlsx</span> dosyasını buraya sürükleyin veya seçmek için tıklayın
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500">
                    Yalnızca Microsoft Excel (.xlsx) dosyaları desteklenir
                  </div>
                </div>
              )}
            </div>

            {fileError && (
              <div className="mt-2.5 flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{fileError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => !isImporting && onClose?.()}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={!selectedFile || isImporting}
            onClick={handleStartImport}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${bg} ${hover}`}
          >
            <Upload size={14} />
            <span>{isImporting ? "İçe Aktarılıyor..." : "İçe Aktarmayı Başlat"}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
