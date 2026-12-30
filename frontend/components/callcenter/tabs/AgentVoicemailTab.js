import React, { useState, useEffect, useCallback } from "react";
import {
  Voicemail,
  PhoneCall,
  Download,
  Trash2,
  CheckCircle2,
  MailOpen,
  Mail,
  RefreshCw,
  Search,
  Clock,
  Calendar,
  AlertTriangle,
  Headphones,
  Play,
  FileText,
  X,
  Copy,
  Check
} from "lucide-react";
import { useTheme } from "../../../utils/theme";
import { findContactByPhone, maskPhoneLast4 } from "../../../utils/contactUtils";
import WaveformAudioPlayer from "../../common/WaveformAudioPlayer";
import TablePagination from "../../ui/TablePagination";

export default function AgentVoicemailTab({
  backendHost = "localhost:8000",
  currentUser,
  callPanelPerms = {},
  onUnreadCountChange
}) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();

  const myExt = String(currentUser?.extension || "").trim();
  const maskPhoneNumbers = Boolean(callPanelPerms?.maskPhoneNumbers);
  const canListenRecords = callPanelPerms?.canListenRecords !== false;
  const [actionError, setActionError] = useState("");

  const buildAuthedAudioUrl = (rawUrl) => {
    if (typeof window === "undefined") return rawUrl;
    const sep = rawUrl.includes("?") ? "&" : "?";
    const q = new URLSearchParams();
    const tid = localStorage.getItem("active_tenant_id");
    const tok = localStorage.getItem("nornia_auth_token") || sessionStorage.getItem("nornia_auth_token");
    if (tid) q.set("tenant_id", tid);
    if (tok) q.set("auth_token", tok);
    const qs = q.toString();
    return qs ? `${rawUrl}${sep}${qs}` : rawUrl;
  };

  const [messages, setMessages] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [loadedDurations, setLoadedDurations] = useState({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMode, setFilterMode] = useState("all"); // "all" | "unread"
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [activePopup, setActivePopup] = useState(null); // { vm, type: "audio" | "text" }
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  useEffect(() => {
    if (!activePopup) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setActivePopup(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePopup]);

  const handleCopyTranscript = async (textVal) => {
    const clean = String(textVal || "").trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 1600);
    } catch (_) {}
  };

  const getApiBase = () => {
    const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";
    const host =
      backendHost ||
      (typeof window !== "undefined" ? `${window.location.hostname}:8000` : "localhost:8000");
    return `${protocol}//${host}`;
  };

  const syncUnreadBadge = useCallback(
    (count) => {
      setUnreadCount(count);
      if (typeof onUnreadCountChange === "function") {
        onUnreadCountChange(count);
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("VOICEMAIL_UNREAD_UPDATED", { detail: count }));
      }
    },
    [onUnreadCountChange]
  );

  const fetchVoicemails = useCallback(
    async (silent = false) => {
      if (silent && typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch(
          `${getApiBase()}/api/agent/voicemail?extension=${encodeURIComponent(myExt)}&t=${Date.now()}`
        );
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
          setMessages((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
          const unread =
            typeof data?.unread_count === "number"
              ? data.unread_count
              : list.filter((m) => !m.is_read).length;
          syncUnreadBadge(unread);
        }
      } catch (err) {
        console.error("Voicemail fetch error:", err);
      } finally {
        if (!silent) setLoading(false);
        setRefreshing(false);
      }
    },
    [backendHost, myExt, syncUnreadBadge]
  );

  useEffect(() => {
    const fetchContactsAndDirectory = async () => {
      try {
        const base = getApiBase();
        const [cRes, dRes] = await Promise.all([
          fetch(`${base}/api/contacts`),
          fetch(`${base}/api/agent/directory`)
        ]);
        if (cRes.ok) {
          const cData = await cRes.json();
          setContacts(Array.isArray(cData) ? cData : []);
        }
        if (dRes.ok) {
          const dData = await dRes.json();
          setDirectory(Array.isArray(dData) ? dData : []);
        }
      } catch (e) {}
    };
    fetchContactsAndDirectory();
    fetchVoicemails(false);
    const interval = setInterval(() => fetchVoicemails(true), 15000);
    return () => clearInterval(interval);
  }, [fetchVoicemails]);

  const handleToggleRead = async (vm, nextRead) => {
    setActionError("");
    try {
      const res = await fetch(`${getApiBase()}/api/voicemail/${vm.id}/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_read: nextRead })
      });
      if (res.ok) {
        setMessages((prev) => {
          const updated = prev.map((item) =>
            String(item.id) === String(vm.id) ? { ...item, is_read: nextRead } : item
          );
          syncUnreadBadge(updated.filter((m) => !m.is_read).length);
          return updated;
        });
      } else {
        const err = await res.json().catch(() => ({}));
        setActionError(err?.detail || `Sesli mesaj durumu güncellenemedi (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error("Voicemail mark read error:", err);
      setActionError("Sesli mesaj güncellenirken bağlantı hatası oluştu.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError("");
    try {
      const res = await fetch(`${getApiBase()}/api/voicemail/${deleteTarget.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setMessages((prev) => {
          const updated = prev.filter((item) => String(item.id) !== String(deleteTarget.id));
          syncUnreadBadge(updated.filter((m) => !m.is_read).length);
          return updated;
        });
        setDeleteTarget(null);
      } else {
        const err = await res.json().catch(() => ({}));
        setActionError(err?.detail || `Sesli mesaj silinemedi (HTTP ${res.status}).`);
        setDeleteTarget(null);
      }
    } catch (err) {
      console.error("Voicemail delete error:", err);
      setActionError("Sesli mesaj silinirken bağlantı hatası oluştu.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadVoicemail = async (vm) => {
    if (!canListenRecords) return;
    setActionError("");
    try {
      const res = await fetch(`${getApiBase()}/api/voicemail/${vm.id}/audio?download=1`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setActionError(err?.detail || `Ses dosyası indirilemedi (HTTP ${res.status}).`);
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sesli_posta_${vm.id}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setActionError("Ses dosyası indirilirken bağlantı hatası oluştu.");
    }
  };

  const isDialableCaller = (num) => {
    const clean = String(num || "").trim();
    if (!clean) return false;
    const low = clean.toLowerCase();
    if (low === "anonim" || low === "bilinmeyen" || low === "unknown" || low === "anonymous") return false;
    return /\d/.test(clean);
  };

  const handleCallback = (callerNumber) => {
    if (!isDialableCaller(callerNumber)) return;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("TRIGGER_CALL", { detail: callerNumber }));
    }
  };

  const formatDuration = (secs) => {
    const total = Math.max(0, Number(secs) || 0);
    const m = Math.floor(total / 60)
      .toString()
      .padStart(2, "0");
    const s = Math.floor(total % 60)
      .toString()
      .padStart(2, "0");
    return `${m}:${s}`;
  };

  const formatTimestamp = (iso) => {
    if (!iso) return "-";
    try {
      const normalized =
        !String(iso).endsWith("Z") && !String(iso).includes("+") ? `${iso}Z` : String(iso);
      const dt = new Date(normalized);
      if (isNaN(dt.getTime())) return String(iso);
      return dt.toLocaleString("tr-TR", {
        timeZone: "Europe/Istanbul",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return String(iso);
    }
  };

  const filteredMessages = messages.filter((vm) => {
    if (filterMode === "unread" && vm.is_read) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLocaleLowerCase("tr-TR").trim();
      const num = String(vm.caller_number || "").toLowerCase();
      const matched = findContactByPhone(vm.caller_number, contacts, directory);
      const name = String(vm.caller_name || matched?.displayName || "").toLocaleLowerCase("tr-TR");
      return num.includes(q) || name.includes(q);
    }
    return true;
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMode, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredMessages.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedMessages = filteredMessages.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  return (
    <div className="w-full h-full bg-slate-50/70 dark:bg-slate-950/40 p-5 md:p-6 overflow-y-auto">
      <div className="max-w-5xl mx-auto space-y-5">
        {actionError && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError("")} className="font-bold opacity-75 hover:opacity-100">
              Kapat
            </button>
          </div>
        )}
        {/* Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className={`p-3 rounded-2xl ${lightBg} ${text}`}>
              <Voicemail size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Sesli Posta Kutusu
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${lightBg} ${text} border ${borderLight}`}
                >
                  Dahili {myExt}
                </span>
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500 text-white">
                    {unreadCount} Okunmamış
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Bırakılan sesli mesajları doğrudan tarayıcıdan dinleyebilir, indirebilir veya masa telefonunuzdan{" "}
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">*97</span> tuşlayarak erişebilirsiniz.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filterMode === "all"
                    ? `${bg} text-white shadow-sm`
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Tümü ({messages.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("unread")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filterMode === "unread"
                    ? `${bg} text-white shadow-sm`
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Okunmamış ({unreadCount})
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setRefreshing(true);
                fetchVoicemails(false);
              }}
              disabled={refreshing}
              title="Sesli Postaları Yenile"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Arayan numara veya kişi adına göre filtrele..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
          />
        </div>

        {/* Content List */}
        {loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-12 text-center">
            <RefreshCw size={24} className={`mx-auto mb-3 animate-spin ${text}`} />
            <p className="text-xs font-semibold text-slate-500">Sesli mesajlar yükleniyor...</p>
          </div>
        ) : filteredMessages.length === 0 ? (
          <div
            className={`bg-white dark:bg-slate-900 border ${borderLight} rounded-2xl shadow-sm p-12 text-center`}
          >
            <div className={`w-14 h-14 rounded-2xl ${lightBg} ${text} flex items-center justify-center mx-auto mb-4`}>
              <Voicemail size={28} />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              {filterMode === "unread"
                ? "Okunmamış sesli mesajınız bulunmuyor"
                : "Sesli posta kutunuz şu anda boş"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Cevapsız kalan veya yönlendirilen aramalarda bırakılan sesli mesajlar burada listelenir.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {paginatedMessages.map((vm) => {
              const rawCaller = vm.caller_number || "Anonim";
              const displayCaller = maskPhoneLast4(rawCaller, maskPhoneNumbers);
              const matchedContact = findContactByPhone(rawCaller, contacts, directory);
              const resolvedCallerName = vm.caller_name || matchedContact?.displayName || "";
              const audioSrc = buildAuthedAudioUrl(`${getApiBase()}/api/voicemail/${vm.id}/audio`);
              const resolvedDuration =
                loadedDurations[vm.id] ||
                Number(vm.duration || vm.duration_seconds || 0) ||
                0;

              return (
                <div
                  key={vm.id}
                  className={`px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border transition-all shadow-sm ${
                    !vm.is_read
                      ? `${border} ring-1 ${ring}`
                      : "border-slate-200/80 dark:border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left: Full Caller Name + Full Phone Number + Metadata (Never Truncated) */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          !vm.is_read
                            ? `${bg} text-white shadow-sm`
                            : `${lightBg} ${text} border ${borderLight}`
                        }`}
                      >
                        <Headphones size={17} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {resolvedCallerName || displayCaller}
                          </span>
                          {resolvedCallerName && (
                            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                              {displayCaller}
                            </span>
                          )}
                          {!vm.is_read ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white leading-none shrink-0">
                              YENİ
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 leading-none shrink-0">
                              <CheckCircle2 size={10} />
                              Dinlendi
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 flex-wrap">
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <Calendar size={11} />
                            {formatTimestamp(vm.created_at)}
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums whitespace-nowrap">
                            <Clock size={11} />
                            {formatDuration(resolvedDuration)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Uniform Icon-Only Action Group (Dinle + Metin + Geri Ara + Okundu + İndir + Sil) */}
                    <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap justify-end">
                      {canListenRecords && (
                        <button
                          type="button"
                          onClick={() => {
                            setActivePopup({ vm, type: "audio" });
                            if (!vm.is_read) handleToggleRead(vm, true);
                          }}
                          title="Sesli Mesajı Dinle"
                          aria-label="Sesli Mesajı Dinle"
                          className={`h-9 w-9 rounded-xl ${bg} ${hover} text-white flex items-center justify-center shadow-sm transition-all shrink-0 cursor-pointer`}
                        >
                          <Play size={14} className="fill-current ml-0.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setCopiedTranscript(false);
                          setActivePopup({ vm, type: "text" });
                        }}
                        title={
                          vm.transcript && String(vm.transcript).trim()
                            ? "AI Deşifre Metnini Görüntüle"
                            : "Metin Deşifresi Bulunmuyor"
                        }
                        aria-label="AI Deşifre Metnini Görüntüle"
                        className={`h-9 w-9 rounded-xl border flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                          vm.transcript && String(vm.transcript).trim()
                            ? `${lightBg} ${text} ${borderLight} hover:opacity-90`
                            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 opacity-60 hover:opacity-90"
                        }`}
                      >
                        <FileText size={15} />
                      </button>

                      <span className="w-px h-5 bg-slate-200 dark:bg-slate-700/80 mx-0.5" />

                      {isDialableCaller(rawCaller) && (
                        <button
                          type="button"
                          onClick={() => handleCallback(rawCaller)}
                          title="Geri Ara"
                          aria-label="Geri Ara"
                          className={`h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${text} hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-all shrink-0 cursor-pointer`}
                        >
                          <PhoneCall size={15} />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleRead(vm, !vm.is_read)}
                        title={vm.is_read ? "Okunmadı Olarak İşaretle" : "Okundu Olarak İşaretle"}
                        aria-label={vm.is_read ? "Okunmadı Olarak İşaretle" : "Okundu Olarak İşaretle"}
                        className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-all shrink-0 cursor-pointer"
                      >
                        {vm.is_read ? <Mail size={15} /> : <MailOpen size={15} />}
                      </button>

                      {canListenRecords && (
                        <button
                          type="button"
                          onClick={() => handleDownloadVoicemail(vm)}
                          title="Ses Dosyasını (.wav) İndir"
                          aria-label="Ses Dosyasını İndir"
                          className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-all shrink-0 cursor-pointer"
                        >
                          <Download size={15} />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(vm)}
                        title="Sesli Mesajı Sil"
                        aria-label="Sesli Mesajı Sil"
                        className="h-9 w-9 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 flex items-center justify-center transition-all shrink-0 cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <TablePagination
                currentPage={safePage}
                totalItems={filteredMessages.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[10, 25, 50, 100]}
                itemLabel="sesli mesaj"
              />
            </div>
          </div>
        )}
      </div>

      {/* Audio / Transcript Popup Modal */}
      {activePopup && (() => {
        const pVm = messages.find((m) => String(m.id) === String(activePopup.vm?.id)) || activePopup.vm;
        if (!pVm) return null;
        const isAudio = activePopup.type === "audio";
        const pRawCaller = pVm.caller_number || "Anonim";
        const pDispCaller = maskPhoneLast4(pRawCaller, maskPhoneNumbers);
        const pMatched = findContactByPhone(pRawCaller, contacts, directory);
        const pName = pVm.caller_name || pMatched?.displayName || "";
        const pDur = loadedDurations[pVm.id] || Number(pVm.duration || pVm.duration_seconds || 0) || 0;
        const pAudioSrc = buildAuthedAudioUrl(`${getApiBase()}/api/voicemail/${pVm.id}/audio`);
        const pTranscript = String(pVm.transcript || "").trim();

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setActivePopup(null)}
          >
            <div
              className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
                    {isAudio ? <Play size={16} className="fill-current ml-0.5" /> : <FileText size={17} />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {isAudio ? "Sesli Mesaj Dinle" : "Sesli Mesaj Metni (AI Deşifre)"}
                      {pName ? ` · ${pName}` : ""}
                    </h3>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {pDispCaller} · {formatTimestamp(pVm.created_at)} · {formatDuration(pDur)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopup(null)}
                  title="Kapat"
                  className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Modal Body */}
              {isAudio ? (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                  {canListenRecords ? (
                    <WaveformAudioPlayer
                      variant="studio"
                      barCount={56}
                      showDownload={false}
                      src={pAudioSrc}
                      initialDuration={pDur}
                      onDurationLoaded={(sec) => {
                        setLoadedDurations((prev) =>
                          prev[pVm.id] === sec ? prev : { ...prev, [pVm.id]: sec }
                        );
                      }}
                      title={`${pDispCaller} sesli mesajı`}
                      onPlay={() => {
                        if (!pVm.is_read) handleToggleRead(pVm, true);
                      }}
                      className="w-full"
                    />
                  ) : (
                    <p className="text-xs text-slate-500 text-center py-4">
                      Ses kaydı dinleme yetkisi kapalı.
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5 max-h-64 overflow-y-auto">
                  {pTranscript ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-extrabold uppercase tracking-wider ${text}`}>
                          AI Deşifre Metni
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyTranscript(pTranscript)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          {copiedTranscript ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          <span>{copiedTranscript ? "Kopyalandı" : "Kopyala"}</span>
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {pTranscript}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                      Bu sesli mesaj için henüz AI metin deşifresi oluşturulmadı.
                    </p>
                  )}
                </div>
              )}

              {/* Modal Footer */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                {isAudio ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCopiedTranscript(false);
                      setActivePopup({ vm: pVm, type: "text" });
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <FileText size={13} />
                    <span>Metni Gör (AI Deşifre)</span>
                  </button>
                ) : canListenRecords ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopup({ vm: pVm, type: "audio" });
                      if (!pVm.is_read) handleToggleRead(pVm, true);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${bg} ${hover} text-white inline-flex items-center gap-1.5 cursor-pointer transition`}
                  >
                    <Play size={13} className="fill-current" />
                    <span>Ses Kaydını Dinle</span>
                  </button>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => setActivePopup(null)}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition"
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Custom Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 animate-pulse">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Sesli Mesajı Sil
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {deleteTarget.caller_name || maskPhoneLast4(deleteTarget.caller_number || "Anonim", maskPhoneNumbers)}
                  </span>{" "}
                  tarafından bırakılan sesli mesaj kalıcı olarak silinecektir. Bu işlem geri alınamaz.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition-all"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50"
              >
                {deleting ? "Siliniyor..." : "Sil"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
