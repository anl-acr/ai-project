import React, { useState, useEffect, useCallback } from "react";
import {
  Bug,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  EyeOff,
  Search,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  Terminal,
  Globe,
  Server,
  Clock,
  X,
  FlaskConical,
  Download,
  RotateCcw
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import TablePagination from "../ui/TablePagination";
import InfoTooltip from "../common/InfoTooltip";
import { formatLocalYmd } from "../../utils/dateUtils";

function buildApiBase(backendHost) {
  if (typeof window === "undefined") return `http://${backendHost || "localhost:8000"}`;
  const proto = window.location.protocol || "http:";
  const host = backendHost || window.location.host;
  if (host.startsWith("http://") || host.startsWith("https://")) return host.replace(/\/+$/, "");
  return `${proto}//${host}`;
}

const STATUS_META = {
  open: {
    label: "Açık",
    cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25"
  },
  investigating: {
    label: "İnceleniyor",
    cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25"
  },
  resolved: {
    label: "Çözüldü",
    cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
  },
  ignored: {
    label: "Yoksayıldı",
    cls: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/25"
  }
};

const SEVERITY_META = {
  critical: {
    label: "Kritik",
    cls: "bg-rose-600 text-white"
  },
  error: {
    label: "Hata",
    cls: "bg-orange-500/15 text-orange-600 dark:text-orange-400"
  },
  warning: {
    label: "Uyarı",
    cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400"
  }
};

export default function ErrorCenterPanel({ backendHost = "localhost:8000", userPermissions = [] }) {
  const { bg, hover, text, ring, lightBg, borderLight } = useTheme();
  const apiBase = buildApiBase(backendHost);

  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("*") ||
    userPermissions.includes("error_center:write");
  const canDelete =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("*") ||
    userPermissions.includes("error_center:delete");

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({});
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState([]);

  // Detail modal
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeDetail, setActiveDetail] = useState(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [copiedStack, setCopiedStack] = useState(false);

  // Custom Delete Confirmation Modal
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type: 'single'|'purge', id?, scope?, title, desc }

  const [toast, setToast] = useState(null);
  const showToast = (msg, kind = "success") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchErrors = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({
          status: statusFilter,
          severity: severityFilter,
          source: sourceFilter,
          search: searchTerm.trim(),
          limit: "150",
          offset: "0"
        });
        const res = await fetch(`${apiBase}/api/system/errors?${params.toString()}`);
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `HTTP ${res.status}`);
        }
        const data = await res.json();
        setSummary(data.summary || {});
        setItems(data.items || []);
        setTotal(data.total || 0);
        setSelectedIds([]);
      } catch (err) {
        showToast(`Hata kayıtları yüklenemedi: ${err.message}`, "error");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiBase, statusFilter, severityFilter, sourceFilter, searchTerm]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchErrors();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchErrors]);

  const openDetailModal = async (itemId) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/system/errors/${itemId}`);
      if (!res.ok) throw new Error("Hata detayı alınamadı");
      const data = await res.json();
      setActiveDetail(data);
      setResolutionNote(data.resolution_note || "");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpdateStatus = async (errorId, nextStatus, note = undefined) => {
    if (!canWrite) return;
    try {
      const body = { status: nextStatus };
      if (note !== undefined) body.resolution_note = note;
      const res = await fetch(`${apiBase}/api/system/errors/${errorId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Durum güncellenemedi");
      }
      const data = await res.json();
      if (activeDetail && activeDetail.id === errorId) {
        setActiveDetail(data.item);
      }
      await fetchErrors(true);
      showToast(`Hata durumu "${STATUS_META[nextStatus]?.label || nextStatus}" olarak güncellendi.`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleBulkStatus = async (nextStatus) => {
    if (!canWrite || selectedIds.length === 0) return;
    try {
      const res = await fetch(`${apiBase}/api/system/errors/bulk-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, status: nextStatus })
      });
      if (!res.ok) throw new Error("Toplu güncelleme başarısız");
      const data = await res.json();
      await fetchErrors(true);
      showToast(`${data.updated} hata kaydı güncellendi.`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleCreateTestError = async () => {
    if (!canWrite) return;
    try {
      const res = await fetch(`${apiBase}/api/system/errors/test`, { method: "POST" });
      if (!res.ok) throw new Error("Test hatası oluşturulamadı");
      await fetchErrors(true);
      showToast("Doğrulama test hatası kaydedildi.");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm || !canDelete) return;
    try {
      if (deleteConfirm.type === "single") {
        const res = await fetch(`${apiBase}/api/system/errors/${deleteConfirm.id}`, {
          method: "DELETE"
        });
        if (!res.ok) throw new Error("Hata kaydı silinemedi");
        if (activeDetail?.id === deleteConfirm.id) setActiveDetail(null);
        await fetchErrors(true);
        showToast("Hata kaydı kalıcı olarak silindi.");
      } else if (deleteConfirm.type === "purge") {
        const res = await fetch(`${apiBase}/api/system/errors/purge`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: deleteConfirm.scope })
        });
        if (!res.ok) throw new Error("Temizleme başarısız");
        const data = await res.json();
        await fetchErrors(true);
        showToast(`${data.deleted_count} hata kaydı temizlendi.`);
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleteConfirm(null);
    }
  };

  const handleExportJson = () => {
    try {
      const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nornia-error-center-${formatLocalYmd()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast("Dışa aktarma başarısız.", "error");
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((it) => it.id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const copyStackTrace = () => {
    if (!activeDetail) return;
    const textToCopy = [
      `[${activeDetail.error_code}] ${activeDetail.error_type}: ${activeDetail.message}`,
      `Endpoint: ${activeDetail.http_method} ${activeDetail.endpoint} (HTTP ${activeDetail.status_code})`,
      `Tekrar: ${activeDetail.occurrence_count} | Kullanıcı: ${activeDetail.user_label} | IP: ${activeDetail.client_ip}`,
      "",
      activeDetail.stack_trace || "(Stack trace yok)"
    ].join("\n");
    navigator.clipboard?.writeText(textToCopy);
    setCopiedStack(true);
    setTimeout(() => setCopiedStack(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[130] px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2.5 ${
            toast.kind === "error"
              ? "bg-rose-950/95 border-rose-500/40 text-rose-100"
              : "bg-emerald-950/95 border-emerald-500/40 text-emerald-100"
          }`}
        >
          {toast.kind === "error" ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header + KPI Summary */}
      <div className={"p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm " + borderLight}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={"w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 " + lightBg + " " + text}>
              <Bug size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Merkezi Hata Yönetim Merkezi (Error Center)
                </h3>
                <InfoTooltip
                  title="Merkezi Hata Yönetimi"
                  text="Backend yakalanmamış istisnaları (500/Exception) ve Frontend React/JS çalışma zamanı hatalarını SHA-256 parmak iziyle (fingerprint) gruplar, tekrar sayısını takip eder ve çözüm yaşam döngüsünü yönetmenizi sağlar."
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Backend API &amp; Frontend tarayıcı hatalarını tek merkezden izleyin, stack trace inceleyin ve çözüm durumunu takip edin.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canWrite && (
              <button
                type="button"
                onClick={handleCreateTestError}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FlaskConical size={14} className={text} />
                <span>Test Hatası</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download size={14} />
              <span>JSON</span>
            </button>
            {canDelete && (summary.resolved_count > 0 || summary.ignored_count > 0) && (
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirm({
                    type: "purge",
                    scope: "resolved_and_ignored",
                    title: "Çözülen & Yoksayılan Hataları Temizle",
                    desc: "Durumu 'Çözüldü' veya 'Yoksayıldı' olan tüm hata grupları kalıcı olarak silinecektir. Devam etmek istiyor musunuz?"
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold"
              >
                <Trash2 size={14} />
                <span>Çözülenleri Temizle</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchErrors(true)}
              title="Hataları Yenile"
              className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Açık Hata Grupları</span>
              <Bug size={14} className="text-rose-500" />
            </div>
            <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {summary.open_count ?? 0}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              İnceleniyor: {summary.investigating_count ?? 0} | Çözüldü: {summary.resolved_count ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Kritik (Açık)</span>
              <AlertOctagon size={14} className="text-rose-600" />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {summary.critical_open_count ?? 0}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Acil aksiyon gerektiren 500 / crash
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Son 24 Saat Tekrar</span>
              <Clock size={14} className={text} />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {(summary.last_24h_occurrences ?? 0).toLocaleString("tr-TR")}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Toplam benzersiz grup: {summary.total_groups ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>Kaynak Dağılımı</span>
              <Server size={14} className={text} />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {summary.backend_count ?? 0} / {summary.frontend_count ?? 0}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Backend API / Frontend UI
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Bulk Action Bar */}
      <div className={"p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-3 " + borderLight}>
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Hata kodu (ERR-...), mesaj, endpoint, IP veya kullanıcı ara..."
              className={"w-full pl-9 pr-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " + ring}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              <option value="all">Tüm Durumlar</option>
              <option value="open">Açık</option>
              <option value="investigating">İnceleniyor</option>
              <option value="resolved">Çözüldü</option>
              <option value="ignored">Yoksayıldı</option>
            </select>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              <option value="all">Tüm Önem Düzeyleri</option>
              <option value="critical">Kritik</option>
              <option value="error">Hata</option>
              <option value="warning">Uyarı</option>
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              <option value="all">Tüm Kaynaklar</option>
              <option value="backend">Backend API</option>
              <option value="frontend">Frontend UI</option>
              <option value="sip">SIP / Santral</option>
              <option value="worker">Arka Plan İşçisi</option>
            </select>
          </div>
        </div>

        {/* Bulk Actions when checkboxes selected */}
        {canWrite && selectedIds.length > 0 && (
          <div className={"px-3.5 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 " + lightBg}>
            <span className={"text-xs font-extrabold " + text}>
              {selectedIds.length} hata grubu seçildi
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkStatus("investigating")}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold"
              >
                İnceleniyor İşaretle
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus("resolved")}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
              >
                Çözüldü İşaretle
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus("ignored")}
                className="px-3 py-1 rounded-lg bg-slate-600 hover:bg-slate-500 text-white text-[11px] font-bold"
              >
                Yoksay
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Grouped Errors Table */}
      <div className={"rounded-2xl bg-white dark:bg-slate-900 border shadow-sm overflow-hidden " + borderLight}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={items.length > 0 && selectedIds.length === items.length}
                    onChange={toggleSelectAll}
                    className="rounded"
                  />
                </th>
                <th className="py-3 px-3">Hata &amp; Mesaj</th>
                <th className="py-3 px-3">Kaynak</th>
                <th className="py-3 px-3">Önem</th>
                <th className="py-3 px-3 text-center">Tekrar</th>
                <th className="py-3 px-3">Durum</th>
                <th className="py-3 px-3">Son Görülme</th>
                <th className="py-3 px-3 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Hata kayıtları yükleniyor...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <CheckCircle2 size={28} className="text-emerald-500/70" />
                      <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
                        Filtreye uyan hata kaydı bulunmuyor
                      </div>
                      <div className="text-xs">
                        Sistem temiz çalışıyor. Doğrulama için sağ üstten &ldquo;Test Hatası&rdquo; oluşturabilirsiniz.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                (() => {
                  const safeErrPage = Math.min(listPage, Math.max(1, Math.ceil(items.length / listPageSize)));
                  const pagedItems = items.slice((safeErrPage - 1) * listPageSize, safeErrPage * listPageSize);
                  return pagedItems.map((row) => {
                  const stMeta = STATUS_META[row.status] || STATUS_META.open;
                  const sevMeta = SEVERITY_META[row.severity] || SEVERITY_META.error;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => openDetailModal(row.id)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td
                        className="py-3 px-3"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(row.id)}
                          onChange={() => toggleSelectOne(row.id)}
                          className="rounded"
                        />
                      </td>
                      <td className="py-3 px-3 max-w-md">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {row.error_code}
                          </span>
                          <span className="font-extrabold text-slate-900 dark:text-white truncate">
                            {row.error_type}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {row.message}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 truncate mt-0.5">
                          {row.http_method ? `${row.http_method} ` : ""}
                          {row.endpoint || "/"}
                          {row.status_code ? ` · HTTP ${row.status_code}` : ""}
                          {row.user_label ? ` · ${row.user_label}` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          {row.source === "frontend" ? (
                            <Globe size={12} className="text-sky-500" />
                          ) : (
                            <Server size={12} className={text} />
                          )}
                          {row.source === "frontend" ? "Frontend" : row.source === "backend" ? "Backend" : row.source}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${sevMeta.cls}`}>
                          {sevMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-black text-slate-800 dark:text-slate-100">
                          {row.occurrence_count}x
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${stMeta.cls}`}>
                          {stMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[11px] text-slate-500 font-mono">
                        {row.last_seen ? new Date(row.last_seen).toLocaleString("tr-TR") : "-"}
                      </td>
                      <td
                        className="py-3 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {canWrite && row.status !== "resolved" && (
                            <button
                              type="button"
                              title="Çözüldü İşaretle"
                              onClick={() => handleUpdateStatus(row.id, "resolved")}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10"
                            >
                              <CheckCircle2 size={14} />
                            </button>
                          )}
                          {canWrite && row.status !== "ignored" && (
                            <button
                              type="button"
                              title="Yoksay"
                              onClick={() => handleUpdateStatus(row.id, "ignored")}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-500/10"
                            >
                              <EyeOff size={14} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              title="Sil"
                              onClick={() =>
                                setDeleteConfirm({
                                  type: "single",
                                  id: row.id,
                                  title: "Hata Kaydını Sil",
                                  desc: `${row.error_code} (${row.error_type}) hata grubu kalıcı olarak silinecektir. Devam etmek istiyor musunuz?`
                                })
                              }
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                });
                })()
              )}
            </tbody>
          </table>
        </div>
        {items.length > 0 && (
          <TablePagination
            currentPage={Math.min(listPage, Math.max(1, Math.ceil(items.length / listPageSize)))}
            totalItems={items.length}
            pageSize={listPageSize}
            onPageChange={setListPage}
            onPageSizeChange={(sz) => {
              setListPageSize(sz);
              setListPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="hata"
          />
        )}
      </div>

      {/* ERROR DETAIL & STACK TRACE INSPECTOR MODAL */}
      {(activeDetail || detailLoading) && (
        <div className="fixed inset-0 z-[115] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {detailLoading && !activeDetail ? (
              <div className="p-10 text-center text-xs text-slate-400">Hata detayı yükleniyor...</div>
            ) : (
              activeDetail && (
                <>
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {activeDetail.error_code}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                            (SEVERITY_META[activeDetail.severity] || SEVERITY_META.error).cls
                          }`}
                        >
                          {(SEVERITY_META[activeDetail.severity] || SEVERITY_META.error).label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            (STATUS_META[activeDetail.status] || STATUS_META.open).cls
                          }`}
                        >
                          {(STATUS_META[activeDetail.status] || STATUS_META.open).label}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {activeDetail.occurrence_count} kez tekrarlandı
                        </span>
                      </div>
                      <h4 className="text-base font-extrabold text-slate-900 dark:text-white mt-1.5 break-all">
                        {activeDetail.error_type}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 break-words">
                        {activeDetail.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveDetail(null)}
                      className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="p-5 overflow-y-auto space-y-4 text-xs">
                    {/* Metadata Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Endpoint</div>
                        <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200 break-all mt-0.5">
                          {activeDetail.http_method} {activeDetail.endpoint || "-"}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Kullanıcı &amp; IP</div>
                        <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200 break-all mt-0.5">
                          {activeDetail.user_label || "-"} ({activeDetail.client_ip || "-"})
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">İlk Görülme</div>
                        <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                          {activeDetail.first_seen
                            ? new Date(activeDetail.first_seen).toLocaleString("tr-TR")
                            : "-"}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Son Görülme</div>
                        <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                          {activeDetail.last_seen
                            ? new Date(activeDetail.last_seen).toLocaleString("tr-TR")
                            : "-"}
                        </div>
                      </div>
                    </div>

                    {/* Stack Trace */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <Terminal size={13} /> Yığın İzi (Stack Trace)
                        </span>
                        <button
                          type="button"
                          onClick={copyStackTrace}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                        >
                          {copiedStack ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          <span>{copiedStack ? "Kopyalandı" : "Kopyala"}</span>
                        </button>
                      </div>
                      <pre className="p-3.5 rounded-xl bg-slate-950 text-rose-200/90 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-64 whitespace-pre-wrap border border-slate-800">
                        {activeDetail.stack_trace || "Bu olay için stack trace kaydedilmemiş."}
                      </pre>
                    </div>

                    {/* Request Context JSON */}
                    {activeDetail.request_context && Object.keys(activeDetail.request_context).length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                          İstek &amp; Bağlam Bilgisi (Sanitize Edilmiş)
                        </span>
                        <pre className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 font-mono text-[11px] overflow-x-auto max-h-40 border border-slate-200 dark:border-slate-800">
                          {JSON.stringify(activeDetail.request_context, null, 2)}
                        </pre>
                      </div>
                    )}

                    {/* Resolution Note */}
                    {canWrite && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                          Çözüm / İnceleme Notu
                        </label>
                        <textarea
                          rows={2}
                          value={resolutionNote}
                          onChange={(e) => setResolutionNote(e.target.value)}
                          placeholder="Hatanın kök nedeni veya alınan aksiyon hakkında not yazın..."
                          className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Modal Action Footer */}
                  <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-400">
                      Fingerprint: <span className="font-mono">{activeDetail.fingerprint}</span>
                    </div>
                    {canWrite && (
                      <div className="flex flex-wrap items-center gap-2">
                        {activeDetail.status !== "open" && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(activeDetail.id, "open", resolutionNote)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <RotateCcw size={13} />
                            <span>Yeniden Aç</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(activeDetail.id, "investigating", resolutionNote)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                        >
                          İnceleniyor
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(activeDetail.id, "ignored", resolutionNote)}
                          className="px-3 py-1.5 rounded-xl bg-slate-600 hover:bg-slate-500 text-white text-xs font-bold"
                        >
                          Yoksay
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(activeDetail.id, "resolved", resolutionNote)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          Çözüldü Olarak Kaydet
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION MODAL */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[125] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 transition-opacity">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-center space-y-4 transform transition-all">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center relative">
              <span className="absolute inset-0 rounded-2xl bg-rose-500/20 animate-ping opacity-30" />
              <AlertTriangle size={28} className="text-rose-600 dark:text-rose-400 relative" />
            </div>
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                {deleteConfirm.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                {deleteConfirm.desc}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-colors"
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
