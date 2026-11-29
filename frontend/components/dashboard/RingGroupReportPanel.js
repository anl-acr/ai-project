import React, { useState, useEffect, useCallback } from "react";
import { PhoneCall, CheckCircle, PhoneMissed, Clock, Users, Download, RefreshCw, Play } from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m} dk ${r} sn` : `${r} sn`;
}

export default function RingGroupReportPanel() {
  const { bg, hover, text, border, lightBg } = useTheme();
  const API_BASE = getApiBaseUrl();

  const today = new Date();
  const weekAgo = new Date(today.getTime() - 7 * 86400000);
  const toIso = (d) => d.toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(toIso(weekAgo));
  const [endDate, setEndDate] = useState(toIso(today));
  const [selectedGroup, setSelectedGroup] = useState("");
  const [ringGroups, setRingGroups] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState("groups"); // 'groups' | 'members' | 'calls'

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        ...(selectedGroup ? { ring_group: selectedGroup } : {}),
      });
      const [repRes, rgRes] = await Promise.all([
        tenantFetch(`${API_BASE}/api/reports/ring-groups?${qs.toString()}`),
        tenantFetch(`${API_BASE}/api/settings/ring-groups`),
      ]);
      if (repRes.ok) {
        setReport(await repRes.json());
      }
      if (rgRes.ok) {
        const d = await rgRes.json();
        setRingGroups(Array.isArray(d) ? d : []);
      }
    } catch (e) {
      console.error("Ring group report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, selectedGroup]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = () => {
    if (!report) return;
    const rows = (report.groups || []).map((g) => ({
      "Grup Numarası": g.extension,
      "Çalma Grubu Adı": g.name,
      "Strateji": g.strategy_label,
      "Üye Sayısı": g.member_count,
      "Toplam Çağrı": g.total_calls,
      "Cevaplanan": g.answered_calls,
      "Cevapsız / Kaçan": g.missed_calls,
      "Cevaplama Oranı (%)": g.answer_rate_pct,
      "Ort. Bekleme (sn)": g.avg_wait_sec,
      "Ort. Konuşma (sn)": g.avg_talk_sec,
      "Toplam Konuşma (sn)": g.total_talk_sec,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Calma_Grubu_Raporu");
    XLSX.writeFile(wb, `Calma_Grubu_Raporu_${startDate}_${endDate}.xlsx`);
  };

  const summary = report?.summary || {
    total_calls: 0,
    answered_calls: 0,
    missed_calls: 0,
    answer_rate_pct: 0,
    avg_wait_sec: 0,
    avg_talk_sec: 0,
    total_talk_sec: 0,
  };
  const hourly = report?.hourly || [];
  const maxHourVal = Math.max(1, ...hourly.map((h) => h.total || 0));

  return (
    <div className="w-full space-y-5">
      {/* Header & Filters */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} flex items-center justify-center border ${border}`}>
            <PhoneCall size={20} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Çalma Grubu Raporu</h2>
            <p className="text-xs text-slate-500">
              Çalma grupları bazında gelen, cevaplanan, kaçan çağrı ve üye dağılım analitiği.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          />
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          >
            <option value="">Tüm Çalma Grupları</option>
            {ringGroups.map((rg) => (
              <option key={rg.id || rg.extension} value={String(rg.extension)}>
                {rg.extension} — {rg.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={fetchReport}
            className={`px-3.5 py-1.5 rounded-xl ${bg} ${hover} text-white text-xs font-bold flex items-center gap-1.5`}
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Yenile
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <Download size={13} /> Excel
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <PhoneCall size={13} className={text} /> Toplam Çağrı
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{summary.total_calls}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <CheckCircle size={13} className="text-emerald-500" /> Cevaplanan
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5">
            {summary.answered_calls}
            <span className="text-xs font-bold ml-1.5 text-slate-400">(%{summary.answer_rate_pct})</span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <PhoneMissed size={13} className="text-rose-500" /> Cevapsız / Kaçan
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5">{summary.missed_calls}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Clock size={13} className={text} /> Ort. Çalma / Bekleme
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{summary.avg_wait_sec} sn</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Users size={13} className={text} /> Ort. Görüşme
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{fmtDur(summary.avg_talk_sec)}</div>
        </div>
      </div>

      {/* Hourly Distribution */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
        <div className="text-xs font-extrabold text-slate-800 dark:text-white mb-4">Saatlik Çağrı Yoğunluğu (00:00 – 23:00)</div>
        <div className="grid grid-cols-12 md:grid-cols-24 gap-1.5 items-end h-28">
          {hourly.map((h) => {
            const pct = Math.round(((h.total || 0) / maxHourVal) * 100);
            return (
              <div key={h.hour} className="flex flex-col items-center gap-1 h-full justify-end" title={`${h.hour} — Toplam: ${h.total}, Cevaplanan: ${h.answered}, Kaçan: ${h.missed}`}>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-md ${bg} opacity-80 transition-all`}
                    style={{ height: `${Math.max(h.total > 0 ? 10 : 2, pct)}%` }}
                  />
                </div>
                <span className="text-[9px] font-mono text-slate-400">{h.hour.slice(0, 2)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: "groups", label: `Grup Performansı (${(report?.groups || []).length})` },
          { id: "members", label: `Üye Cevaplama Dağılımı (${(report?.members || []).length})` },
          { id: "calls", label: `Çağrı Detayları (${(report?.calls || []).length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === t.id
                ? `${bg} text-white shadow-sm`
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Data Tables */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          {activeSubTab === "groups" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-3 px-4">Numara</th>
                  <th className="py-3 px-4">Çalma Grubu</th>
                  <th className="py-3 px-4">Strateji</th>
                  <th className="py-3 px-4 text-right">Toplam</th>
                  <th className="py-3 px-4 text-right">Cevaplanan</th>
                  <th className="py-3 px-4 text-right">Cevapsız</th>
                  <th className="py-3 px-4 text-right">Cevaplama %</th>
                  <th className="py-3 px-4 text-right">Ort. Bekleme</th>
                  <th className="py-3 px-4 text-right">Ort. Görüşme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(report?.groups || []).map((g) => (
                  <tr key={g.extension} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono font-bold">{g.extension}</td>
                    <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{g.name}</td>
                    <td className="py-3 px-4 text-slate-500">{g.strategy_label}</td>
                    <td className="py-3 px-4 text-right font-bold">{g.total_calls}</td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600">{g.answered_calls}</td>
                    <td className="py-3 px-4 text-right font-bold text-rose-600">{g.missed_calls}</td>
                    <td className="py-3 px-4 text-right font-extrabold">%{g.answer_rate_pct}</td>
                    <td className="py-3 px-4 text-right">{g.avg_wait_sec} sn</td>
                    <td className="py-3 px-4 text-right">{fmtDur(g.avg_talk_sec)}</td>
                  </tr>
                ))}
                {(report?.groups || []).length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Seçilen tarih aralığında çalma grubu verisi bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeSubTab === "members" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-3 px-4">Dahili</th>
                  <th className="py-3 px-4">Abone Adı</th>
                  <th className="py-3 px-4">Gruplar</th>
                  <th className="py-3 px-4 text-right">Cevapladığı Çağrı</th>
                  <th className="py-3 px-4 text-right">Ort. Görüşme</th>
                  <th className="py-3 px-4 text-right">Toplam Görüşme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(report?.members || []).map((m) => (
                  <tr key={m.extension} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono font-bold">{m.extension}</td>
                    <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{m.full_name}</td>
                    <td className="py-3 px-4 text-slate-500">{(m.groups || []).join(", ")}</td>
                    <td className="py-3 px-4 text-right font-extrabold text-emerald-600">{m.answered_calls}</td>
                    <td className="py-3 px-4 text-right">{fmtDur(m.avg_talk_sec)}</td>
                    <td className="py-3 px-4 text-right">{fmtDur(m.total_talk_sec)}</td>
                  </tr>
                ))}
                {(report?.members || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Henüz üye cevaplama verisi bulunmuyor.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeSubTab === "calls" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-3 px-4">Tarih / Saat</th>
                  <th className="py-3 px-4">Arayan</th>
                  <th className="py-3 px-4">Çalma Grubu</th>
                  <th className="py-3 px-4">Yanıtlayan</th>
                  <th className="py-3 px-4 text-right">Bekleme</th>
                  <th className="py-3 px-4 text-right">Görüşme</th>
                  <th className="py-3 px-4">Durum</th>
                  <th className="py-3 px-4 text-right">Kayıt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(report?.calls || []).map((c) => (
                  <tr key={c.call_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono text-[11px]">{c.start_time}</td>
                    <td className="py-3 px-4 font-semibold">{c.caller_name || c.caller_number}</td>
                    <td className="py-3 px-4 font-bold">{c.ring_group_name} ({c.ring_group_extension})</td>
                    <td className="py-3 px-4">{c.answered_name}</td>
                    <td className="py-3 px-4 text-right">{c.wait_seconds} sn</td>
                    <td className="py-3 px-4 text-right">{fmtDur(c.talk_seconds)}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.status === "answered" ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300" : "bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"}`}>
                        {c.status === "answered" ? "Cevaplandı" : "Cevapsız"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {c.recording_path ? (
                        <a
                          href={`${API_BASE}/api/recordings/${encodeURIComponent(c.call_id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg ${lightBg} ${text} text-[10px] font-bold`}
                        >
                          <Play size={11} /> Dinle
                        </a>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
                {(report?.calls || []).length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      Seçilen tarih aralığında çağrı kaydı bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
