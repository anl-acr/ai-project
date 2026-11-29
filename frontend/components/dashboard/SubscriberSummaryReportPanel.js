import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneCall,
  Clock,
  Download,
  RefreshCw,
  Search,
  UserX,
  Wifi,
  WifiOff,
  ArrowUpDown,
  X,
  CheckCircle,
  PhoneMissed
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} sa ${m} dk ${r} sn`;
  if (m > 0) return `${m} dk ${r} sn`;
  return `${r} sn`;
}

function fmtShortClock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

export default function SubscriberSummaryReportPanel() {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl();

  const toIso = (d) => d.toISOString().slice(0, 10);
  const today = new Date();
  const monthAgo = new Date(today.getTime() - 30 * 86400000);

  const [startDate, setStartDate] = useState(toIso(monthAgo));
  const [endDate, setEndDate] = useState(toIso(today));
  const [department, setDepartment] = useState("");
  const [direction, setDirection] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSubTab, setActiveSubTab] = useState("summary"); // "summary" | "passive"
  const [sortBy, setSortBy] = useState("total_calls");
  const [sortDir, setSortDir] = useState("desc");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedSub, setSelectedSub] = useState(null);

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
    } else if (preset === "90d") {
      setStartDate(toIso(new Date(now.getTime() - 90 * 86400000)));
      setEndDate(end);
    } else if (preset === "month") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toIso(first));
      setEndDate(end);
    }
  };

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        direction,
        ...(department ? { department } : {}),
        ...(searchQuery.trim() ? { search: searchQuery.trim() } : {})
      });
      const res = await tenantFetch(`${API_BASE}/api/reports/subscriber-summary?${qs.toString()}`);
      if (res.ok) {
        setReport(await res.json());
      }
    } catch (e) {
      console.error("Subscriber summary report error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, startDate, endDate, department, direction, searchQuery]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const sortedSubscribers = useMemo(() => {
    const list = [...(report?.subscribers || [])];
    list.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (typeof av === "string" || typeof bv === "string") {
        const cmp = String(av || "").localeCompare(String(bv || ""), "tr", { numeric: true });
        return sortDir === "asc" ? cmp : -cmp;
      }
      const diff = (Number(av) || 0) - (Number(bv) || 0);
      return sortDir === "asc" ? diff : -diff;
    });
    return list;
  }, [report, sortBy, sortDir]);

  const passiveList = report?.passive_subscribers || [];

  const handleExportExcel = () => {
    if (!report) return;
    const wb = XLSX.utils.book_new();
    const summaryRows = sortedSubscribers.map((r) => ({
      "Dahili": r.extension,
      "Abone Adı": r.name,
      "Departman": r.department || "-",
      "Durum": r.is_online ? "Çevrimiçi" : "Çevrimdışı",
      "Gelen Toplam": r.inbound_total,
      "Gelen Cevaplanan": r.inbound_answered,
      "Gelen Cevapsız": r.inbound_missed,
      "Giden Toplam": r.outbound_total,
      "Giden Cevaplanan": r.outbound_answered,
      "Giden Cevapsız": r.outbound_missed,
      "Dahili İçi": r.internal_total,
      "Toplam Çağrı": r.total_calls,
      "Cevaplama Oranı (%)": r.answer_rate_pct,
      "Toplam Konuşma (sn)": r.total_talk_sec,
      "Toplam Konuşma": fmtShortClock(r.total_talk_sec),
      "Ort. Konuşma (sn)": r.avg_talk_sec,
      "Son Çağrı": r.last_call_at || "Hiç Çağrı Yok"
    }));
    const ws1 = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, ws1, "Abone_Cagri_Ozeti");

    const passiveRows = passiveList.map((r) => ({
      "Dahili": r.extension,
      "Abone Adı": r.name,
      "Departman": r.department || "-",
      "Kayıt Durumu": r.is_online ? "Çevrimiçi" : "Çevrimdışı",
      "IP Adresi": r.ip_address || "-",
      "Cihaz / Model": r.device_info || "-",
      "Seçili Aralıkta Çağrı": 0,
      "Son Çağrı": r.last_call_at || "Hiç Çağrı Yok"
    }));
    const ws2 = XLSX.utils.json_to_sheet(passiveRows);
    XLSX.utils.book_append_sheet(wb, ws2, "Pasif_Dahililer");

    XLSX.writeFile(wb, `Abone_Cagri_Ozeti_${startDate}_${endDate}.xlsx`);
  };

  const summary = report?.summary || {
    total_subscribers: 0,
    active_subscribers: 0,
    passive_subscribers: 0,
    online_subscribers: 0,
    offline_subscribers: 0,
    total_calls: 0,
    inbound_total: 0,
    inbound_answered: 0,
    inbound_missed: 0,
    outbound_total: 0,
    outbound_answered: 0,
    outbound_missed: 0,
    internal_total: 0,
    total_talk_sec: 0,
    avg_talk_sec: 0,
    overall_answer_rate_pct: 0
  };

  const departments = report?.departments || [];

  return (
    <div className="w-full space-y-5">
      {/* Header & Filter Bar */}
      <div className={`p-5 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Users size={20} className={text} />
              <span>Abone Çağrı Özeti &amp; Pasif Dahililer</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dahili bazlı gelen, giden ve dahili çağrı adetleri, konuşma süreleri ile hiç kullanılmayan pasif dahili envanteri.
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

        {/* Quick Date Presets + Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          {[
            { id: "today", label: "Bugün" },
            { id: "yesterday", label: "Dün" },
            { id: "7d", label: "Son 7 Gün" },
            { id: "30d", label: "Son 30 Gün" },
            { id: "90d", label: "Son 90 Gün" },
            { id: "month", label: "Bu Ay" }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition-colors"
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
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              className={`px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
            >
              <option value="all">Tüm Yönler</option>
              <option value="external">Sadece Dış Hat (Gelen/Giden)</option>
              <option value="internal">Sadece Dahili İçi</option>
            </select>
            {departments.length > 0 && (
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={`px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
              >
                <option value="">Tüm Departmanlar</option>
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            )}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Dahili veya ad ara..."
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
            <span>Abone Durumu</span>
            <Users size={15} className={text} />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary.total_subscribers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">Aktif: {summary.active_subscribers}</span>
            <span>•</span>
            <span className="text-amber-600 dark:text-amber-400 font-bold">Pasif: {summary.passive_subscribers}</span>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Gelen Çağrı</span>
            <PhoneIncoming size={15} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary.inbound_total}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-emerald-600 dark:text-emerald-400">{summary.inbound_answered}</strong> • Cevapsız: <strong className="text-rose-500">{summary.inbound_missed}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Giden Çağrı</span>
            <PhoneOutgoing size={15} className="text-sky-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary.outbound_total}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevap: <strong className="text-sky-600 dark:text-sky-400">{summary.outbound_answered}</strong> • Cevapsız: <strong>{summary.outbound_missed}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Dahili Görüşme</span>
            <PhoneCall size={15} className="text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary.internal_total}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cevaplama Oranı: <strong className={text}>%{summary.overall_answer_rate_pct}</strong>
          </div>
        </div>

        <div className={`p-4 bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm`}>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Toplam Konuşma</span>
            <Clock size={15} className={text} />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5 font-mono">
            {fmtShortClock(summary.total_talk_sec)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Ort. Süre: <strong>{fmtDur(summary.avg_talk_sec)}</strong>
          </div>
        </div>
      </div>

      {/* Sub-Tabs: Abone Çağrı Adetleri vs Pasif Dahililer */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${borderLight} shadow-sm overflow-hidden`}>
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSubTab("summary")}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
                activeSubTab === "summary"
                  ? `${bg} text-white shadow-sm`
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Users size={14} />
              <span>Abone Çağrı Adetleri ({sortedSubscribers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab("passive")}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
                activeSubTab === "passive"
                  ? `${bg} text-white shadow-sm`
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <UserX size={14} />
              <span>Pasif Dahililer &amp; Cihaz Durumu ({passiveList.length})</span>
            </button>
          </div>
          <div className="text-[11px] text-slate-400">
            {activeSubTab === "summary"
              ? "Detaylı çağrı listesini görmek için bir abone satırına tıklayın."
              : "Seçili tarih aralığında hiç çağrı yapmamış / almamış dahililer listelenir."}
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Rapor hesaplanıyor...</div>
        ) : activeSubTab === "summary" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  {[
                    { key: "extension", label: "Dahili" },
                    { key: "name", label: "Abone Adı" },
                    { key: "department", label: "Departman" },
                    { key: "inbound_total", label: "Gelen (Cvp/Cvpsız)" },
                    { key: "outbound_total", label: "Giden (Cvp/Cvpsız)" },
                    { key: "internal_total", label: "Dahili İçi" },
                    { key: "total_calls", label: "Toplam Adet" },
                    { key: "answer_rate_pct", label: "Cevaplama %" },
                    { key: "total_talk_sec", label: "Toplam Süre" },
                    { key: "last_call_at", label: "Son Çağrı" }
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      className="px-4 py-3 cursor-pointer hover:text-slate-800 dark:hover:text-white select-none whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.label}
                        <ArrowUpDown size={11} className={sortBy === col.key ? text : "opacity-40"} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {sortedSubscribers.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                      Seçili filtreye uygun abone kaydı bulunamadı.
                    </td>
                  </tr>
                ) : (
                  sortedSubscribers.map((row) => (
                    <tr
                      key={row.extension}
                      onClick={() => setSelectedSub(row)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${row.is_online ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"}`}
                            title={row.is_online ? `Çevrimiçi (${row.ip_address || "Aktif"})` : "Çevrimdışı"}
                          />
                          {row.extension}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {row.department || "-"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-slate-800 dark:text-white">{row.inbound_total}</span>
                        <span className="text-[11px] text-slate-400 ml-1.5">
                          (<span className="text-emerald-600 dark:text-emerald-400">{row.inbound_answered}</span> /{" "}
                          <span className="text-rose-500">{row.inbound_missed}</span>)
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-slate-800 dark:text-white">{row.outbound_total}</span>
                        <span className="text-[11px] text-slate-400 ml-1.5">
                          (<span className="text-sky-600 dark:text-sky-400">{row.outbound_answered}</span> /{" "}
                          <span>{row.outbound_missed}</span>)
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                        {row.internal_total}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg font-extrabold ${row.total_calls > 0 ? `${lightBg} ${text}` : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}>
                          {row.total_calls}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold">
                        {row.total_calls > 0 ? (
                          <span className={row.answer_rate_pct >= 80 ? "text-emerald-600 dark:text-emerald-400" : row.answer_rate_pct >= 50 ? "text-amber-600 dark:text-amber-400" : "text-rose-500"}>
                            %{row.answer_rate_pct}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {fmtShortClock(row.total_talk_sec)}
                        {row.avg_talk_sec > 0 && (
                          <span className="block text-[10px] text-slate-400">Ort: {fmtDur(row.avg_talk_sec)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {row.last_call_at || <span className="text-amber-500 font-sans font-bold">Hiç Çağrı Yok</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Passive Subscribers & Device Inventory Tab */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Dahili</th>
                  <th className="px-4 py-3">Abone Adı</th>
                  <th className="px-4 py-3">Departman</th>
                  <th className="px-4 py-3">Kayıt Durumu (SIP / Web)</th>
                  <th className="px-4 py-3">IP Adresi</th>
                  <th className="px-4 py-3">Cihaz / Model</th>
                  <th className="px-4 py-3">Aralıkta Çağrı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {passiveList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-emerald-600 dark:text-emerald-400 font-bold">
                      Harika! Seçili tarih aralığında tüm dahililer en az 1 çağrıda aktif olmuş.
                    </td>
                  </tr>
                ) : (
                  passiveList.map((row) => (
                    <tr key={row.extension} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-extrabold text-slate-900 dark:text-white">{row.extension}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">{row.name}</td>
                      <td className="px-4 py-3 text-slate-500">{row.department || "-"}</td>
                      <td className="px-4 py-3">
                        {row.is_online ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <Wifi size={12} /> Çevrimiçi (Boşta)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                            <WifiOff size={12} /> Çevrimdışı
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{row.ip_address || "-"}</td>
                      <td className="px-4 py-3 text-[11px] text-slate-500">{row.device_info || "-"}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          0 Çağrı
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Subscriber CDR Drill-Down Drawer Modal */}
      {selectedSub && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex justify-end"
          onClick={() => setSelectedSub(null)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {selectedSub.name} ({selectedSub.extension}) — Çağrı Detayları
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {startDate} — {endDate} • Toplam {selectedSub.total_calls} çağrı (Son 50 kayıt gösterilir)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {(selectedSub.recent_calls || []).length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  Bu aboneye ait çağrı kaydı bulunmuyor.
                </div>
              ) : (
                selectedSub.recent_calls.map((c, idx) => (
                  <div
                    key={c.id || idx}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {c.answered ? (
                        <CheckCircle size={16} className="text-emerald-500 shrink-0" />
                      ) : (
                        <PhoneMissed size={16} className="text-rose-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-white truncate">
                          {c.peer_name ? `${c.peer_name} (${c.peer_number})` : c.peer_number || "-"}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {c.start_time} •{" "}
                          {c.direction === "inbound"
                            ? "Gelen"
                            : c.direction === "outbound"
                              ? "Giden"
                              : c.direction === "internal_in"
                                ? "Dahili Gelen"
                                : "Dahili Giden"}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                        {c.answered ? fmtDur(c.talk_duration) : "Cevapsız"}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
