import React, { useState, useEffect, useCallback } from "react";
import { Users, Clock, TrendingUp, Calendar, Plus, Trash2, RefreshCw, Activity } from "lucide-react";
import { useTheme } from "../../utils/theme";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import { formatLocalYmd } from "../../utils/dateUtils";

export default function WfmForecastPanel({ apiBase, tenantFetch, agents = [] }) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();

  const [lookbackDays, setLookbackDays] = useState(28);
  const [targetSlaPct, setTargetSlaPct] = useState(85);
  const [slaSeconds, setSlaSeconds] = useState(20);
  const [shrinkagePct, setShrinkagePct] = useState(30);
  const [dayFilter, setDayFilter] = useState("weekday");
  const [loading, setLoading] = useState(false);
  const [forecast, setForecast] = useState(null);

  // Shrinkage entries
  const [shrinkageData, setShrinkageData] = useState({ items: [], total_hours: 0, by_category: [] });
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEntry, setNewEntry] = useState({
    extension: "",
    entry_date: formatLocalYmd(),
    category: "izin",
    hours: 8,
    note: ""
  });
  const [savingEntry, setSavingEntry] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        lookback_days: String(lookbackDays),
        target_sla_pct: String(targetSlaPct),
        sla_seconds: String(slaSeconds),
        shrinkage_pct: String(shrinkagePct),
        day_filter: dayFilter
      });
      const [fRes, sRes] = await Promise.all([
        tenantFetch(`${apiBase}/api/reports/enterprise/wfm-erlang-forecast?${qs.toString()}`),
        tenantFetch(`${apiBase}/api/wfm/shrinkage`)
      ]);
      if (fRes.ok) setForecast(await fRes.json());
      if (sRes.ok) setShrinkageData(await sRes.json());
    } catch (err) {
      console.error("[WfmForecastPanel] Load error:", err);
    } finally {
      setLoading(false);
    }
  }, [apiBase, tenantFetch, lookbackDays, targetSlaPct, slaSeconds, shrinkagePct, dayFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddShrinkage = async (e) => {
    e.preventDefault();
    setSavingEntry(true);
    try {
      const matchedAg = (agents || []).find((a) => String(a.extension) === String(newEntry.extension));
      const res = await tenantFetch(`${apiBase}/api/wfm/shrinkage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newEntry,
          agent_name: matchedAg ? matchedAg.agent_name : ""
        })
      });
      if (res.ok) {
        setShowAddForm(false);
        setNewEntry({
          extension: "",
          entry_date: formatLocalYmd(),
          category: "izin",
          hours: 8,
          note: ""
        });
        loadAll();
      }
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteShrinkage = async () => {
    if (!deleteTarget) return;
    try {
      await tenantFetch(`${apiBase}/api/wfm/shrinkage/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      loadAll();
    } catch (e) {}
  };

  const summary = forecast?.summary || {};
  const hourlyRows = forecast?.hourly_forecast || [];
  const activeHours = hourlyRows.filter((r) => r.hour_num >= 8 && r.hour_num <= 21);
  const maxSched = Math.max(1, ...activeHours.map((r) => r.scheduled_agents_needed || 0));

  return (
    <div className="space-y-5">
      {/* Parameters Bar */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-wrap items-end gap-3 justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Hedef SLA (%)</label>
            <input
              type="number"
              min={50}
              max={99}
              value={targetSlaPct}
              onChange={(e) => setTargetSlaPct(Math.max(50, Math.min(99, Number(e.target.value) || 85)))}
              className={`w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">SLA Eşiği (sn)</label>
            <input
              type="number"
              min={5}
              max={120}
              value={slaSeconds}
              onChange={(e) => setSlaSeconds(Math.max(5, Math.min(120, Number(e.target.value) || 20)))}
              className={`w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Fire / Shrinkage (%)</label>
            <input
              type="number"
              min={0}
              max={65}
              value={shrinkagePct}
              onChange={(e) => setShrinkagePct(Math.max(0, Math.min(65, Number(e.target.value) || 0)))}
              className={`w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Veri Penceresi</label>
            <select
              value={lookbackDays}
              onChange={(e) => setLookbackDays(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value={14}>Son 14 Gün</option>
              <option value={28}>Son 28 Gün</option>
              <option value={60}>Son 60 Gün</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Gün Tipi</label>
            <select
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="weekday">Hafta İçi</option>
              <option value="weekend">Hafta Sonu</option>
              <option value="all">Tüm Günler</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50`}
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Hesapla
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Zirve Saat &amp; Ort. Çağrı</div>
          <div className={`text-xl font-black mt-1 ${text}`}>{summary.peak_hour || "-"} • {summary.peak_calls || 0} çağrı/saat</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Baz: {summary.sample_calls || 0} çağrı ({summary.lookback_days || lookbackDays} gün)</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Zirve Net Temsilci (Erlang-C)</div>
          <div className="text-xl font-black text-slate-800 dark:text-white mt-1">{summary.peak_net_agents || 0} Temsilci</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Ort. AHT: {summary.avg_aht_sec || 180} sn • Hedef %{targetSlaPct}</div>
        </div>
        <div className={`p-4 rounded-2xl border ${borderLight} ${lightBg}`}>
          <div className="text-[10px] font-bold text-slate-500 uppercase">Fire Dahil Planlı Temsilci</div>
          <div className={`text-xl font-black mt-1 ${text}`}>{summary.peak_scheduled_agents || 0} Temsilci</div>
          <div className="text-[10px] text-slate-500 mt-0.5">%{shrinkagePct} Shrinkage (izin/mola/eğitim) dahil</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Kayıtlı İzin / Fire (Shrinkage)</div>
          <div className="text-xl font-black text-slate-800 dark:text-white mt-1">{shrinkageData.total_hours || 0} Saat</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Ölçülen Ekip Firesi: %{summary.measured_shrinkage_pct || 0}</div>
        </div>
      </div>

      {/* Pure-SVG Hourly Staffing Chart */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <TrendingUp size={14} className={text} /> Saatlik Erlang-C Temsilci İhtiyacı (08:00 - 21:00)
          </h4>
          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500">
            <span className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-sm ${bg}`} /> Planlı (Fire Dahil)</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Net Erlang-C</span>
          </div>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-2 items-end h-40 pt-4">
          {activeHours.map((r) => {
            const schedH = Math.max(6, Math.round(((r.scheduled_agents_needed || 0) / maxSched) * 100));
            const netH = Math.max(4, Math.round(((r.net_agents_needed || 0) / maxSched) * 100));
            return (
              <div key={r.hour} className="flex flex-col items-center gap-1 h-full justify-end" title={`${r.hour}: ${r.avg_calls} çağrı/saat • Net: ${r.net_agents_needed} • Planlı: ${r.scheduled_agents_needed} • Tahmini SLA: %${r.predicted_sla_pct}`}>
                <span className="text-[9px] font-extrabold text-slate-500">{r.scheduled_agents_needed}</span>
                <div className="w-full flex items-end justify-center gap-0.5 h-24">
                  <div className={`w-2.5 rounded-t-md ${bg} opacity-85 transition-all`} style={{ height: `${schedH}%` }} />
                  <div className="w-2.5 rounded-t-md bg-emerald-500 transition-all" style={{ height: `${netH}%` }} />
                </div>
                <span className="text-[9px] font-mono font-bold text-slate-400">{r.hour.slice(0, 2)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Hourly Erlang-C Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500 font-extrabold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-2.5 text-left">Saat Dilimi</th>
                <th className="px-3 py-2.5 text-right">Ort. Çağrı</th>
                <th className="px-3 py-2.5 text-right">Ort. AHT</th>
                <th className="px-3 py-2.5 text-right">Erlang Yükü</th>
                <th className="px-3 py-2.5 text-right">Net Temsilci</th>
                <th className="px-3 py-2.5 text-right">Planlı (Fire Dahil)</th>
                <th className="px-3 py-2.5 text-right">Tahmini SLA</th>
                <th className="px-3 py-2.5 text-right">Tahmini ASA</th>
                <th className="px-3 py-2.5 text-right">Occupancy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeHours.map((r) => (
                <tr key={r.hour} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-2 font-mono font-bold text-slate-800 dark:text-white">{r.hour} - {String(r.hour_num + 1).padStart(2, "0")}:00</td>
                  <td className="px-3 py-2 text-right font-semibold">{r.avg_calls}</td>
                  <td className="px-3 py-2 text-right text-slate-500">{r.avg_aht_sec} sn</td>
                  <td className="px-3 py-2 text-right font-mono">{r.erlang_load}</td>
                  <td className="px-3 py-2 text-right font-extrabold text-emerald-600 dark:text-emerald-400">{r.net_agents_needed}</td>
                  <td className={`px-3 py-2 text-right font-black ${text}`}>{r.scheduled_agents_needed}</td>
                  <td className="px-3 py-2 text-right font-semibold">%{r.predicted_sla_pct}</td>
                  <td className="px-3 py-2 text-right text-slate-500">{r.predicted_asa_sec} sn</td>
                  <td className="px-3 py-2 text-right text-slate-500">%{r.predicted_occupancy_pct}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shrinkage (İzin / Rapor / Eğitim) Kayıt Yönetimi */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
              <Calendar size={14} className={text} /> İzin, Rapor &amp; Eğitim (Shrinkage) Kayıtları
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Planlı/plansız devamsızlık, eğitim ve toplantı sürelerini kaydederek gerçek ekip firesini takip edin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            title="Yeni İzin / Fire Kaydı Ekle"
            className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 text-white ${bg} ${hover} shadow-sm transition cursor-pointer`}
          >
            <Plus size={16} />
          </button>
        </div>

        {showAddForm && (
          <form onSubmit={handleAddShrinkage} className={`p-3.5 rounded-xl border ${borderLight} ${lightBg} grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end`}>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Temsilci</label>
              <select
                value={newEntry.extension}
                onChange={(e) => setNewEntry((p) => ({ ...p, extension: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="">Genel / Ekip</option>
                {(agents || []).map((a) => (
                  <option key={a.extension} value={a.extension}>{a.agent_name} ({a.extension})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Tarih</label>
              <input
                type="date"
                value={newEntry.entry_date}
                onChange={(e) => setNewEntry((p) => ({ ...p, entry_date: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Kategori</label>
              <select
                value={newEntry.category}
                onChange={(e) => setNewEntry((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="izin">Yıllık / Günlük İzin</option>
                <option value="rapor">Sağlık Raporu</option>
                <option value="egitim">Eğitim / Koçluk</option>
                <option value="toplanti">Toplantı / Brifing</option>
                <option value="teknik">Teknik Arıza</option>
                <option value="diger">Diğer</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Süre (Saat)</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                value={newEntry.hours}
                onChange={(e) => setNewEntry((p) => ({ ...p, hours: Number(e.target.value) || 1 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Not (opsiyonel)"
                value={newEntry.note}
                onChange={(e) => setNewEntry((p) => ({ ...p, note: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                disabled={savingEntry}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white ${bg} ${hover} shrink-0 cursor-pointer`}
              >
                Kaydet
              </button>
            </div>
          </form>
        )}

        {(shrinkageData.items || []).length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-400">Henüz kayıtlı izin, rapor veya eğitim girişi yok.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(shrinkageData.items || []).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-[11px] font-bold text-slate-500">{item.entry_date}</span>
                  <span className="font-bold text-slate-800 dark:text-white truncate">{item.agent_name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                    {item.category_label}
                  </span>
                  {item.note && <span className="text-[11px] text-slate-500 truncate">{item.note}</span>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-extrabold text-slate-700 dark:text-slate-200">{item.hours} saat</span>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                    title="Kaydı Sil"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteShrinkage}
        title="Shrinkage Kaydını Sil"
        message={deleteTarget ? `${deleteTarget.agent_name} (${deleteTarget.entry_date} • ${deleteTarget.hours} saat) kaydını silmek istediğinize emin misiniz?` : ""}
      />
    </div>
  );
}
