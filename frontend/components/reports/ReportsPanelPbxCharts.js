import React from "react";
import {
  ReportChartGrid,
  DonutChartCard,
  VerticalBarTrendCard,
  HorizontalRankCard,
  BucketDistributionCard,
  ChartEmptyState,
  buildHourlySeries,
  buildDailySeries,
  formatChartDuration,
} from "./ReportChartsKit";

const DONUT_PALETTE = [
  { color: "#10b981", dot: "bg-emerald-500" },
  { color: "#0ea5e9", dot: "bg-sky-500" },
  { color: "#8b5cf6", dot: "bg-violet-500" },
  { color: "#f59e0b", dot: "bg-amber-500" },
  { color: "#f43f5e", dot: "bg-rose-500" },
  { color: "#6366f1", dot: "bg-indigo-500" },
  { color: "#14b8a6", dot: "bg-teal-500" },
  { color: "#64748b", dot: "bg-slate-500" },
];

function isAnsweredCallLabel(lbl) {
  const s = String(lbl || "").toLowerCase();
  return (
    s.includes("cevapland") ||
    s.includes("tamamland") ||
    s.includes("answered") ||
    s.includes("aktif") ||
    s.includes("aktar")
  );
}

/**
 * Tailored Pure-SVG Visual Chart Views for the 7 PBX report modes hosted in ReportsPanel:
 * audio | trunk | did | trunk-minutes | invalid-calls | ivr-drop | transfer-hold
 */
