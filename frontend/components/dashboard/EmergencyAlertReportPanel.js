import React, { useState, useEffect, useCallback } from "react";
import {
  BellRing,
  Download,
  RefreshCw,
  Trophy,
  AlertTriangle,
  Zap,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { useTheme } from "../../utils/theme";

const STATUS_META = {
  queued: { label: "Sırada", cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700" },
  dialing: { label: "Aranıyor...", cls: "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30" },
  ringing: { label: "Çalıyor", cls: "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30" },
  answered: { label: "Açtı", cls: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30" },
  dtmf_received: { label: "Tuşlama Yaptı", cls: "bg-emerald-100 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40" },
  no_answer: { label: "Açmadı", cls: "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30" },
  busy: { label: "Meşgul", cls: "bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30" },
  failed: { label: "Başarısız", cls: "bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800" },
  cancelled: { label: "Durduruldu", cls: "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700" }
};

export default function EmergencyAlertReportPanel({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [profiles, setProfiles] = useState([]);
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [repStartDate, setRepStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [repEndDate, setRepEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [repProfileId, setRepProfileId] = useState("");
  const [repTargetType, setRepTargetType] = useState("all");
  const [expandedRunId, setExpandedRunId] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/profiles`);
        if (res.ok && active) {
          const list = await res.json();
          if (Array.isArray(list)) setProfiles(list);
        }
      } catch (e) {
        console.error("[EmergencyAlertReport] Profile load error:", e);
      }
    })();
    return () => {
      active = false;
    };
  }, [API_BASE]);

  const fetchReports = useCallback(async () => {
    setReportLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: repStartDate,
        end_date: repEndDate,
        target_type: repTargetType
      });
      if (repProfileId) qs.set("profile_id", repProfileId);
      const res = await tenantFetch(`${API_BASE}/api/emergency-alerts/reports?${qs.toString()}`);
      if (res.ok) {
        setReportData(await res.json());
      }
    } catch (e) {
      console.error("[EmergencyAlertReport] Report error:", e);
    } finally {
      setReportLoading(false);
    }
  }, [API_BASE, repStartDate, repEndDate, repProfileId, repTargetType]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const exportReportCsv = () => {
    if (!reportData || !Array.isArray(reportData.recipient_stats)) return;
    const headers = ["Ad", "Numara", "Tur", "Toplam Bildirim", "Toplam Deneme", "Actigi", "Acmadigi", "Basari %", "Ort Calma (sn)", "En Sik Tuslama"];
    const csvLines = [
      headers.join(";"),
      ...reportData.recipient_stats.map((r) => [
        `"${String(r.target_name || "").replace(/"/g, '""')}"`,
        r.target_number,
        r.target_type === "internal" ? "Dahili" : "GSM",
        r.total_calls,
        r.total_attempts,
        r.answered_calls,
        r.missed_calls,
        r.answer_rate,
        r.avg_ring_sec ?? "-",
        `"${r.top_dtmf || "-"}"`
      ].join(";"))
    ];
    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `acil-durum-bildirim-raporu-${repStartDate}_${repEndDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-white flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${lightBg} ${text} border ${borderLight}`}>
              <BellRing size={19} />
            </div>
            <span>Acil Durum Bildirim &amp; En&apos;ler Raporu</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            GSM ve dahili bazlı çağrı açma/açmama istatistikleri, DTMF tuşlama dağılımı ve en çok açan/açmayan sıralamaları.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchReports}
            className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition cursor-pointer"
            title="Raporu Yenile"
          >
            <RefreshCw size={14} className={reportLoading ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={exportReportCsv}
            disabled={!reportData?.recipient_stats?.length}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer h-8 disabled:opacity-40"
          >
            <Download size={13} /> CSV İndir
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase text-slate-400">Başlangıç</span>
          <input
            type="date"
            value={repStartDate}
            onChange={(e) => setRepStartDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase text-slate-400">Bitiş</span>
          <input
            type="date"
            value={repEndDate}
            onChange={(e) => setRepEndDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase text-slate-400">Bildirim Profili</span>
          <select
            value={repProfileId}
            onChange={(e) => setRepProfileId(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
          >
            <option value="">Tüm Bildirimler</option>
            {profiles.map((p) => (
              <option key={p.id} value={String(p.id)}>[{p.extension}] {p.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase text-slate-400">Hedef Türü</span>
          <select
            value={repTargetType}
            onChange={(e) => setRepTargetType(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
          >
            <option value="all">Tümü (GSM + Dahili)</option>
            <option value="gsm">Sadece GSM Numaraları</option>
            <option value="internal">Sadece Dahili Numaralar</option>
          </select>
        </div>
        <button
          type="button"
          onClick={fetchReports}
          className={`px-4 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} cursor-pointer h-[34px]`}
        >
          Filtrele
        </button>
      </div>

      {reportLoading ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-center">
          <div className={`animate-spin rounded-full h-7 w-7 border-b-2 ${border}`} />
        </div>
      ) : !reportData ? null : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: "Toplam Tetikleme", val: reportData.summary?.total_runs || 0 },
              { label: "Toplam Aranan", val: reportData.summary?.total_recipients || 0 },
              { label: "Açılan Çağrı", val: reportData.summary?.answered || 0 },
              { label: "Açılmayan Çağrı", val: reportData.summary?.missed || 0 },
              { label: "Genel Cevaplama %", val: `%${reportData.summary?.answer_rate || 0}` }
            ].map((s, i) => (
              <div key={i} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="text-[10px] font-extrabold uppercase text-slate-400">{s.label}</div>
                <div className="text-xl font-black font-mono text-slate-800 dark:text-white mt-1">{s.val}</div>
              </div>
            ))}
          </div>

          {/* "EN'LER" TOP RANKING CARDS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* En Çok Çağrıyı Açanlar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/50 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <Trophy size={15} /> En Çok Çağrıyı Açanlar
                </span>
                <span className="text-[10px] font-bold text-slate-400">Top 5</span>
              </div>
              {(reportData.rankings?.top_answered || []).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-4 text-center">Henüz kayıt yok</div>
              ) : (
                <div className="space-y-2">
                  {reportData.rankings.top_answered.map((r, i) => (
                    <div key={r.target_number} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{r.target_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.target_number}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-black font-mono text-emerald-700 dark:text-emerald-300">{r.answered_calls} açtı</div>
                        <div className="text-[10px] text-slate-400">%{r.answer_rate}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* En Çok Çağrıyı Açmayanlar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/50 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle size={15} /> En Çok Çağrıyı Açmayanlar
                </span>
                <span className="text-[10px] font-bold text-slate-400">Top 5</span>
              </div>
              {(reportData.rankings?.top_missed || []).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-4 text-center">Henüz cevapsız kayıt yok</div>
              ) : (
                <div className="space-y-2">
                  {reportData.rankings.top_missed.map((r, i) => (
                    <div key={r.target_number} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{r.target_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.target_number}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-black font-mono text-rose-700 dark:text-rose-300">{r.missed_calls} açmadı</div>
                        <div className="text-[10px] text-slate-400">{r.answered_calls}/{r.total_calls} açtı</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* En Hızlı Yanıt Verenler */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-extrabold ${text} flex items-center gap-1.5`}>
                  <Zap size={15} /> En Hızlı Yanıt Verenler
                </span>
                <span className="text-[10px] font-bold text-slate-400">Ort. Çalma</span>
              </div>
              {(reportData.rankings?.fastest_responders || []).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-4 text-center">Henüz süre verisi yok</div>
              ) : (
                <div className="space-y-2">
                  {reportData.rankings.fastest_responders.map((r, i) => (
                    <div key={r.target_number} className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${lightBg} ${borderLight}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-5 h-5 rounded-full ${bg} text-white text-[10px] font-black flex items-center justify-center shrink-0`}>
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{r.target_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.target_number}</div>
                        </div>
                      </div>
                      <span className={`text-xs font-black font-mono ${text}`}>{r.avg_ring_sec} sn</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Per-Number (GSM & Internal) Breakdown Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-extrabold text-slate-800 dark:text-white">
              Numara Bazlı Açma / Açmama ve Tuşlama Performansı
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500 font-extrabold">
                  <tr>
                    <th className="px-4 py-2.5">Kişi</th>
                    <th className="px-4 py-2.5">Numara</th>
                    <th className="px-4 py-2.5">Tür</th>
                    <th className="px-4 py-2.5">Toplam Bildirim</th>
                    <th className="px-4 py-2.5">Açtığı</th>
                    <th className="px-4 py-2.5">Açmadığı</th>
                    <th className="px-4 py-2.5">Başarı %</th>
                    <th className="px-4 py-2.5">En Sık Tuşlama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(reportData.recipient_stats || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400 italic">Seçili aralıkta kayıt bulunamadı.</td>
                    </tr>
                  ) : (
                    reportData.recipient_stats.map((r) => (
                      <tr key={`${r.target_type}:${r.target_number}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-white">{r.target_name}</td>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-600 dark:text-slate-300">{r.target_number}</td>
                        <td className="px-4 py-2.5">{r.target_type === "internal" ? "Dahili" : "GSM"}</td>
                        <td className="px-4 py-2.5 font-mono font-bold">{r.total_calls} <span className="text-[10px] text-slate-400">({r.total_attempts} deneme)</span></td>
                        <td className="px-4 py-2.5 font-mono font-extrabold text-emerald-600 dark:text-emerald-400">{r.answered_calls}</td>
                        <td className="px-4 py-2.5 font-mono font-extrabold text-rose-600 dark:text-rose-400">{r.missed_calls}</td>
                        <td className="px-4 py-2.5 font-mono font-bold">%{r.answer_rate}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{r.top_dtmf || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Historical Runs Accordion */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-extrabold text-slate-800 dark:text-white">
              Geçmiş Bildirim Oturumları ({(reportData.runs || []).length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(reportData.runs || []).length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-400 italic">Seçili aralıkta oturum kaydı bulunamadı.</div>
              ) : (
                (reportData.runs || []).map((run) => {
                  const isOpen = expandedRunId === run.id;
                  return (
                    <div key={run.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedRunId(isOpen ? null : run.id)}
                        className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={`px-2 py-0.5 rounded-lg font-mono text-[11px] font-black border ${lightBg} ${text} ${borderLight}`}>
                            #{run.id} • {run.profile_extension}
                          </span>
                          <span className="text-xs font-bold text-slate-800 dark:text-white">{run.profile_name}</span>
                          <span className="text-[10px] text-slate-400">({run.triggered_by} • {run.started_at})</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] font-mono font-bold">
                          <span className="text-emerald-600 dark:text-emerald-400">{run.answered_count} açtı</span>
                          <span className="text-rose-600 dark:text-rose-400">{run.missed_count} açmadı</span>
                          <span className={text}>{run.dtmf_count} tuşlama</span>
                          {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </div>
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-3 bg-slate-50/70 dark:bg-slate-950/40">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
                            {(run.attempts || []).map((a) => {
                              const m = STATUS_META[a.status] || STATUS_META.queued;
                              return (
                                <div key={a.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-800 dark:text-white truncate">{a.target_name} <span className="text-[10px] text-slate-400">(#{a.attempt_no})</span></div>
                                    <div className="font-mono text-[10px] text-slate-500">{a.target_number}</div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${m.cls}`}>{m.label}</span>
                                    {a.dtmf_digit && (
                                      <div className={`text-[10px] font-bold mt-0.5 ${text}`}>Tuş {a.dtmf_digit}: {a.dtmf_label}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
