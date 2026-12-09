import React, { useState, useEffect, useCallback } from "react";
import { Award, CheckCircle2, XCircle, Scale, Plus, RefreshCw, MessageSquare, Users, Eye } from "lucide-react";
import { useTheme } from "../../utils/theme";

export default function QAHybridCalibrationPanel({ apiBase, buildHeaders, currentUser = null, canWrite = true }) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const [subMode, setSubMode] = useState("manual"); // manual | disputes | calibration
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState({
    criteria: [],
    recent_calls: [],
    evaluations: [],
    disputes: [],
    open_disputes_count: 0,
    calibrations: []
  });

  // Manual evaluation form
  const [selectedCallId, setSelectedCallId] = useState("");
  const [manualScore, setManualScore] = useState(90);
  const [scoreMode, setScoreMode] = useState("hybrid");
  const [manualNotes, setManualNotes] = useState("");
  const [checkedPenalties, setCheckedPenalties] = useState({});
  const [saving, setSaving] = useState(false);

  // Dispute form
  const [disputeCallId, setDisputeCallId] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [resolveDrafts, setResolveDrafts] = useState({});

  // Calibration form
  const [calCallId, setCalCallId] = useState("");
  const [calTitle, setCalTitle] = useState("");
  const [calScoreDrafts, setCalScoreDrafts] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/qa-triage/hybrid/overview`, { headers: buildHeaders() });
      if (res.ok) {
        const d = await res.json();
        setOverview(d);
      }
    } catch (e) {
      console.error("[QAHybridCalibrationPanel] Load error:", e);
    } finally {
      setLoading(false);
    }
  }, [apiBase, buildHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const togglePenalty = (crit) => {
    setCheckedPenalties((prev) => {
      const next = { ...prev, [crit.id]: !prev[crit.id] };
      const deducted = (overview.criteria || []).reduce(
        (sum, c) => sum + (next[c.id] ? Number(c.penalty_points || 10) : 0),
        0
      );
      setManualScore(Math.max(0, 100 - deducted));
      return next;
    });
  };

  const handleSaveManual = async (e) => {
    e.preventDefault();
    if (!selectedCallId) return;
    setSaving(true);
    try {
      const matchedCall = (overview.recent_calls || []).find((c) => c.id === selectedCallId);
      const res = await fetch(`${apiBase}/api/qa-triage/manual-evaluations`, {
        method: "POST",
        headers: { ...buildHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          call_id: selectedCallId,
          agent_name: matchedCall?.agent_name || "",
          ai_score: matchedCall?.qa_score ?? null,
          manual_score: manualScore,
          score_mode: scoreMode,
          notes: manualNotes,
          criteria: (overview.criteria || []).map((c) => ({
            id: c.id,
            question: c.question,
            violated: Boolean(checkedPenalties[c.id]),
            penalty_points: c.penalty_points
          }))
        })
      });
      if (res.ok) {
        setSelectedCallId("");
        setManualNotes("");
        setCheckedPenalties({});
        setManualScore(90);
        loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateDispute = async (e) => {
    e.preventDefault();
    if (!disputeCallId || !disputeReason.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/api/qa-triage/disputes`, {
        method: "POST",
        headers: { ...buildHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ call_id: disputeCallId, reason: disputeReason.trim() })
      });
      if (res.ok) {
        setDisputeCallId("");
        setDisputeReason("");
        loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResolveDispute = async (dispId, decision) => {
    const draft = resolveDrafts[dispId] || {};
    const dispObj = (overview?.disputes || []).find((x) => x.id === dispId);
    const defaultRevScore = dispObj?.original_score !== undefined && dispObj?.original_score !== null ? Number(dispObj.original_score) : 85;
    const effScore =
      decision === "approved"
        ? (draft.revised_score !== undefined && draft.revised_score !== "" ? Number(draft.revised_score) : defaultRevScore)
        : null;
    await fetch(`${apiBase}/api/qa-triage/disputes/${dispId}/resolve`, {
      method: "POST",
      headers: { ...buildHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        revised_score: effScore,
        resolution_note: draft.resolution_note || ""
      })
    });
    loadData();
  };

  const handleCreateCalibration = async (e) => {
    e.preventDefault();
    if (!calCallId) return;
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/api/qa-triage/calibrations`, {
        method: "POST",
        headers: { ...buildHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ call_id: calCallId, title: calTitle.trim() })
      });
      if (res.ok) {
        setCalCallId("");
        setCalTitle("");
        loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitCalScore = async (sessionId) => {
    const d = calScoreDrafts[sessionId] || {};
    if (d.score === undefined || d.score === "") return;
    await fetch(`${apiBase}/api/qa-triage/calibrations/${sessionId}/score`, {
      method: "POST",
      headers: { ...buildHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        evaluator_name: d.evaluator_name || currentUser?.full_name || "Kalite Uzmanı",
        score: Number(d.score),
        notes: d.notes || ""
      })
    });
    setCalScoreDrafts((prev) => ({ ...prev, [sessionId]: {} }));
    loadData();
  };

  const handleRevealCalibration = async (sessionId) => {
    await fetch(`${apiBase}/api/qa-triage/calibrations/${sessionId}/reveal`, {
      method: "POST",
      headers: buildHeaders()
    });
    loadData();
  };

  const selectedCallObj = (overview.recent_calls || []).find((c) => c.id === selectedCallId);

  return (
    <div className="space-y-5">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "manual", label: `Hibrit Manuel Değerlendirme (${(overview.evaluations || []).length})`, icon: Award },
            { id: "disputes", label: `Temsilci İtirazları (${overview.open_disputes_count || 0} Açık)`, icon: MessageSquare },
            { id: "calibration", label: `Çoklu Değerlendirici Kalibrasyonu (${(overview.calibrations || []).length})`, icon: Scale }
          ].map((m) => {
            const Icon = m.icon;
            const act = subMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSubMode(m.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                  act
                    ? `${bg} text-white border-transparent shadow-sm`
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <Icon size={14} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={loadData}
          className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          title="Yenile"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* 1. HYBRID MANUAL EVALUATION */}
      {subMode === "manual" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSaveManual} className="lg:col-span-5 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
              <Award size={14} className={text} /> Yeni Manuel / Hibrit QA Değerlendirmesi
            </h3>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Değerlendirilecek Çağrı</label>
              <select
                value={selectedCallId}
                onChange={(e) => setSelectedCallId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="">Çağrı Seçin...</option>
                {(overview.recent_calls || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.agent_name} • {c.caller_number} ({c.talk_duration}sn){c.qa_score !== null ? ` • AI: ${c.qa_score}` : ""}
                  </option>
                ))}
              </select>
            </div>

            {selectedCallObj && (
              <div className={`p-3 rounded-xl border ${borderLight} ${lightBg} flex items-center justify-between text-xs`}>
                <span className="font-bold text-slate-700 dark:text-slate-200">AI QA Skoru: <strong>{selectedCallObj.qa_score ?? "Yok"}</strong></span>
                <span className={`font-black ${text}`}>
                  Hibrit Final: {scoreMode === "manual_override" || selectedCallObj.qa_score == null ? manualScore : Math.round((selectedCallObj.qa_score + manualScore) / 2)}
                </span>
              </div>
            )}

            {(overview.criteria || []).length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                <span className="block text-[10px] font-bold text-slate-500 uppercase">İhlal Edilen Kriterler (İşaretlerseniz puan düşer)</span>
                {(overview.criteria || []).map((crit) => (
                  <label key={crit.id} className="flex items-start gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 text-xs cursor-pointer">
                    <input type="checkbox" checked={Boolean(checkedPenalties[crit.id])} onChange={() => togglePenalty(crit)} className="mt-0.5 rounded" />
                    <span className="flex-1 text-slate-700 dark:text-slate-200">{crit.question}</span>
                    <span className="text-[10px] font-bold text-rose-600">-{crit.penalty_points}p</span>
                  </label>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Manuel Puan (0-100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={manualScore}
                  onChange={(e) => setManualScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-black focus:outline-none focus:ring-2 ${ring}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Skor Birleştirme</label>
                <select
                  value={scoreMode}
                  onChange={(e) => setScoreMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
                >
                  <option value="hybrid">Hibrit (%50 AI + %50 Manuel)</option>
                  <option value="manual_override">Manuel Skoru Esas Al</option>
                </select>
              </div>
            </div>

            <textarea
              rows={2}
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Değerlendirici koçluk notu..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            {canWrite && (
              <button type="submit" disabled={saving || !selectedCallId} className={`w-full py-2.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} transition cursor-pointer disabled:opacity-50`}>
                {saving ? "Kaydediliyor..." : "Değerlendirmeyi Kaydet & Çağrı Skorunu Güncelle"}
              </button>
            )}
          </form>

          <div className="lg:col-span-7 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">Son Hibrit / Manuel QA Değerlendirmeleri</h3>
            {(overview.evaluations || []).length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">Henüz manuel kalite değerlendirmesi yapılmadı.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                {(overview.evaluations || []).map((ev) => (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-slate-800 dark:text-white">
                        {ev.agent_name} <span className="text-[10px] font-mono text-slate-400">#{String(ev.call_id).slice(0, 8)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">Değerlendiren: <strong>{ev.evaluator_name}</strong> • Mod: {ev.score_mode === "hybrid" ? "Hibrit" : "Manuel Override"}</div>
                      {ev.notes && <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{ev.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">AI: {ev.ai_score ?? "-"}</span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">Manuel: {ev.manual_score}</span>
                      <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black text-white ${bg}`}>Final: {ev.final_score}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. AGENT SCORE DISPUTES */}
      {subMode === "disputes" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateDispute} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">İtiraz Edilen Çağrı</label>
              <select
                value={disputeCallId}
                onChange={(e) => setDisputeCallId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="">Çağrı Seçin...</option>
                {(overview.recent_calls || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.agent_name} • {c.caller_number} (Skor: {c.qa_score ?? "-"})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-6">
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">İtiraz Gerekçesi</label>
              <input
                type="text"
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Örn: Müşteri KVKK onayını görüşme başında vermişti, AI algılamadı."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                title="Yeni İtiraz Kaydı Oluştur"
                className={`rounded-xl h-9 px-4 flex items-center justify-center gap-1.5 text-xs font-extrabold text-white ${bg} ${hover} cursor-pointer`}
              >
                <Plus size={14} /> İtiraz Aç
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {(overview.disputes || []).length === 0 ? (
              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center text-xs text-slate-400">
                Henüz kayıtlı temsilci puan itirazı bulunmuyor.
              </div>
            ) : (
              (overview.disputes || []).map((d) => {
                const draft = resolveDrafts[d.id] || { revised_score: d.original_score ?? 85, resolution_note: "" };
                return (
                  <div key={d.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-white">{d.agent_name}</span>
                          <span className="text-[10px] font-mono text-slate-400">#{String(d.call_id).slice(0, 8)}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${d.status === "open" ? "bg-amber-100 text-amber-700" : d.status === "approved" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                            {d.status === "open" ? "İnceleme Bekliyor" : d.status === "approved" ? "Onaylandı (Revize)" : "Reddedildi"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{d.reason}</p>
                      </div>
                      <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        Mevcut Skor: <strong>{d.original_score ?? "-"}</strong>
                        {d.revised_score !== null && d.revised_score !== undefined && (
                          <span className="ml-2 text-emerald-600 font-black">→ Revize: {d.revised_score}</span>
                        )}
                      </div>
                    </div>

                    {d.status === "open" && canWrite && (
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={draft.revised_score ?? 85}
                          onChange={(e) => setResolveDrafts((p) => ({ ...p, [d.id]: { ...draft, revised_score: e.target.value } }))}
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold"
                          placeholder="Yeni Skor"
                        />
                        <input
                          type="text"
                          value={draft.resolution_note || ""}
                          onChange={(e) => setResolveDrafts((p) => ({ ...p, [d.id]: { ...draft, resolution_note: e.target.value } }))}
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                          placeholder="Karar açıklaması..."
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveDispute(d.id, "approved")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 size={13} /> Onayla &amp; Revize Et
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveDispute(d.id, "rejected")}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle size={13} /> Reddet
                        </button>
                      </div>
                    )}
                    {d.resolution_note && d.status !== "open" && (
                      <div className="text-[11px] text-slate-500">Karar ({d.resolved_by}): {d.resolution_note}</div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. MULTI-EVALUATOR BLIND CALIBRATION */}
      {subMode === "calibration" && (
        <div className="space-y-4">
          {canWrite && (
            <form onSubmit={handleCreateCalibration} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Kalibrasyon Çağrısı</label>
                <select
                  value={calCallId}
                  onChange={(e) => setCalCallId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
                >
                  <option value="">Çağrı Seçin...</option>
                  {(overview.recent_calls || []).map((c) => (
                    <option key={c.id} value={c.id}>{c.agent_name} • {c.caller_number} ({c.talk_duration}sn)</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-5">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Oturum Başlığı</label>
                <input
                  type="text"
                  value={calTitle}
                  onChange={(e) => setCalTitle(e.target.value)}
                  placeholder="Örn: Haftalık Kalite Ekibi Kör Kalibrasyonu #12"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  title="Yeni Kalibrasyon Oturumu Başlat"
                  className={`rounded-xl h-9 px-4 flex items-center justify-center gap-1.5 text-xs font-extrabold text-white ${bg} ${hover} cursor-pointer`}
                >
                  <Plus size={14} /> Başlat
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {(overview.calibrations || []).length === 0 ? (
              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center text-xs text-slate-400">
                Henüz çoklu değerlendirici kalibrasyon oturumu oluşturulmadı.
              </div>
            ) : (
              (overview.calibrations || []).map((cal) => {
                const draft = calScoreDrafts[cal.id] || {};
                const showDetails = cal.is_revealed || cal.evaluator_count >= 2;
                return (
                  <div key={cal.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-white">{cal.title}</span>
                          <span className="text-[10px] font-mono text-slate-400">#{String(cal.call_id).slice(0, 8)}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                            {cal.evaluator_count} Değerlendirici
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        {showDetails && cal.evaluator_count >= 2 && (
                          <>
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold">Ort: {cal.avg_score}</span>
                            <span className={`px-2 py-0.5 rounded-lg font-bold ${cal.spread <= 5 ? "bg-emerald-100 text-emerald-700" : cal.spread <= 10 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"}`}>
                              Sapma: {cal.spread}p • Uyum: %{cal.agreement_pct}
                            </span>
                          </>
                        )}
                        {!cal.is_revealed && canWrite && (
                          <button type="button" onClick={() => handleRevealCalibration(cal.id)} className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer">
                            <Eye size={11} /> Sonuçları Aç
                          </button>
                        )}
                      </div>
                    </div>

                    {showDetails && (cal.scores || []).length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {cal.scores.map((sc) => (
                          <div key={sc.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-bold text-slate-700 dark:text-slate-200">{sc.evaluator_name}</div>
                              {sc.notes && <div className="text-[10px] text-slate-500">{sc.notes}</div>}
                            </div>
                            <span className={`text-sm font-black ${text}`}>{sc.score}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={draft.evaluator_name ?? (currentUser?.full_name || "")}
                        onChange={(e) => setCalScoreDrafts((p) => ({ ...p, [cal.id]: { ...draft, evaluator_name: e.target.value } }))}
                        placeholder="Değerlendirici Adı"
                        className="w-40 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draft.score ?? ""}
                        onChange={(e) => setCalScoreDrafts((p) => ({ ...p, [cal.id]: { ...draft, score: e.target.value } }))}
                        placeholder="Kör Puan (0-100)"
                        className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={draft.notes || ""}
                        onChange={(e) => setCalScoreDrafts((p) => ({ ...p, [cal.id]: { ...draft, notes: e.target.value } }))}
                        placeholder="Kısa yorum..."
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitCalScore(cal.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white ${bg} ${hover} cursor-pointer`}
                      >
                        Kör Puan Ekle
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
