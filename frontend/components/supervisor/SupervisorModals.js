import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  Shuffle,
  Megaphone,
  Monitor,
  Camera,
  Video,
  Square,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Users,
  Send,
  Trash2,
  Eye,
  Film,
  Image as ImageIcon,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";

function formatShortTs(iso) {
  if (!iso) return "";
  try {
    const s = String(iso).endsWith("Z") ? iso : `${iso}Z`;
    return new Date(s).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (e) {
    return "";
  }
}

function buildSupHeaders(currentUser) {
  const uid =
    currentUser?.id ||
    (typeof window !== "undefined" &&
      (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
    "admin";
  const tenantId =
    (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) || "tenant-default";
  return {
    "Content-Type": "application/json",
    "X-User-ID": String(uid),
    "X-User-Name": String(currentUser?.full_name || currentUser?.name || currentUser?.username || uid),
    "X-User-Extension": String(currentUser?.extension || ""),
    "X-User-Role": String(currentUser?.role || "admin"),
    "X-Tenant-ID": String(tenantId),
  };
}

/* ============================================================================
 * 1. LIVE INTRADAY QUEUE REBALANCING MODAL
 * ==========================================================================*/
export function QueueRebalanceModal({
  isOpen,
  onClose,
  agent,
  backendHost = "localhost:8000",
  currentUser = null,
  onSuccess = null,
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [durationMin, setDurationMin] = useState(60); // 0 = kalıcı, 30, 60, 120, 480
  const [penalty, setPenalty] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const fetchQueues = useCallback(async () => {
    if (!agent?.extension) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/supervisor/queue-rebalance/agent/${encodeURIComponent(agent.extension)}`,
        { headers: buildSupHeaders(currentUser) }
      );
      if (res.ok) {
        const data = await res.json();
        setQueues(Array.isArray(data.queues) ? data.queues : []);
      }
    } catch (e) {
    } finally {
      setLoading(false);
    }
  }, [API_BASE, agent, currentUser]);

  useEffect(() => {
    if (isOpen && agent?.extension) {
      setFeedback(null);
      fetchQueues();
    }
  }, [isOpen, agent, fetchQueues]);

  if (!isOpen || !agent) return null;

  const handleToggle = async (q) => {
    setBusyId(q.id);
    setFeedback(null);
    const action = q.is_member ? "remove" : "add";
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/queue-rebalance`, {
        method: "POST",
        headers: buildSupHeaders(currentUser),
        body: JSON.stringify({
          agent_ext: String(agent.extension),
          agent_name: agent.full_name || agent.name || String(agent.extension),
          queue_id: q.id,
          action,
          duration_minutes: durationMin,
          penalty,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", msg: data?.detail || "Kuyruk güncellenemedi." });
      } else {
        const durTxt = durationMin > 0 ? ` (${durationMin} dk geçici)` : " (kalıcı)";
        setFeedback({
          tone: "ok",
          msg: `${q.name} kuyruğuna ${action === "add" ? "eklendi" : "çıkarıldı"}${durTxt}.`,
        });
        await fetchQueues();
        if (typeof onSuccess === "function") onSuccess();
      }
    } catch (e) {
      setFeedback({ tone: "error", msg: "Sunucu bağlantı hatası." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[175] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[86vh] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${lightBg} ${borderLight} ${text}`}>
              <Shuffle size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Canlı Kuyruk Kaydırma
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {agent.full_name || agent.name} · Dahili {agent.extension}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-500 transition"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Duration & Penalty Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 block">
                Atama Süresi (Otomatik Geri Alma)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { v: 30, l: "30 dk" },
                  { v: 60, l: "1 Saat" },
                  { v: 120, l: "2 Saat" },
                  { v: 480, l: "Vardiya" },
                  { v: 0, l: "Kalıcı" },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setDurationMin(opt.v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                      durationMin === opt.v
                        ? `${bg} text-white border-transparent`
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 block">
                Çağrı Önceliği (Penalty)
              </label>
              <select
                value={penalty}
                onChange={(e) => setPenalty(parseInt(e.target.value, 10))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              >
                <option value={0}>0 — Birincil (Anında Çağrı Alır)</option>
                <option value={1}>1 — Yedek Destek (Yoğunlukta Alır)</option>
                <option value={2}>2 — Acil Yedek</option>
              </select>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                feedback.tone === "error"
                  ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
              }`}
            >
              {feedback.tone === "error" ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{feedback.msg}</span>
            </div>
          )}

          {/* Queues List */}
          <div className="space-y-2">
            {loading ? (
              <p className="text-xs text-slate-400 text-center py-6">Kuyruklar yükleniyor...</p>
            ) : queues.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">Yetkili olduğunuz aktif kuyruk bulunamadı.</p>
            ) : (
              queues.map((q) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{q.name}</span>
                      {q.extension && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {q.extension}
                        </span>
                      )}
                      {q.is_member && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          ÜYE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {q.member_count} temsilci · Strateji: {q.strategy}
                      {q.temp_assignment?.expires_at && (
                        <span className="ml-2 text-amber-600 dark:text-amber-400 font-bold">
                          · Geçici ({formatShortTs(q.temp_assignment.expires_at)} bitiş)
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => handleToggle(q)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition shrink-0 disabled:opacity-50 ${
                      q.is_member
                        ? "border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                        : `${bg} ${hover} text-white`
                    }`}
                  >
                    {busyId === q.id ? "..." : q.is_member ? "Kuyruktan Çıkar" : "Kuyruğa Ekle"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. SUPERVISOR BROADCAST / CRISIS TICKER MODAL
 * ==========================================================================*/
export function SupervisorBroadcastModal({
  isOpen,
  onClose,
  backendHost = "localhost:8000",
  currentUser = null,
  availableQueues = [],
  prefill = null,
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [tab, setTab] = useState("compose"); // compose | history
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState("warning");
  const [durationMin, setDurationMin] = useState(60);
  const [selectedQueues, setSelectedQueues] = useState([]);
  const [requireAck, setRequireAck] = useState(true);
  const [sending, setSending] = useState(false);
  const [broadcasts, setBroadcasts] = useState([]);
  const [feedback, setFeedback] = useState(null);

  const fetchBroadcasts = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/broadcasts`, {
        headers: buildSupHeaders(currentUser),
      });
      if (res.ok) {
        const data = await res.json();
        setBroadcasts(Array.isArray(data.items) ? data.items : []);
      }
    } catch (e) {}
  }, [API_BASE, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (prefill) {
      setTitle(prefill.title || "");
      setMessage(prefill.message || "");
      setSeverity(prefill.severity || "critical");
      setTab("compose");
    }
    fetchBroadcasts();
  }, [isOpen, prefill, fetchBroadcasts]);

  if (!isOpen) return null;

  const handleSend = async () => {
    if (!message.trim()) {
      setFeedback({ tone: "error", msg: "Duyuru mesajı boş olamaz." });
      return;
    }
    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/broadcasts`, {
        method: "POST",
        headers: buildSupHeaders(currentUser),
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          severity,
          target_queues: selectedQueues,
          duration_minutes: durationMin,
          require_ack: requireAck,
          sender_name: currentUser?.full_name || currentUser?.name || currentUser?.username || "Süpervizör",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", msg: data?.detail || "Duyuru gönderilemedi." });
      } else {
        setFeedback({ tone: "ok", msg: "Duyuru ekibin Web Telefon ekranlarına anlık yayınlandı." });
        setTitle("");
        setMessage("");
        await fetchBroadcasts();
        setTab("history");
      }
    } catch (e) {
      setFeedback({ tone: "error", msg: "Bağlantı hatası." });
    } finally {
      setSending(false);
    }
  };

  const handleDeactivate = async (id) => {
    try {
      await fetch(`${API_BASE}/api/supervisor/broadcasts/${id}/deactivate`, {
        method: "POST",
        headers: buildSupHeaders(currentUser),
      });
      await fetchBroadcasts();
    } catch (e) {}
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[175] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${lightBg} ${borderLight} ${text}`}>
              <Megaphone size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Ekibe Anlık Kriz Duyurusu (Broadcast)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Temsilci ekranlarının tepesine sabit uyarı şeridi gönderin ve &ldquo;Okudum&rdquo; onayını canlı takip edin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-500 transition"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("compose")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
              tab === "compose" ? `${lightBg} ${text} ${borderLight}` : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-transparent"
            }`}
          >
            Yeni Duyuru Yayınla
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("history");
              fetchBroadcasts();
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              tab === "history" ? `${lightBg} ${text} ${borderLight}` : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-transparent"
            }`}
          >
            <span>Yayındaki & Geçmiş Duyurular</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
              {broadcasts.filter((b) => b.is_active).length}
            </span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                feedback.tone === "error"
                  ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
              }`}
            >
              {feedback.tone === "error" ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{feedback.msg}</span>
            </div>
          )}

          {tab === "compose" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 block">
                    Duyuru Başlığı
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Örn: 3D Secure SMS Gecikmesi"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 block">
                    Önem Düzeyi
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "info", l: "Bilgi", cls: "bg-sky-600 text-white" },
                      { id: "warning", l: "Uyarı", cls: "bg-amber-500 text-white" },
                      { id: "critical", l: "Kritik Kriz", cls: "bg-rose-600 text-white" },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSeverity(s.id)}
                        className={`py-2 rounded-xl text-[11px] font-extrabold border transition ${
                          severity === s.id
                            ? `${s.cls} border-transparent shadow-sm`
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {s.l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 block">
                  Ekibe İletilecek Talimat / Mesaj
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Örn: SMS sağlayıcısında geçici gecikme yaşanıyor. Arayan müşterilere 15 dakika içinde tekrar denemeleri bilgisini iletin."
                  className="w-full p-3 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              {availableQueues.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 block">
                    Hedef Kuyruklar <span className="font-normal text-slate-400">(Boş bırakılırsa tüm ekibinize gider)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {availableQueues.map((q) => {
                      const qName = q.name || q.queue_name || String(q.id);
                      const isSel = selectedQueues.includes(qName);
                      return (
                        <button
                          key={q.id || qName}
                          type="button"
                          onClick={() =>
                            setSelectedQueues((prev) =>
                              isSel ? prev.filter((x) => x !== qName) : [...prev, qName]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                            isSel
                              ? `${bg} text-white border-transparent`
                              : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {qName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500">Yayın Süresi:</span>
                  {[15, 30, 60, 240, 480].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMin(m)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        durationMin === m
                          ? `${bg} text-white border-transparent`
                          : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {m < 60 ? `${m} dk` : `${m / 60} Saat`}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireAck}
                    onChange={(e) => setRequireAck(e.target.checked)}
                  />
                  &ldquo;Okudum&rdquo; onayı takip et
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSend}
                  className={`px-5 py-2.5 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 ${bg} ${hover} disabled:opacity-50`}
                >
                  <Send size={14} />
                  {sending ? "Yayınlanıyor..." : "Ekibe Şimdi Yayınla"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {broadcasts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">Henüz yayınlanmış bir duyuru yok.</p>
              ) : (
                broadcasts.map((b) => (
                  <div
                    key={b.id}
                    className={`p-4 rounded-2xl border space-y-2 ${
                      b.is_active
                        ? "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                        : "bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/50 dark:border-slate-800 opacity-70"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase text-white ${
                              b.severity === "critical" ? "bg-rose-600" : b.severity === "warning" ? "bg-amber-500" : "bg-sky-600"
                            }`}
                          >
                            {b.severity === "critical" ? "KRİTİK" : b.severity === "warning" ? "UYARI" : "BİLGİ"}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {b.title || "Ekip Duyurusu"}
                          </span>
                          {b.is_active && (
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">● Yayında</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{b.message}</p>
                      </div>
                      {b.is_active && (
                        <button
                          type="button"
                          onClick={() => handleDeactivate(b.id)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 shrink-0"
                        >
                          Yayından Kaldır
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={13} />
                        {b.ack_count || 0} kişi okudu
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {formatShortTs(b.created_at)} · {b.sender_name}
                      </span>
                    </div>

                    {Array.isArray(b.acks) && b.acks.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {b.acks.map((a, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          >
                            {a.agent_name} ({a.agent_ext})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. LIVE AGENT SCREEN WATCH & ON-DEMAND CAPTURE MODAL
 * ==========================================================================*/
export function LiveScreenWatchModal({
  isOpen,
  onClose,
  agent,
  backendHost = "localhost:8000",
  currentUser = null,
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [tab, setTab] = useState("live"); // live | captures
  const [liveData, setLiveData] = useState(null);
  const [captures, setCaptures] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [snapBusy, setSnapBusy] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);

  const imgRef = useRef(null);
  const recCanvasRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recChunksRef = useRef([]);
  const recDrawTimerRef = useRef(null);
  const recTickTimerRef = useRef(null);
  const recStartTsRef = useRef(0);

  const ext = String(agent?.extension || "");

  const fetchCaptures = useCallback(async () => {
    if (!ext) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/supervisor/screen/captures?agent_ext=${encodeURIComponent(ext)}&limit=30`,
        { headers: buildSupHeaders(currentUser) }
      );
      if (res.ok) {
        const data = await res.json();
        setCaptures(Array.isArray(data.items) ? data.items : []);
      }
    } catch (e) {}
  }, [API_BASE, ext, currentUser]);

  useEffect(() => {
    if (!isOpen || !ext) return;
    let active = true;
    setFeedback(null);
    fetchCaptures();

    fetch(`${API_BASE}/api/supervisor/screen/watch/start/${encodeURIComponent(ext)}`, {
      method: "POST",
      headers: buildSupHeaders(currentUser),
    }).catch(() => {});

    const pollLive = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/supervisor/screen/live/${encodeURIComponent(ext)}`, {
          headers: buildSupHeaders(currentUser),
        });
        if (res.ok && active) {
          const data = await res.json();
          setLiveData(data);
        }
      } catch (e) {}
    };
    pollLive();
    const timer = setInterval(pollLive, 600);

    return () => {
      active = false;
      clearInterval(timer);
      if (recDrawTimerRef.current) clearInterval(recDrawTimerRef.current);
      if (recTickTimerRef.current) clearInterval(recTickTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch (e) {}
      }
      fetch(`${API_BASE}/api/supervisor/screen/watch/stop/${encodeURIComponent(ext)}`, {
        method: "POST",
        headers: buildSupHeaders(currentUser),
      }).catch(() => {});
    };
  }, [isOpen, ext, API_BASE, currentUser, fetchCaptures]);

  if (!isOpen || !agent) return null;

  const handleManualSnapshot = async () => {
    if (!liveData?.frame_b64) {
      setFeedback({ tone: "error", msg: "Kaydedilecek canlı ekran görüntüsü henüz ulaşmadı." });
      return;
    }
    setSnapBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/screen/captures`, {
        method: "POST",
        headers: buildSupHeaders(currentUser),
        body: JSON.stringify({
          data_b64: liveData.frame_b64,
          call_id: liveData.active_call_id || "",
          agent_ext: ext,
          agent_name: agent.full_name || agent.name || ext,
          capture_type: "screenshot",
          source: "manual",
          mime_type: liveData.mime || "image/jpeg",
          note: "Süpervizör canlı izleme anlık ekran görüntüsü",
        }),
      });
      if (res.ok) {
        setFeedback({ tone: "ok", msg: "Ekran görüntüsü kaydedildi ve raporlara eklendi." });
        fetchCaptures();
      } else {
        setFeedback({ tone: "error", msg: "Ekran görüntüsü kaydedilemedi." });
      }
    } catch (e) {
      setFeedback({ tone: "error", msg: "Bağlantı hatası." });
    } finally {
      setSnapBusy(false);
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      if (recDrawTimerRef.current) clearInterval(recDrawTimerRef.current);
      if (recTickTimerRef.current) clearInterval(recTickTimerRef.current);
      setIsRecording(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (!liveData?.frame_b64 || typeof MediaRecorder === "undefined") {
      setFeedback({ tone: "error", msg: "Video kaydı için canlı görüntü akışı bekleniyor." });
      return;
    }

    try {
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      recCanvasRef.current = c;
      const ctx = c.getContext("2d");

      const drawFrame = () => {
        const img = imgRef.current;
        if (!img || !img.complete || img.naturalWidth < 16) return;
        const scale = Math.min(1280 / img.naturalWidth, 720 / img.naturalHeight, 1);
        const w = Math.round(img.naturalWidth * scale);
        const h = Math.round(img.naturalHeight * scale);
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        ctx.drawImage(img, 0, 0, w, h);
      };
      drawFrame();
      recDrawTimerRef.current = setInterval(drawFrame, 450);

      const stream = c.captureStream(2);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 220000 });
      recChunksRef.current = [];
      recStartTsRef.current = Date.now();
      const capturedCallId = liveData?.active_call_id || "";

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        const dur = Math.max(1, Math.round((Date.now() - recStartTsRef.current) / 1000));
        const blob = new Blob(recChunksRef.current, { type: "video/webm" });
        recChunksRef.current = [];
        if (blob.size < 512) return;
        const fd = new FormData();
        fd.append("file", blob, `sup_watch_${ext}_${Date.now()}.webm`);
        fd.append("call_id", capturedCallId);
        fd.append("agent_ext", ext);
        fd.append("agent_name", agent.full_name || agent.name || ext);
        fd.append("capture_type", "video");
        fd.append("source", "manual");
        fd.append("mime_type", "video/webm");
        fd.append("duration_sec", String(dur));
        fd.append("note", "Süpervizör canlı izleme video kaydı");
        const hdrs = buildSupHeaders(currentUser);
        delete hdrs["Content-Type"];
        try {
          const res = await fetch(`${API_BASE}/api/supervisor/screen/captures`, {
            method: "POST",
            headers: hdrs,
            body: fd,
          });
          if (res.ok) {
            setFeedback({ tone: "ok", msg: `${dur} sn video kaydı kaydedildi ve raporlara eklendi.` });
            fetchCaptures();
          }
        } catch (e) {}
      };

      rec.start(1000);
      mediaRecorderRef.current = rec;
      setRecSec(0);
      setIsRecording(true);
      recTickTimerRef.current = setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch (e) {
      setFeedback({ tone: "error", msg: "Video kaydı başlatılamadı." });
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[175] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${lightBg} ${borderLight} ${text}`}>
              <Monitor size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Canlı Ekran İzleme — {agent.full_name || agent.name} ({ext})
                </h3>
                {liveData?.screen_ready && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    ● Canlı Bağlı
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                İzleme sırasında disk kullanılmaz; dilediğiniz an ekran görüntüsü veya düşük FPS video kaydı alabilirsiniz.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("live")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                tab === "live" ? `${lightBg} ${text} ${borderLight}` : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-transparent"
              }`}
            >
              Canlı Ekran
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("captures");
                fetchCaptures();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                tab === "captures" ? `${lightBg} ${text} ${borderLight}` : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-transparent"
              }`}
            >
              Kayıtlar ({captures.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-500 transition ml-1"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                feedback.tone === "error"
                  ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
              }`}
            >
              {feedback.tone === "error" ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{feedback.msg}</span>
            </div>
          )}

          {tab === "live" ? (
            <div className="space-y-4">
              <div className="w-full aspect-video rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center relative">
                {liveData?.frame_b64 ? (
                  <img
                    ref={imgRef}
                    src={liveData.frame_b64}
                    alt="Canlı Temsilci Ekranı"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center p-8 space-y-2 max-w-md">
                    <Monitor size={36} className="mx-auto text-slate-600" />
                    <p className="text-sm font-bold text-slate-200">
                      {liveData?.screen_ready
                        ? "Canlı ekran akışı bağlanıyor..."
                        : "Temsilci ekran izleme onayı henüz aktif değil"}
                    </p>
                    <p className="text-xs text-slate-400">
                      Sistem Ayarları &gt; Ekran İzleme &amp; Kayıt aktif edildiğinde temsilci girişte tek seferlik onay verir ve ardından onay sormadan anında izleyebilirsiniz.
                    </p>
                  </div>
                )}

                {isRecording && (
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 shadow-lg animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-white" />
                    KAYITTA · {String(Math.floor(recSec / 60)).padStart(2, "0")}:{String(recSec % 60).padStart(2, "0")}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {liveData?.active_call_id ? (
                    <span>Aktif Çağrı ID: <strong className="font-mono text-slate-700 dark:text-slate-200">{liveData.active_call_id}</strong></span>
                  ) : (
                    <span>Temsilci şu an aktif çağrıda değil (genel ekran izleniyor).</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={snapBusy || !liveData?.frame_b64}
                    onClick={handleManualSnapshot}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 disabled:opacity-40 ${bg} ${hover}`}
                  >
                    <Camera size={14} />
                    {snapBusy ? "Kaydediliyor..." : "Ekran Görüntüsü Al"}
                  </button>

                  <button
                    type="button"
                    disabled={!liveData?.frame_b64 && !isRecording}
                    onClick={handleToggleRecording}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 disabled:opacity-40 ${
                      isRecording ? "bg-rose-600 hover:bg-rose-700" : "bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    {isRecording ? <Square size={14} /> : <Video size={14} />}
                    {isRecording ? "Kaydı Durdur & Kaydet" : "Video Kaydı Başlat"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {captures.length === 0 ? (
                <p className="col-span-full text-xs text-slate-400 text-center py-10">
                  Bu temsilci için kaydedilmiş ekran görüntüsü veya video henüz yok.
                </p>
              ) : (
                captures.map((cap) => (
                  <div
                    key={cap.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-video bg-slate-900 flex items-center justify-center overflow-hidden">
                      {cap.capture_type === "video" ? (
                        <video
                          controls
                          src={`${API_BASE}${cap.media_url}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <a
                          href={`${API_BASE}${cap.media_url}`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full h-full block"
                        >
                          <img
                            src={`${API_BASE}${cap.media_url}`}
                            alt="Ekran Görüntüsü"
                            className="w-full h-full object-cover hover:scale-105 transition"
                          />
                        </a>
                      )}
                    </div>
                    <div className="p-3 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                          {cap.capture_type === "video" ? <Film size={12} /> : <ImageIcon size={12} />}
                          {cap.capture_type === "video" ? `Video (${cap.duration_sec}s)` : "Ekran Görüntüsü"}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {cap.source === "auto" ? "Otomatik" : "Manuel"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {formatShortTs(cap.created_at)} · {(cap.file_size_bytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