export default function ReportsPanelPbxCharts({
  viewMode,
  filteredCalls = [],
  trunks = [],
  didReportData = null,
  trunkMinutesReportData = null,
  invalidCallsReportData = null,
  ivrReportData = null,
  transferHoldReportData = null,
  getCallDirection,
  getCallStatus,
  getCallDurations,
  getConversant,
  matchCallToTrunkObj,
}) {
  // 1. SES KAYITLARI (audio)
  if (viewMode === "audio") {
    const audioCalls = (filteredCalls || []).filter(
      (c) => Boolean(c.recording_url || c.recording_path || c.has_recording) || (filteredCalls || []).length > 0
    );
    const list = audioCalls.length > 0 ? audioCalls : filteredCalls;
    if (!list || list.length === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const dirCounts = { Gelen: 0, Giden: 0, Dahili: 0, Diğer: 0 };
    const durBuckets = [
      { label: "0 – 30 sn", count: 0, color: "bg-sky-500" },
      { label: "31 – 60 sn", count: 0, color: "bg-indigo-500" },
      { label: "1 – 3 dk", count: 0, color: "bg-emerald-500" },
      { label: "3 – 5 dk", count: 0, color: "bg-amber-500" },
      { label: "5+ dk", count: 0, color: "bg-rose-500" },
    ];
    const agentMap = new Map();
    let totalSec = 0;

    list.forEach((c) => {
      const dir = getCallDirection ? getCallDirection(c) : "Diğer";
      if (dir === "Gelen") dirCounts.Gelen += 1;
      else if (dir === "Giden") dirCounts.Giden += 1;
      else if (dir === "Dahili") dirCounts.Dahili += 1;
      else dirCounts.Diğer += 1;

      const sec = Number(getCallDurations ? getCallDurations(c)?.talkSecs : c.duration_talk || c.duration_total || 0);
      totalSec += Math.max(0, sec);
      if (sec <= 30) durBuckets[0].count += 1;
      else if (sec <= 60) durBuckets[1].count += 1;
      else if (sec <= 180) durBuckets[2].count += 1;
      else if (sec <= 300) durBuckets[3].count += 1;
      else durBuckets[4].count += 1;

      const conv = String((getConversant && getConversant(c)) || "").trim();
      if (conv && conv !== "-" && conv !== "Bilinmiyor") {
        const cur = agentMap.get(conv) || { name: conv, count: 0, sec: 0 };
        cur.count += 1;
        cur.sec += Math.max(0, sec);
        agentMap.set(conv, cur);
      }
    });

    const dailySeries = buildDailySeries(list, (c) => c.start_time);
    const topAgents = Array.from(agentMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Ses Kaydı Yön Dağılımı"
          subtitle="Kayıt altına alınan görüşmelerin yön bazlı oranları"
          badge={`${list.length} Kayıt`}
          centerValue={list.length}
          centerLabel="Ses Kaydı"
          segments={[
            { label: "Gelen", value: dirCounts.Gelen, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Giden", value: dirCounts.Giden, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Dahili", value: dirCounts.Dahili, color: "#8b5cf6", dot: "bg-violet-500" },
            ...(dirCounts.Diğer > 0 ? [{ label: "Diğer", value: dirCounts.Diğer, color: "#64748b", dot: "bg-slate-500" }] : []),
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük Ses Kaydı Trendi"
          subtitle="Seçili aralıkta gün bazlı oluşturulan ses kaydı adedi"
          badge={`Toplam: ${formatChartDuration(totalSec)}`}
          items={dailySeries}
          formatTooltip={(d) => `${d.label} — ${d.total} ses kaydı`}
        />
        <BucketDistributionCard
          title="Kayıt Süresi Dilimleri"
          subtitle="Ses kayıtlarının uzunluk aralıklarına göre dağılımı"
          badge={`Ort: ${formatChartDuration(list.length > 0 ? totalSec / list.length : 0)}`}
          buckets={durBuckets}
          totalOverride={list.length}
        />
        <HorizontalRankCard
          title="En Çok Ses Kaydına Sahip Dahililer"
          subtitle="İlk 8 dahili / temsilci — kayıt adedi ve toplam kayıt süresi"
          items={topAgents.map((a) => ({
            key: a.name,
            label: a.name,
            value: a.count,
            valueText: `${a.count} kayıt`,
            subText: `(${formatChartDuration(a.sec)})`,
            subTextClass: "text-slate-400",
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 2. HAT KAPASİTE RAPORU (trunk)
  if (viewMode === "trunk") {
    const extCalls = (filteredCalls || []).filter((c) => {
      const dir = getCallDirection ? getCallDirection(c) : "";
      return dir === "Gelen" || dir === "Giden" || Boolean(c.resolved_trunk_name);
    });
    const list = extCalls.length > 0 ? extCalls : filteredCalls;
    if (!list || list.length === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const trunkMap = new Map();
    list.forEach((c) => {
      const matched = matchCallToTrunkObj ? matchCallToTrunkObj(c) : null;
      const tName = String(c.resolved_trunk_name || matched?.trunk_name || matched?.name || "Varsayılan Dış Hat").trim();
      const cur = trunkMap.get(tName) || { name: tName, total: 0, answered: 0, sec: 0 };
      cur.total += 1;
      const answered = isAnsweredCallLabel(getCallStatus ? getCallStatus(c) : c.status);
      if (answered) cur.answered += 1;
      cur.sec += Number(getCallDurations ? getCallDurations(c)?.talkSecs : c.duration_talk || 0);
      trunkMap.set(tName, cur);
    });

    const trunkList = Array.from(trunkMap.values()).sort((a, b) => b.total - a.total);
    const hourlyTrunk = buildHourlySeries(list, (c) => c.start_time, (c) => (getCallDirection ? getCallDirection(c) === "Gelen" : true));
    const peakHour = hourlyTrunk.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyTrunk[0]);
    const dailyTrunk = buildDailySeries(list, (c) => c.start_time, (c) => isAnsweredCallLabel(getCallStatus ? getCallStatus(c) : c.status));

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Dış Hat (Trunk) Trafik Payı"
          subtitle="Operatör hatlarına göre çağrı dağılımı"
          badge={`${trunkList.length} Hat`}
          centerValue={list.length}
          centerLabel="Dış Çağrı"
          segments={trunkList.slice(0, 7).map((t, i) => ({
            label: t.name,
            value: t.total,
            color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <VerticalBarTrendCard
          title="Saatlik Hat Yoğunluğu (00:00 – 23:00)"
          subtitle="Saat bazlı gelen ve giden dış hat trafiği"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-sky-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          legend={[
            { label: "Gelen", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Giden", dotClass: "bg-sky-500", textClass: "text-sky-600 dark:text-sky-400" },
          ]}
          items={hourlyTrunk}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Gelen: ${h.primary}, Giden: ${h.secondary})`}
        />
        <HorizontalRankCard
          title="Hat Bazlı Çağrı Hacmi & Cevaplama"
          subtitle="Her dış hattın toplam çağrı ve cevaplama başarısı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          items={trunkList.slice(0, 8).map((t) => ({
            key: t.name,
            label: t.name,
            value: t.total,
            primaryValue: t.answered,
            valueText: `${t.total} çağrı`,
            subText: `(%${t.total > 0 ? Math.round((t.answered / t.total) * 100) : 0} • ${formatChartDuration(t.sec)})`,
          }))}
        />
        <VerticalBarTrendCard
          title="Günlük Dış Hat Trafik Trendi"
          subtitle="Gün bazlı cevaplanan ve cevapsız dış hat çağrıları"
          badge={`Günlük Ort: ${dailyTrunk.length > 0 ? Math.round(list.length / dailyTrunk.length) : 0}`}
          legend={[
            { label: "Cevaplanan", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Cevapsız", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={dailyTrunk}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Cevaplanan: ${d.primary}, Cevapsız: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 3. DID RAPORU (did)
  if (viewMode === "did") {
    const rows = didReportData?.rows || [];
    const kpis = didReportData?.kpis || {};
    if (rows.length === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const activeDids = rows.filter((r) => r.trafficStatus === "active").length;
    const onlyOutDids = rows.filter((r) => r.trafficStatus === "no_inbound").length;
    const idleDids = rows.filter((r) => r.trafficStatus === "idle").length;
    const totalIn = rows.reduce((s, r) => s + (Number(r.inboundCount) || 0), 0);
    const totalOut = rows.reduce((s, r) => s + (Number(r.outboundCount) || 0), 0);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="DID Aktivite Durumu"
          subtitle="Tanımlı DID numaralarının çağrı alma durumları"
          badge={`${rows.length} DID`}
          centerValue={rows.length}
          centerLabel="Tanımlı DID"
          segments={[
            { label: "Aktif (Gelen Çağrı Alan)", value: activeDids, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Yalnızca Giden", value: onlyOutDids, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Pasif (Sıfır Trafik)", value: idleDids, color: "#f59e0b", dot: "bg-amber-500" },
          ]}
        />
        <DonutChartCard
          title="DID Gelen vs. Giden Trafik Payı"
          subtitle="Seçili DID numaralarındaki toplam gelen ve giden çağrı oranı"
          badge={`${totalIn + totalOut} Çağrı`}
          centerValue={totalIn + totalOut}
          centerLabel="Toplam"
          segments={[
            { label: "Gelen Çağrılar", value: totalIn, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Giden Çağrılar", value: totalOut, color: "#3b82f6", dot: "bg-blue-500" },
          ]}
        />
        <HorizontalRankCard
          title="En Yoğun DID Numaraları (Çağrı Adedi)"
          subtitle="İlk 8 DID — gelen (yeşil) / giden (mavi) kırılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-blue-500/85"
          items={[...rows]
            .sort((a, b) => (Number(b.totalCalls) || 0) - (Number(a.totalCalls) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.key,
              label: r.displayNumber || r.key,
              value: Number(r.totalCalls) || 0,
              primaryValue: Number(r.inboundCount) || 0,
              valueText: `${r.totalCalls || 0} çağrı`,
              subText: `(${r.inboundCount || 0} gel • ${r.outboundCount || 0} gid)`,
            }))}
        />
        <HorizontalRankCard
          title="En Yüksek Görüşme Süreli DID'ler"
          subtitle="Toplam gelen + giden konuşma süresine göre ilk 8 DID"
          badge={formatChartDuration((kpis.totalInboundSec || 0) + (kpis.totalOutboundSec || 0))}
          items={[...rows]
            .sort((a, b) => (Number(b.totalSeconds) || 0) - (Number(a.totalSeconds) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.key,
              label: r.displayNumber || r.key,
              value: Number(r.totalSeconds) || 0,
              valueText: formatChartDuration(r.totalSeconds || 0),
              subText: `(${r.sourceLabel || "DID"})`,
              subTextClass: "text-slate-400",
            }))}
        />
      </ReportChartGrid>
    );
  }

  // 4. OPERATÖR DAKİKA & PAKET KULLANIM (trunk-minutes)
  if (viewMode === "trunk-minutes") {
    const rows = trunkMinutesReportData?.rows || [];
    const kpis = trunkMinutesReportData?.kpis || {};
    if (rows.length === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const outMin = Math.round((Number(kpis.periodOutboundBilledMin) || 0) * 10) / 10;
    const inMin = Math.round((Number(kpis.periodInboundNetMin) || 0) * 10) / 10;
    const pkgRows = rows.filter((r) => Number(r.monthlyPackageMinutes) > 0);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Dönem Dakika Dağılımı (Giden vs. Gelen)"
          subtitle="Faturalanan giden dakika ile gelen net dakika oranı"
          badge={`${Math.round(outMin + inMin)} dk`}
          centerValue={`${Math.round(outMin + inMin)} dk`}
          centerLabel="Toplam"
          valueSuffix=" dk"
          segments={[
            { label: "Giden (Faturalanan)", value: outMin, color: "#3b82f6", dot: "bg-blue-500" },
            { label: "Gelen (Net)", value: inMin, color: "#10b981", dot: "bg-emerald-500" },
          ]}
        />
        <HorizontalRankCard
          title="Aylık Paket Doluluk Oranları (%)"
          subtitle="Paket tanımlı dış hatların dönem içi kullanım yüzdeleri"
          badge={kpis.totalMonthlyPackageMin > 0 ? `Genel: %${(kpis.overallPackagePct || 0).toFixed(1)}` : "Paket Yok"}
          badgeTone={kpis.totalCycleOverageMin > 0 ? "rose" : "theme"}
          emptyText="Aylık dakika paketi tanımlı dış hat bulunamadı."
          items={pkgRows
            .sort((a, b) => (Number(b.cycleUsagePct) || 0) - (Number(a.cycleUsagePct) || 0))
            .slice(0, 8)
            .map((r) => {
              const pct = Math.round(Number(r.cycleUsagePct) || 0);
              const barColorClass = pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500";
              return {
                key: r.trunkKey,
                label: r.trunkName,
                value: pct,
                pctOverride: Math.min(100, pct),
                barColorClass,
                valueText: `%${pct}`,
                subText: `(${Math.round(r.cycleUsedMinutes || 0)} / ${r.monthlyPackageMinutes} dk)`,
                subTextClass: pct >= 100 ? "text-rose-500" : "text-slate-400",
              };
            })}
        />
        <HorizontalRankCard
          title="Operatör Bazlı Giden Faturalanan Dakika"
          subtitle="Seçili dönemdeki faturalanan giden dakika sıralaması"
          items={[...rows]
            .sort((a, b) => (Number(b.periodOutboundBilledSec) || 0) - (Number(a.periodOutboundBilledSec) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.trunkKey,
              label: r.trunkName,
              value: Math.round((Number(r.periodOutboundBilledMin) || 0) * 10) / 10,
              valueText: `${(Number(r.periodOutboundBilledMin) || 0).toFixed(1)} dk`,
              subText: `(${r.periodOutboundCalls || 0} çağrı)`,
              subTextClass: "text-slate-400",
            }))}
        />
        <HorizontalRankCard
          title="Operatör Bazlı Kalan Paket Dakikası"
          subtitle="Dönem yenilenmesine kadar kullanılabilir kalan dakika"
          emptyText="Kalan dakika verisi bulunamadı."
          primaryBarClass="bg-emerald-500"
          items={pkgRows
            .sort((a, b) => (Number(b.cycleRemainingMinutes) || 0) - (Number(a.cycleRemainingMinutes) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.trunkKey,
              label: r.trunkName,
              value: Math.max(0, Math.round(Number(r.cycleRemainingMinutes) || 0)),
              valueText: `${Math.max(0, Math.round(Number(r.cycleRemainingMinutes) || 0))} dk`,
              subText: r.cycleOverageMinutes > 0 ? `(+${r.cycleOverageMinutes.toFixed(1)} dk aşım)` : `(${r.daysUntilReset} gün kaldı)`,
              subTextClass: r.cycleOverageMinutes > 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400",
            }))}
        />
      </ReportChartGrid>
    );
  }

  // 5. HATALI & EŞLEŞMEYEN ÇAĞRI RAPORU (invalid-calls)
  if (viewMode === "invalid-calls") {
    const rows = invalidCallsReportData?.rows || [];
    const kpis = invalidCallsReportData?.kpis || {};
    if (rows.length === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const hourlyErr = buildHourlySeries(rows, (r) => r.call?.start_time || (r.startMs ? new Date(r.startMs) : null));
    const peakHour = hourlyErr.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyErr[0]);

    const callerMap = new Map();
    const calleeMap = new Map();
    rows.forEach((r) => {
      const c1 = r.callerDisplay || r.rawCaller || "Bilinmiyor";
      const c2 = r.calleeDisplay || r.rawCallee || "Bilinmiyor";
      callerMap.set(c1, (callerMap.get(c1) || 0) + 1);
      calleeMap.set(c2, (calleeMap.get(c2) || 0) + 1);
    });

    const topCallers = Array.from(callerMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
    const topCallees = Array.from(calleeMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Hata Kategorisi Dağılımı"
          subtitle="Geçersiz dahili, dialplan, tanımsız DID ve yetkisiz çağrı payları"
          badge={`${rows.length} Hatalı`}
          badgeTone="rose"
          centerValue={rows.length}
          centerLabel="Hata"
          centerColorClass="text-rose-600 dark:text-rose-400"
          segments={[
            { label: "Geçersiz Dahili", value: kpis.invalid_extension || 0, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Eşleşmeyen Dialplan", value: kpis.invalid_dialplan || 0, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Tanımsız DID", value: kpis.unmapped_did || 0, color: "#8b5cf6", dot: "bg-violet-500" },
            { label: "Yetkisiz / Engelli", value: kpis.unauthorized || 0, color: "#64748b", dot: "bg-slate-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Saatlik Hatalı Çağrı Yoğunluğu (00:00 – 23:00)"
          subtitle="Hatalı / eşleşmeyen çağrıların saat bazlı dağılımı"
          compact
          primaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          badgeTone="rose"
          items={hourlyErr}
          formatTooltip={(h) => `${h.label} — ${h.total} hatalı çağrı`}
        />
        <HorizontalRankCard
          title="En Çok Hata Üreten Kaynaklar (Arayan)"
          subtitle="İlk 8 kaynak numara / dahili"
          primaryBarClass="bg-rose-500"
          items={topCallers.map((c) => ({
            key: c.name,
            label: c.name,
            value: c.count,
            valueText: `${c.count} hata`,
          }))}
        />
        <HorizontalRankCard
          title="En Çok Hata Alan Hedef Numaralar"
          subtitle="İlk 8 aranan geçersiz / tanımsız hedef"
          primaryBarClass="bg-amber-500"
          items={topCallees.map((c) => ({
            key: c.name,
            label: c.name,
            value: c.count,
            valueText: `${c.count} kez`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 6. IVR TERK ORANI & MENÜ TUŞLAMA (ivr-drop)
  if (viewMode === "ivr-drop") {
    const data = ivrReportData || {};
    const ivrCalls = Number(data.ivrCalls) || 0;
    const pressedCount = Number(data.pressedCount) || 0;
    const dropCalls = Number(data.dropCalls) || 0;
    const invalidCalls = Number(data.invalidCalls) || 0;
    const ivrMenus = data.ivrMenus || [];
    const callLogs = data.callLogs || [];

    if (ivrCalls === 0 && ivrMenus.length === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const hourlyIvr = buildHourlySeries(
      callLogs,
      (l) => l.startTime || l.start_time || l.timestamp,
      (l) => l.status !== "abandoned" && l.digit !== "abandoned" && l.digit !== "timeout"
    );
    const peakHour = hourlyIvr.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyIvr[0]);
    const dailyIvr = buildDailySeries(
      callLogs,
      (l) => l.startTime || l.start_time || l.timestamp,
      (l) => l.status !== "abandoned" && l.digit !== "abandoned" && l.digit !== "timeout"
    );

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="IVR Menü Sonuç Dağılımı"
          subtitle="Başarılı tuşlama/yönlendirme, menüde terk ve hatalı tuşlama oranları"
          badge={`Terk: %${data.dropRate || "0.0"}`}
          badgeTone={Number(data.dropRate || 0) > 25 ? "rose" : "emerald"}
          centerValue={`%${data.pressedRate || "0.0"}`}
          centerLabel="Tuşlama"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Başarılı Tuşlama / Aktarım", value: pressedCount, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Menüde Terk (Drop)", value: dropCalls, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Hatalı Tuşlama", value: invalidCalls, color: "#f59e0b", dot: "bg-amber-500" },
          ]}
        />
        <HorizontalRankCard
          title="En Çok Seçilen IVR Menü Tuşları"
          subtitle="Menü adımı ve tuşlama bazlı kullanım hacmi"
          badge={`${ivrMenus.length} Seçenek`}
          items={ivrMenus
            .filter((s) => (Number(s.hits) || 0) > 0)
            .slice(0, 8)
            .map((s, idx) => ({
              key: `${s.workflowName}-${s.menuTitle}-${s.digit}-${idx}`,
              label: `${s.menuTitle || "IVR"} • ${s.portLabel || `[${s.digit}]`}${s.targetDesc ? ` → ${s.targetDesc}` : ""}`,
              value: Number(s.hits) || 0,
              valueText: `${s.hits || 0} hit`,
              subText: `(%${s.usagePct || "0.0"})`,
              barColorClass: s.digit === "abandoned" || s.digit === "timeout" ? "bg-rose-500" : undefined,
            }))}
        />
        <VerticalBarTrendCard
          title="Saatlik IVR Giriş & Terk Yoğunluğu (00:00 – 23:00)"
          subtitle="Saat bazlı başarılı tuşlama ve menüde terk dağılımı"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          legend={[
            { label: "Tuşlama", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Terk / Aşım", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={hourlyIvr}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Tuşlama: ${h.primary}, Terk: ${h.secondary})`}
        />
        <VerticalBarTrendCard
          title="Günlük IVR Kullanım Trendi"
          subtitle="Gün bazlı IVR menü girişleri"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={dailyIvr}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Tuşlama: ${d.primary}, Terk: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 7. AKTARMA & BEKLETME RAPORU (transfer-hold)
  if (viewMode === "transfer-hold") {
    const data = transferHoldReportData || {};
    const totalFiltered = Number(data.totalFiltered) || 0;
    const callsWithHold = Number(data.callsWithHold) || 0;
    const transferredCalls = Number(data.transferredCalls) || 0;
    const transferDepartments = data.transferDepartments || [];
    const topEvents = data.topEvents || [];

    if (totalFiltered === 0) {
      return (
        <div className="p-5 flex-1">
          <ChartEmptyState />
        </div>
      );
    }

    const normalCalls = Math.max(0, totalFiltered - Math.max(callsWithHold, transferredCalls));
    const holdBuckets = [
      { label: "1 – 15 sn", count: 0, color: "bg-emerald-500" },
      { label: "16 – 30 sn", count: 0, color: "bg-sky-500" },
      { label: "31 – 60 sn", count: 0, color: "bg-indigo-500" },
      { label: "1 – 3 dk", count: 0, color: "bg-amber-500" },
      { label: "3+ dk (Uzun Bekletme)", count: 0, color: "bg-rose-500" },
    ];
    topEvents.forEach((ev) => {
      const ht = Number(ev.holdTime) || 0;
      if (ht <= 0) return;
      if (ht <= 15) holdBuckets[0].count += 1;
      else if (ht <= 30) holdBuckets[1].count += 1;
      else if (ht <= 60) holdBuckets[2].count += 1;
      else if (ht <= 180) holdBuckets[3].count += 1;
      else holdBuckets[4].count += 1;
    });

    const hourlyEv = buildHourlySeries(
      topEvents,
      (ev) => ev.start_time || ev.call?.start_time,
      (ev) => Boolean(ev.isTransferred)
    );
    const peakHour = hourlyEv.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyEv[0]);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Aktarma & Bekletme Oranları"
          subtitle="Tüm çağrılar içinde aktarılan ve bekletilen görüşme payı"
          badge={`Aktarım: %${data.transferRate || 0}`}
          centerValue={totalFiltered}
          centerLabel="Toplam Çağrı"
          segments={[
            { label: "Aktarılan Çağrılar", value: transferredCalls, color: "#3b82f6", dot: "bg-blue-500" },
            { label: "Bekletilen (Hold) Çağrılar", value: callsWithHold, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Doğrudan Tamamlanan", value: normalCalls, color: "#10b981", dot: "bg-emerald-500" },
          ]}
        />
        <HorizontalRankCard
          title="En Çok Aktarım Yapılan Birimler"
          subtitle="Hedef dahili / kuyruk / birim bazlı aktarım dağılımı"
          badge={`${transferredCalls} Aktarım`}
          emptyText="Bu dönemde çağrı aktarımı yapılmamıştır."
          items={transferDepartments.slice(0, 8).map((d) => ({
            key: d.name,
            label: d.name,
            value: d.count,
            valueText: `${d.count} aktarım`,
            subText: `(%${d.pctOfTransfers})`,
          }))}
        />
        <BucketDistributionCard
          title="Bekletme (Hold) Süresi Dilimleri"
          subtitle="Müşterinin hatta bekletildiği süre aralıkları"
          badge={`Ort: ${data.avgHoldTime || 0} sn`}
          badgeTone={Number(data.avgHoldTime || 0) > 60 ? "rose" : "emerald"}
          buckets={holdBuckets}
          emptyText="Bu dönemde hatta bekletme (Hold) kaydı bulunmuyor."
        />
        <VerticalBarTrendCard
          title="Saatlik Aktarma & Bekletme Olayları (00:00 – 23:00)"
          subtitle="Saat bazlı aktarma ve bekletme yoğunluğu"
          compact
          primaryBarClass="bg-blue-500"
          secondaryBarClass="bg-amber-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          legend={[
            { label: "Aktarım", dotClass: "bg-blue-500", textClass: "text-blue-600 dark:text-blue-400" },
            { label: "Bekletme", dotClass: "bg-amber-500", textClass: "text-amber-600 dark:text-amber-400" },
          ]}
          items={hourlyEv}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Aktarım: ${h.primary}, Bekletme: ${h.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  return null;
}
