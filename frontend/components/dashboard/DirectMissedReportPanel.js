import React, { useState, useEffect, useCallback } from "react";
import {
  PhoneMissed,
  PhoneForwarded,
  CheckCircle,
  AlertTriangle,
  Clock,
  Download,
  RefreshCw,
  Search
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} sa ${m} dk`;
  if (m > 0) return `${m} dk ${r} sn`;
  return `${r} sn`;
}

export default function DirectMissedReportPanel() {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl();

  const toIso = (d) => d.toISOString().slice(0, 10);
  const today = new Date();
  const weekAgo = new Date(today.getTime() - 7 * 86400000);

  const [startDate, setStartDate] = useState(toIso(weekAgo));
  const [endDate, setEndDate] = useState(toIso(today));
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "pending" | "returned"
  const [targetExt, setTargetExt] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyPreset = (preset) => {
    const now = new Date();
    const end = toIso(now);
    if (preset === "today") {
      setStartDate(end);
      setEndDate(end);
    } else if (preset === "yesterday") {
      const y = new Date(now.getTime() - 86400000);
      setStartDate(toIso(y));
      setEndDate(toIso(y));
    } else if (preset === "7d") {
      setStartDate(toIso(new Date(now.getTime() - 7 * 86400000)));
      setEndDate(end);
    } else if (preset === "30d") {
      setStartDate(toIso(new Date(now.getTime() - 30 * 86400000)));
      setEndDate(end);
    }
  };

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        status_filter: statusFilter,
        ...(targetExt ? { target_ext: targetExt } : {}),
        ...(searchQuery.trim() ? { search: searchQuery.trim() } : {})
      });
      const res = await tenantFetch(`${API_BASE}/api/reports/direct-missed?${qs.toString()}`);
      if (res.ok) {
        setReport(await res.json());
      }
    } catch (e) {
      console.error("Direct missed report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, statusFilter, targetExt, searchQuery]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = () => {
    if (!report) return;
    const rows = (report.items || []).map((item) => ({
      "Tarih / Saat": item.start_time,
      "Arayan Numara": item.caller_number,
      "Rehber Adı": item.contact_name || "-",
      "Hedef (Dahili / Grup)": item.target_label,
      "Çalma Süresi (sn)": item.ring_duration_sec,
      "Geri Dönüş Durumu":
        item.callback_type === "outbound_callback"
          ? "Biz Geri Aradık"
          : item.callback_type === "inbound_reconnected"
            ? "Arayan Tekrar Ulaştı"
            : "Geri Dönülmedi (Bekliyor)",
      "Geri Dönüş Zamanı": item.callback_at || "-",
      "Geri Dönen Dahili": item.callback_by_name ? `${item.callback_by_name} (${item.callback_by_ext})` : "-",
      "Geri Dönüş Gecikmesi": item.callback_delay_sec != null ? fmtDur(item.callback_delay_sec) : "-"
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Dogrudan_Cevapsizlar");
    XLSX.writeFile(wb, `Dogrudan_Cevapsiz_Geri_Donus_${startDate}_${endDate}.xlsx`);
  };

  const summary = report?.summary || {
    total_missed: 0,
    returned_count: 0,
    pending_count: 0,
    outbound_callback_count: 0,
    inbound_reconnected_count: 0,
    return_rate_pct: 0,
    avg_callback_delay_sec: 0
  };
  const byTarget = report?.by_target || [];
  const items = report?.items || [];

  return (
    <div className="w-full space-y-5">
      {/* Header & Filters */}
      <div className={`p-5 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <PhoneMissed size={20} className={text} />
              <span>Doğrudan Cevapsız Çağrı &amp; Geri Dönüş Takibi</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dahililere veya çalma gruplarına dış hattan gelip cevaplanamayan çağrılar ve 48 saat içindeki otomatik geri dönüş durumu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchReport}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              <span>Yenile</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!report}
              className={`px-3.5 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50`}
            >
              <Download size={14} />
              <span>Excel İndir</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          {[
            { id: "today", label: "Bugün" },
            { id: "yesterday", label: "Dün" },
            { id: "7d", label: "Son 7 Gün" },
            { id: "30d", label: "Son 30 Gün" }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              {p.label}
            </button>
          ))}

          <div className="flex items-center gap-1.5 ml-auto flex-wrap">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
            />
            <span className="text-xs text-slate-400">—</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
            >
              <option value="all">Tüm Cevapsızlar</option>
              <option value="pending">Sadece Geri Dönülmemişler</option>
              <option value="returned">Sadece Geri Dönülenler</option>
            </select>
            {byTarget.length > 0 && (
              <select
                value={targetExt}
                onChange={(e) => setTargetExt(e.target.value)}
                className={`px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
              >
                <option value="">Tüm Hedefler</option>
                {byTarget.map((t) => (
                  <option key={t.target} value={t.target}>
                    {t.label} ({t.pending} bekleyen)
                  </option>
                ))}
              </select>
            )}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Numara veya kişi ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring} w-44`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Toplam Cevapsız</span>
            <PhoneMissed size={15} className="text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary.total_missed}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Kuyruk dışı doğrudan çağrılar</div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Geri Dönülmemiş</span>
            <AlertTriangle size={15} className="text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1.5">
            {summary.pending_count}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Takip / arama bekliyor</div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Geri Dönülen</span>
            <CheckCircle size={15} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            {summary.returned_count}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Biz Aradık: <strong>{summary.outbound_callback_count}</strong> • Tekrar Ulaştı: <strong>{summary.inbound_reconnected_count}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Geri Dönüş Oranı</span>
            <PhoneForwarded size={15} className={text} />
          </div>
          <div className={`text-2xl font-extrabold mt-1.5 ${text}`}>
            %{summary.return_rate_pct}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">48 saat penceresi</div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Ort. Dönüş Süresi</span>
            <Clock size={15} className="text-indigo-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary.avg_callback_delay_sec > 0 ? fmtDur(summary.avg_callback_delay_sec) : "-"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Cevapsızdan geri aramaya</div>
        </div>
      </div>

      {/* Target Breakdown Quick Chips */}
      {byTarget.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTargetExt("")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              !targetExt
                ? `${lightBg} ${text} ${border}`
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Tümü
          </button>
          {byTarget.slice(0, 12).map((t) => (
            <button
              key={t.target}
              type="button"
              onClick={() => setTargetExt(targetExt === t.target ? "" : t.target)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                targetExt === t.target
                  ? `${lightBg} ${text} ${border}`
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300"
              }`}
            >
              <span>{t.label}</span>
              {t.pending > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white">
                  {t.pending}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Detailed Missed Calls Table */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Veriler yükleniyor...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Tarih / Saat</th>
                  <th className="px-4 py-3">Arayan</th>
                  <th className="px-4 py-3">Hedef (Dahili / Grup)</th>
                  <th className="px-4 py-3">Çalma Süresi</th>
                  <th className="px-4 py-3">Geri Dönüş Durumu</th>
                  <th className="px-4 py-3">Geri Dönüş Detayı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      Seçili kriterlere uygun doğrudan cevapsız çağrı bulunamadı.
                    </td>
                  </tr>
                ) : (
                  items.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.start_time}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-extrabold text-slate-900 dark:text-white">
                          {item.caller_number}
                        </div>
                        {item.contact_name && (
                          <div className="text-[11px] text-slate-500 font-semibold">{item.contact_name}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {item.target_label}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                        {fmtDur(item.ring_duration_sec)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {item.callback_type === "outbound_callback" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <CheckCircle size={12} /> Biz Geri Aradık
                          </span>
                        ) : item.callback_type === "inbound_reconnected" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                            <CheckCircle size={12} /> Tekrar Ulaştı
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                            <AlertTriangle size={12} /> Geri Dönülmedi
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.callback_status === "returned" ? (
                          <div>
                            <div className="font-bold">
                              {item.callback_by_name} ({item.callback_by_ext})
                            </div>
                            <div className="text-slate-400 font-mono">
                              {item.callback_at} • +{fmtDur(item.callback_delay_sec)} sonra
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
