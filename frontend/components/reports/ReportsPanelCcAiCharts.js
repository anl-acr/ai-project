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

export const REPORTS_PANEL_CC_AI_CHART_MODES = new Set([
  "queue",
  "missed",
  "perf",
  "timeline",
  "notes",
  "fcr",
  "transcripts",
  "sentiment",
  "intent",
  "qa",
  "friction",
  "compliance",
  "silence",
]);

function normalizeSentimentBucket(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("pozitif") || s.includes("positive") || s.includes("memnun") || s.includes("mutlu")) return "positive";
  if (s.includes("negatif") || s.includes("negative") || s.includes("kızgın") || s.includes("öfkeli") || s.includes("şikayet")) return "negative";
  return "neutral";
}

function isAiCallObj(c) {
  const s = String(c?.agent_name || c?.handled_by || c?.agent_type || "").toLowerCase();
  return Boolean(c?.is_ai || c?.ai_agent_id || s.includes("ai") || s.includes("asistan") || s.includes("bot"));
}

/**
 * Tailored Pure-SVG Visual Chart Views for the 13 CC & AI report modes hosted in ReportsPanel.
 */
export default function ReportsPanelCcAiCharts({
  viewMode,
  filteredCalls = [],
  timelineReport = null,
  intentRules = [],
  filterQueueSlaSeconds = 20,
  getCallDirection,
  getCallStatus,
  getCallDurations,
  getConversant,
  resolveCallQueueInfo,
  evaluateCallIntent,
  fcrData = null,
  missedData = null,
  frictionData = null,
  complianceData = null,
  silenceData = null,
}) {
  // 1. KUYRUK / BEKLEME ANALİTİĞİ (queue)
  if (viewMode === "queue") {
    if (!filteredCalls || filteredCalls.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const qMap = new Map();
    let totalSlaOk = 0;
    let totalAbandoned = 0;
    const waitBuckets = [
      { label: "0 – 10 sn (Çok Hızlı)", count: 0, color: "bg-emerald-500" },
      { label: "11 – 20 sn (SLA İçi)", count: 0, color: "bg-sky-500" },
      { label: "21 – 45 sn", count: 0, color: "bg-indigo-500" },
      { label: "46 – 90 sn", count: 0, color: "bg-amber-500" },
      { label: "90+ sn (Uzun Bekleme)", count: 0, color: "bg-rose-500" },
    ];

    filteredCalls.forEach((call) => {
      const qInfo = resolveCallQueueInfo ? resolveCallQueueInfo(call) : { queueId: "2000", queueName: "Genel Kuyruk" };
      const parsedDur = getCallDurations ? getCallDurations(call) : {};
      let qSecs = Number(parsedDur?.queueSecs || 0);
      if (qSecs === 0 && parsedDur?.queue && String(parsedDur.queue).includes(":")) {
        const qp = String(parsedDur.queue).split(":");
        if (qp.length === 2) qSecs = (parseInt(qp[0], 10) || 0) * 60 + (parseInt(qp[1], 10) || 0);
      }
      const stLabel = getCallStatus ? getCallStatus(call) : "";
      const isAbandoned = stLabel !== "Başarılı" && (!call.duration_talk || call.duration_talk === 0) && qSecs > 0;
      const slaOk = qSecs <= (Number(filterQueueSlaSeconds) || 20);
      if (slaOk) totalSlaOk += 1;
      if (isAbandoned) totalAbandoned += 1;

      if (qSecs <= 10) waitBuckets[0].count += 1;
      else if (qSecs <= 20) waitBuckets[1].count += 1;
      else if (qSecs <= 45) waitBuckets[2].count += 1;
      else if (qSecs <= 90) waitBuckets[3].count += 1;
      else waitBuckets[4].count += 1;

      const key = `${qInfo.queueName} (${qInfo.queueId})`;
      const cur = qMap.get(key) || { name: key, total: 0, abandoned: 0, slaOk: 0, waitSum: 0 };
      cur.total += 1;
      if (isAbandoned) cur.abandoned += 1;
      if (slaOk) cur.slaOk += 1;
      cur.waitSum += qSecs;
      qMap.set(key, cur);
    });

    const queueList = Array.from(qMap.values()).sort((a, b) => b.total - a.total);
    const slaPct = filteredCalls.length > 0 ? Math.round((totalSlaOk / filteredCalls.length) * 100) : 0;
    const dailyQ = buildDailySeries(filteredCalls, (c) => c.start_time, (c) => {
      const stLabel = getCallStatus ? getCallStatus(c) : "";
      return stLabel === "Başarılı" || Number(c.duration_talk || 0) > 0;
    });

    return (
      <ReportChartGrid>
        <DonutChartCard
          title={`Kuyruk SLA Uyumu (≤ ${filterQueueSlaSeconds} sn)`}
          subtitle="Hedef bekleme süresi içinde karşılanan çağrı oranı"
          badge={`Terk: ${totalAbandoned}`}
          badgeTone={slaPct >= 80 ? "emerald" : "amber"}
          centerValue={`%${slaPct}`}
          centerLabel="SLA Uyumu"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: `SLA İçi (≤ ${filterQueueSlaSeconds} sn)`, value: totalSlaOk, color: "#10b981", dot: "bg-emerald-500" },
            { label: `SLA Dışı (> ${filterQueueSlaSeconds} sn)`, value: Math.max(0, filteredCalls.length - totalSlaOk), color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <BucketDistributionCard
          title="Kuyruk Bekleme Süresi Dilimleri"
          subtitle="Arayanların kuyrukta bekleme sürelerine göre dağılımı"
          badge={`${filteredCalls.length} Çağrı`}
          buckets={waitBuckets}
          totalOverride={filteredCalls.length}
        />
        <HorizontalRankCard
          title="Kuyruk Bazlı Çağrı & Terk Performansı"
          subtitle="Karşılanan (yeşil) vs. kuyrukta terk edilen (kırmızı)"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={queueList.slice(0, 8).map((q) => {
            const avgW = q.total > 0 ? Math.round(q.waitSum / q.total) : 0;
            const qSla = q.total > 0 ? Math.round((q.slaOk / q.total) * 100) : 0;
            return {
              key: q.name,
              label: q.name,
              value: q.total,
              primaryValue: Math.max(0, q.total - q.abandoned),
              valueText: `${q.total} çağrı`,
              subText: `(SLA %${qSla} • Ort ${avgW} sn)`,
            };
          })}
        />
        <VerticalBarTrendCard
          title="Günlük Kuyruk Trafik Trendi"
          subtitle="Gün bazlı cevaplanan ve cevapsız kuyruk çağrıları"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          legend={[
            { label: "Cevaplanan", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Kaçan/Terk", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={dailyQ}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Cevaplanan: ${d.primary}, Kaçan: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 2. KAÇAN ÇAĞRI ANALİZİ (missed)
  if (viewMode === "missed") {
    const mapped = missedData?.mappedMissed || [];
    if (mapped.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const doneSuccess = mapped.filter((r) => r.cbStatus === "Dönüldü (Başarılı)").length;
    const doneUnreached = mapped.filter((r) => r.cbStatus === "Dönüldü (Ulaşılamadı)").length;
    const pending = mapped.filter((r) => r.cbStatus === "Bekliyor").length;

    const hourlyMissed = buildHourlySeries(mapped, (r) => r.start_time, (r) => r.cbStatus.startsWith("Dönüldü"));
    const peakHour = hourlyMissed.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyMissed[0]);

    const qMap = new Map();
    const waitBuckets = [
      { label: "0 – 15 sn (Kısa Terk)", count: 0, color: "bg-sky-500" },
      { label: "16 – 30 sn", count: 0, color: "bg-indigo-500" },
      { label: "31 – 60 sn", count: 0, color: "bg-amber-500" },
      { label: "61 – 90 sn", count: 0, color: "bg-orange-500" },
      { label: "90+ sn (Kritik Bekleme)", count: 0, color: "bg-rose-500" },
    ];
    mapped.forEach((r) => {
      qMap.set(r.queueName, (qMap.get(r.queueName) || 0) + 1);
      const w = Number(r.waitTime || 0);
      if (w <= 15) waitBuckets[0].count += 1;
      else if (w <= 30) waitBuckets[1].count += 1;
      else if (w <= 60) waitBuckets[2].count += 1;
      else if (w <= 90) waitBuckets[3].count += 1;
      else waitBuckets[4].count += 1;
    });
    const queueRanked = Array.from(qMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Kaçan Çağrı Geri Dönüş Durumu"
          subtitle="Başarılı geri arama, ulaşılamayan ve bekleyen dağılımı"
          badge={`Dönüş: %${missedData?.callbackRate || 0}`}
          badgeTone="emerald"
          centerValue={`%${missedData?.callbackRate || 0}`}
          centerLabel="Dönüş Oranı"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Dönüldü (Başarılı)", value: doneSuccess, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Dönüldü (Ulaşılamadı)", value: doneUnreached, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Bekliyor", value: pending, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Saatlik Kaçan Çağrı Yoğunluğu (00:00 – 23:00)"
          subtitle="Saat bazlı geri dönülen ve bekleyen kaçan çağrılar"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          legend={[
            { label: "Dönüldü", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Bekliyor", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={hourlyMissed}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Dönüldü: ${h.primary}, Bekliyor: ${h.secondary})`}
        />
        <BucketDistributionCard
          title="Terk Etmeden Önceki Bekleme Süresi"
          subtitle="Arayanın kapatmadan önce hatta beklediği süre dilimleri"
          badge={`Ort: ${missedData?.avgWaitTime || 0} sn`}
          buckets={waitBuckets}
          totalOverride={mapped.length}
        />
        <HorizontalRankCard
          title="Kuyruk Bazlı Kaçan Çağrı Dağılımı"
          subtitle="En fazla çağrı kaybedilen kuyruklar"
          primaryBarClass="bg-rose-500"
          items={queueRanked.slice(0, 8).map((q) => ({
            key: q.name,
            label: q.name,
            value: q.count,
            valueText: `${q.count} kaçan`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 3. TEMSİLCİ PERFORMANS & KPI (perf)
  if (viewMode === "perf") {
    if (!filteredCalls || filteredCalls.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const map = new Map();
    let totalIn = 0;
    let totalOut = 0;
    let totalInt = 0;
    filteredCalls.forEach((call) => {
      const ag = (getConversant && getConversant(call)) || "Bilinmiyor";
      const dir = getCallDirection ? getCallDirection(call) : "";
      if (dir === "Gelen") totalIn += 1;
      else if (dir === "Giden") totalOut += 1;
      else totalInt += 1;

      const answered = call.status === "ANSWERED" || Number(call.duration_talk || 0) > 0;
      const cur = map.get(ag) || { name: ag, total: 0, answered: 0, talkSec: 0, qaSum: 0, qaCnt: 0 };
      cur.total += 1;
      if (answered) cur.answered += 1;
      cur.talkSec += Number(call.duration_talk || 0);
      if (call.qa_score != null && Number(call.qa_score) > 0) {
        cur.qaSum += Number(call.qa_score);
        cur.qaCnt += 1;
      }
      map.set(ag, cur);
    });

    const agents = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const totalAns = agents.reduce((s, a) => s + a.answered, 0);
    const ansPct = filteredCalls.length > 0 ? Math.round((totalAns / filteredCalls.length) * 100) : 0;

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Ekip Genel Cevaplama Oranı"
          subtitle="Tüm temsilcilerin toplam çağrı karşılama performansı"
          badge={`${agents.length} Temsilci`}
          badgeTone="emerald"
          centerValue={`%${ansPct}`}
          centerLabel="Cevaplama"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Cevaplanan", value: totalAns, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Cevapsız / Kaçan", value: Math.max(0, filteredCalls.length - totalAns), color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <DonutChartCard
          title="Temsilci Trafik Yön Dengesi"
          subtitle="Gelen, giden ve dahili görüşme payları"
          badge={`${filteredCalls.length} Çağrı`}
          centerValue={filteredCalls.length}
          centerLabel="Toplam"
          segments={[
            { label: "Gelen", value: totalIn, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Giden", value: totalOut, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Dahili / Diğer", value: totalInt, color: "#8b5cf6", dot: "bg-violet-500" },
          ]}
        />
        <HorizontalRankCard
          title="Temsilci Çağrı Hacmi & Cevaplama (İlk 8)"
          subtitle="Cevaplanan (yeşil) vs. cevapsız (kırmızı) kırılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          items={agents.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.total,
            primaryValue: a.answered,
            valueText: `${a.total} çağrı`,
            subText: `(%${a.total > 0 ? Math.round((a.answered / a.total) * 100) : 0})`,
          }))}
        />
        <HorizontalRankCard
          title="Ortalama Görüşme Süresi (AHT) Karşılaştırması"
          subtitle="Temsilci bazlı çağrı başı ortalama konuşma süresi"
          items={[...agents]
            .filter((a) => a.answered > 0)
            .map((a) => ({ ...a, aht: Math.round(a.talkSec / a.answered) }))
            .sort((a, b) => b.aht - a.aht)
            .slice(0, 8)
            .map((a) => ({
              key: a.name,
              label: a.name,
              value: a.aht,
              valueText: formatChartDuration(a.aht),
              subText: `(Top. ${formatChartDuration(a.talkSec)})`,
              subTextClass: "text-slate-400",
            }))}
        />
      </ReportChartGrid>
    );
  }

  // 4. TEMSİLCİ KRONOLOJİSİ (timeline)
  if (viewMode === "timeline") {
    const agents = timelineReport?.agents || [];
    if (agents.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const totIn = agents.reduce((s, a) => s + (Number(a.inbound_answered_count ?? a.answered_count) || 0), 0);
    const totOut = agents.reduce((s, a) => s + (Number(a.outbound_count) || 0), 0);
    const totMiss = agents.reduce((s, a) => s + (Number(a.missed_count) || 0), 0);
    const totTrans = agents.reduce((s, a) => s + (Number(a.transfer_count) || 0), 0);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Ekip Kronoloji Çağrı Dağılımı"
          subtitle="Seçili dönemdeki tüm temsilcilerin aktivite payları"
          badge={`${agents.length} Temsilci`}
          centerValue={totIn + totOut + totMiss}
          centerLabel="Toplam Aktivite"
          segments={[
            { label: "Gelen Cevaplanan", value: totIn, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Giden Aramalar", value: totOut, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Cevapsız / Kaçan", value: totMiss, color: "#f43f5e", dot: "bg-rose-500" },
            ...(totTrans > 0 ? [{ label: "Aktarım", value: totTrans, color: "#8b5cf6", dot: "bg-violet-500" }] : []),
          ]}
        />
        <HorizontalRankCard
          title="Temsilci Verimlilik Oranı (%)"
          subtitle="Kronoloji raporundaki temsilci verimlilik yüzdeleri"
          items={[...agents]
            .sort((a, b) => (Number(b.efficiency_pct) || 0) - (Number(a.efficiency_pct) || 0))
            .slice(0, 8)
            .map((a) => {
              const eff = Math.round(Number(a.efficiency_pct) || 0);
              return {
                key: a.agent_id || a.agent_name,
                label: a.agent_name || a.extension || "Temsilci",
                value: eff,
                pctOverride: Math.min(100, eff),
                barColorClass: eff >= 75 ? "bg-emerald-500" : eff >= 50 ? "bg-amber-500" : "bg-rose-500",
                valueText: `%${eff}`,
                subText: `(Konuşma: ${a.total_talk_label || "0 dk"})`,
              };
            })}
        />
        <HorizontalRankCard
          title="Temsilci Bazlı Cevaplanan vs. Kaçan Çağrılar"
          subtitle="İlk 8 aktif temsilci"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={[...agents]
            .map((a) => ({
              ...a,
              tot: (Number(a.answered_count) || 0) + (Number(a.missed_count) || 0),
            }))
            .sort((a, b) => b.tot - a.tot)
            .slice(0, 8)
            .map((a) => ({
              key: a.agent_id || a.agent_name,
              label: a.agent_name || a.extension || "Temsilci",
              value: a.tot,
              primaryValue: Number(a.answered_count) || 0,
              valueText: `${a.tot} çağrı`,
              subText: `(${a.answered_count || 0} cevap • ${a.missed_count || 0} kaçan)`,
            }))}
        />
        <HorizontalRankCard
          title="Aktarım & Toplama Aktivitesi"
          subtitle="Temsilci bazlı aktarma + çağrı toplama (Pickup) adetleri"
          emptyText="Aktarım veya çağrı toplama kaydı bulunamadı."
          items={[...agents]
            .map((a) => ({
              ...a,
              ops: (Number(a.transfer_count) || 0) + (Number(a.pickup_count) || 0),
            }))
            .filter((a) => a.ops > 0)
            .sort((a, b) => b.ops - a.ops)
            .slice(0, 8)
            .map((a) => ({
              key: a.agent_id || a.agent_name,
              label: a.agent_name || a.extension || "Temsilci",
              value: a.ops,
              valueText: `${a.ops} işlem`,
              subText: `(${a.transfer_count || 0} aktarım • ${a.pickup_count || 0} toplama)`,
              subTextClass: "text-slate-400",
            }))}
        />
      </ReportChartGrid>
    );
  }

  // 5. TEMSİLCİ NOTLARI (notes)
  if (viewMode === "notes") {
    const notedCalls = (filteredCalls || []).filter((c) => String(c.agent_notes || c.notes || "").trim().length > 0);
    const list = notedCalls.length > 0 ? notedCalls : filteredCalls;
    if (!list || list.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const agMap = new Map();
    const dispMap = new Map();
    list.forEach((c) => {
      const ag = (getConversant && getConversant(c)) || "Bilinmiyor";
      agMap.set(ag, (agMap.get(ag) || 0) + 1);
      const tag = String(c.disposition_code || c.disposition || c.topic || "Genel Not").trim();
      dispMap.set(tag, (dispMap.get(tag) || 0) + 1);
    });
    const topAgents = Array.from(agMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    const topTags = Array.from(dispMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    const dailyNotes = buildDailySeries(list, (c) => c.start_time);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Not Etiketi / Konu Dağılımı"
          subtitle="Temsilci notlarının kategori ve sonuç kodlarına göre payı"
          badge={`${list.length} Not`}
          centerValue={list.length}
          centerLabel="Toplam Not"
          segments={topTags.slice(0, 7).map((t, i) => ({
            label: t.name,
            value: t.count,
            color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <VerticalBarTrendCard
          title="Günlük Not Girişi Trendi"
          subtitle="Gün bazlı kaydedilen temsilci notu adedi"
          items={dailyNotes}
          formatTooltip={(d) => `${d.label} — ${d.total} not`}
        />
        <HorizontalRankCard
          title="En Çok Not Giren Temsilciler"
          subtitle="İlk 8 temsilci — kayıtlı çağrı notu adedi"
          items={topAgents.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.count,
            valueText: `${a.count} not`,
          }))}
        />
        <DonutChartCard
          title="Not Tutma Kapsamı"
          subtitle="Seçili tüm çağrılar içinde not girilmiş çağrı oranı"
          badge={`%${filteredCalls.length > 0 ? Math.round((notedCalls.length / filteredCalls.length) * 100) : 0}`}
          centerValue={notedCalls.length}
          centerLabel="Notlu Çağrı"
          segments={[
            { label: "Not Girilmiş", value: notedCalls.length, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Notsuz", value: Math.max(0, filteredCalls.length - notedCalls.length), color: "#94a3b8", dot: "bg-slate-400" },
          ]}
        />
      </ReportChartGrid>
    );
  }

  // 6. İLK ARAMADA ÇÖZÜM — FCR (fcr)
  if (viewMode === "fcr") {
    const callers = fcrData?.callerList || [];
    if (callers.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const freqBuckets = [
      { label: "1 Arama (İlk Aramada Çözüldü)", count: 0, color: "bg-emerald-500" },
      { label: "2 Arama (Tekrar)", count: 0, color: "bg-amber-500" },
      { label: "3 – 4 Arama (Sık Tekrar)", count: 0, color: "bg-orange-500" },
      { label: "5+ Arama (Kritik Tekrar)", count: 0, color: "bg-rose-500" },
    ];
    const sentCounts = { positive: 0, neutral: 0, negative: 0 };
    const agentFcrMap = new Map();

    callers.forEach((c) => {
      const cnt = Number(c.callCount || 1);
      if (cnt <= 1) freqBuckets[0].count += 1;
      else if (cnt === 2) freqBuckets[1].count += 1;
      else if (cnt <= 4) freqBuckets[2].count += 1;
      else freqBuckets[3].count += 1;

      sentCounts[c.sentiment || "neutral"] = (sentCounts[c.sentiment || "neutral"] || 0) + 1;

      const ag = c.lastAgent || "Bilinmiyor";
      const cur = agentFcrMap.get(ag) || { name: ag, total: 0, ok: 0 };
      cur.total += 1;
      if (cnt <= 1) cur.ok += 1;
      agentFcrMap.set(ag, cur);
    });

    const agentList = Array.from(agentFcrMap.values()).sort((a, b) => b.total - a.total);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="İlk Aramada Çözüm (FCR) Oranı"
          subtitle="Tek aramada çözülen vs. tekrar arayan müşteri oranı"
          badge={`FCR: %${fcrData?.fcrRate || 0}`}
          badgeTone="emerald"
          centerValue={`%${fcrData?.fcrRate || 0}`}
          centerLabel="FCR Başarısı"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "İlk Aramada Çözüldü", value: fcrData?.fcrSuccess || 0, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Tekrar Aradı", value: fcrData?.repeatCallers || 0, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <BucketDistributionCard
          title="Müşteri Arama Frekansı Dilimleri"
          subtitle="Aynı müşterinin dönem içi tekrar arama yoğunluğu"
          badge={`${callers.length} Tekil Arayan`}
          buckets={freqBuckets}
          totalOverride={callers.length}
        />
        <HorizontalRankCard
          title="Temsilci Bazlı FCR Performansı"
          subtitle="İlk aramada çözülen (yeşil) vs. tekrar eden (kırmızı)"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          items={agentList.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.total,
            primaryValue: a.ok,
            valueText: `%${a.total > 0 ? Math.round((a.ok / a.total) * 100) : 0}`,
            subText: `(${a.ok}/${a.total} müşteri)`,
          }))}
        />
        <DonutChartCard
          title="FCR Müşteri Duygu Dağılımı"
          subtitle="Arayanların son görüşme duygu sınıflandırması"
          centerValue={callers.length}
          centerLabel="Müşteri"
          segments={[
            { label: "Pozitif", value: sentCounts.positive, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Nötr", value: sentCounts.neutral, color: "#64748b", dot: "bg-slate-400" },
            { label: "Negatif", value: sentCounts.negative, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
      </ReportChartGrid>
    );
  }

  // 7. ÇAĞRI TRANSKRİPTİ (transcripts)
  if (viewMode === "transcripts") {
    const withTr = (filteredCalls || []).filter((c) => String(c.transcript || c.summary || "").trim().length > 0);
    const list = withTr.length > 0 ? withTr : filteredCalls;
    if (!list || list.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const aiCount = list.filter(isAiCallObj).length;
    const humanCount = list.length - aiCount;
    const dailyTr = buildDailySeries(list, (c) => c.start_time, isAiCallObj);
    const durBuckets = [
      { label: "0 – 30 sn", count: 0, color: "bg-sky-500" },
      { label: "31 – 60 sn", count: 0, color: "bg-indigo-500" },
      { label: "1 – 3 dk", count: 0, color: "bg-emerald-500" },
      { label: "3 – 5 dk", count: 0, color: "bg-amber-500" },
      { label: "5+ dk", count: 0, color: "bg-rose-500" },
    ];
    const agMap = new Map();
    list.forEach((c) => {
      const sec = Number(getCallDurations ? getCallDurations(c)?.talkSecs : c.duration_talk || 0);
      if (sec <= 30) durBuckets[0].count += 1;
      else if (sec <= 60) durBuckets[1].count += 1;
      else if (sec <= 180) durBuckets[2].count += 1;
      else if (sec <= 300) durBuckets[3].count += 1;
      else durBuckets[4].count += 1;
      const ag = (getConversant && getConversant(c)) || "Bilinmiyor";
      agMap.set(ag, (agMap.get(ag) || 0) + 1);
    });
    const topAg = Array.from(agMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Transkript Kaynağı (AI vs. İnsan)"
          subtitle="Yapay zeka asistan ve insan temsilci transkript payları"
          badge={`${list.length} Transkript`}
          centerValue={list.length}
          centerLabel="Transkript"
          segments={[
            { label: "Yapay Zeka (AI)", value: aiCount, color: "#8b5cf6", dot: "bg-violet-500" },
            { label: "İnsan Temsilci", value: humanCount, color: "#0ea5e9", dot: "bg-sky-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük Transkript Hacmi"
          subtitle="Gün bazlı AI ve insan temsilci transkript üretimi"
          primaryBarClass="bg-violet-500"
          secondaryBarClass="bg-sky-500/85"
          legend={[
            { label: "AI", dotClass: "bg-violet-500", textClass: "text-violet-600 dark:text-violet-400" },
            { label: "İnsan", dotClass: "bg-sky-500", textClass: "text-sky-600 dark:text-sky-400" },
          ]}
          items={dailyTr}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (AI: ${d.primary}, İnsan: ${d.secondary})`}
        />
        <BucketDistributionCard
          title="Transkriptli Görüşme Süresi Dilimleri"
          subtitle="Konuşma uzunluğuna göre dağılım"
          buckets={durBuckets}
          totalOverride={list.length}
        />
        <HorizontalRankCard
          title="En Çok Transkript Üreten Temsilci / AI"
          subtitle="İlk 8 görüşme sorumlusu"
          items={topAg.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.count,
            valueText: `${a.count} kayıt`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 8. DUYGU ANALİZİ (sentiment)
  if (viewMode === "sentiment") {
    if (!filteredCalls || filteredCalls.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const counts = { positive: 0, neutral: 0, negative: 0 };
    const agMap = new Map();
    filteredCalls.forEach((c) => {
      const b = normalizeSentimentBucket(c.sentiment);
      counts[b] += 1;
      const ag = (getConversant && getConversant(c)) || "Bilinmiyor";
      const cur = agMap.get(ag) || { name: ag, total: 0, pos: 0, neg: 0 };
      cur.total += 1;
      if (b === "positive") cur.pos += 1;
      if (b === "negative") cur.neg += 1;
      agMap.set(ag, cur);
    });

    const posPct = filteredCalls.length > 0 ? Math.round((counts.positive / filteredCalls.length) * 100) : 0;
    const dailySent = buildDailySeries(filteredCalls, (c) => c.start_time, (c) => normalizeSentimentBucket(c.sentiment) !== "negative");
    const hourlySent = buildHourlySeries(filteredCalls, (c) => c.start_time, (c) => normalizeSentimentBucket(c.sentiment) !== "negative");
    const peakHour = hourlySent.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlySent[0]);
    const topAg = Array.from(agMap.values()).sort((a, b) => b.total - a.total);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Genel Duygu Dağılımı"
          subtitle="Çağrıların pozitif, nötr ve negatif duygu oranları"
          badge={`Pozitif: %${posPct}`}
          badgeTone="emerald"
          centerValue={`%${posPct}`}
          centerLabel="Pozitif"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Pozitif", value: counts.positive, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Nötr", value: counts.neutral, color: "#64748b", dot: "bg-slate-400" },
            { label: "Negatif", value: counts.negative, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük Duygu Trendi"
          subtitle="Pozitif/Nötr (yeşil) vs. Negatif (kırmızı) günlük dağılım"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          legend={[
            { label: "Pozitif/Nötr", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Negatif", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={dailySent}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Poz/Nötr: ${d.primary}, Negatif: ${d.secondary})`}
        />
        <HorizontalRankCard
          title="Temsilci Bazlı Duygu Performansı"
          subtitle="Olumlu/nötr (yeşil) vs. negatif (kırmızı) kırılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={topAg.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.total,
            primaryValue: a.total - a.neg,
            valueText: `${a.total} çağrı`,
            subText: `(${a.pos} poz • ${a.neg} neg)`,
          }))}
        />
        <VerticalBarTrendCard
          title="Saatlik Negatif Duygu Yoğunluğu (00:00 – 23:00)"
          subtitle="Günün hangi saatlerinde memnuniyetsizlik arttığını gösterir"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          items={hourlySent}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Poz/Nötr: ${h.primary}, Negatif: ${h.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 9. MÜŞTERİ NİYET RAPORU (intent)
  if (viewMode === "intent") {
    if (!filteredCalls || filteredCalls.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const ruleHits = new Map();
    let matchedCalls = 0;
    const dailyIntent = buildDailySeries(filteredCalls, (c) => c.start_time, (c) => {
      const ev = evaluateCallIntent ? evaluateCallIntent(c) : { matchedRules: [] };
      return (ev?.matchedRules || []).length > 0;
    });

    filteredCalls.forEach((c) => {
      const ev = evaluateCallIntent ? evaluateCallIntent(c) : { matchedRules: [] };
      const mr = ev?.matchedRules || [];
      if (mr.length > 0) {
        matchedCalls += 1;
        mr.forEach(({ rule }) => {
          const nm = rule?.name || "Niyet";
          ruleHits.set(nm, (ruleHits.get(nm) || 0) + 1);
        });
      }
    });

    const rankedRules = Array.from(ruleHits.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    const matchPct = filteredCalls.length > 0 ? Math.round((matchedCalls / filteredCalls.length) * 100) : 0;

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Niyet Eşleşme Oranı"
          subtitle="Tanımlı niyet kurallarıyla eşleşen çağrı payı"
          badge={`${(intentRules || []).length} Kural`}
          badgeTone="emerald"
          centerValue={`%${matchPct}`}
          centerLabel="Eşleşme"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Niyet Tespit Edilen", value: matchedCalls, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Eşleşmeyen / Genel", value: Math.max(0, filteredCalls.length - matchedCalls), color: "#94a3b8", dot: "bg-slate-400" },
          ]}
        />
        <DonutChartCard
          title="En Sık Müşteri Niyetleri (Pay)"
          subtitle="Tespit edilen niyet kurallarına göre dağılım"
          centerValue={rankedRules.reduce((s, r) => s + r.count, 0)}
          centerLabel="Eşleşme"
          emptyText="Henüz niyet eşleşmesi oluşmadı."
          segments={rankedRules.slice(0, 7).map((r, i) => ({
            label: r.name,
            value: r.count,
            color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <HorizontalRankCard
          title="Niyet Kuralı Sıralaması"
          subtitle="En çok tetiklenen müşteri niyetleri"
          emptyText="Niyet eşleşmesi bulunamadı."
          items={rankedRules.slice(0, 8).map((r) => ({
            key: r.name,
            label: r.name,
            value: r.count,
            valueText: `${r.count} çağrı`,
          }))}
        />
        <VerticalBarTrendCard
          title="Günlük Niyet Tespit Trendi"
          subtitle="Eşleşen (yeşil) vs. eşleşmeyen (gri) çağrı dağılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-slate-300 dark:bg-slate-700"
          items={dailyIntent}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Eşleşen: ${d.primary}, Diğer: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 10. KALİTE DEĞERLENDİRMELERİ (qa)
  if (viewMode === "qa") {
    const scored = (filteredCalls || []).filter((c) => c.qa_score != null && Number(c.qa_score) > 0);
    if (scored.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState title="Puanlanmış QA kaydı bulunamadı" /></div>;
    }

    const bands = { excellent: 0, good: 0, fair: 0, low: 0 };
    const agMap = new Map();
    let scoreSum = 0;

    scored.forEach((c) => {
      const sc = Number(c.qa_score) || 0;
      scoreSum += sc;
      if (sc >= 90) bands.excellent += 1;
      else if (sc >= 75) bands.good += 1;
      else if (sc >= 60) bands.fair += 1;
      else bands.low += 1;

      const ag = (getConversant && getConversant(c)) || "Bilinmiyor";
      const cur = agMap.get(ag) || { name: ag, sum: 0, count: 0 };
      cur.sum += sc;
      cur.count += 1;
      agMap.set(ag, cur);
    });

    const avgQa = Math.round(scoreSum / scored.length);
    const agList = Array.from(agMap.values())
      .map((a) => ({ ...a, avg: Math.round(a.sum / a.count) }))
      .sort((a, b) => b.avg - a.avg);
    const dailyQa = buildDailySeries(scored, (c) => c.start_time, (c) => Number(c.qa_score || 0) >= 75);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="QA Kalite Puan Bantları"
          subtitle="Değerlendirilen görüşmelerin puan aralıklarına göre dağılımı"
          badge={`Ort: ${avgQa} / 100`}
          badgeTone={avgQa >= 80 ? "emerald" : avgQa >= 65 ? "amber" : "rose"}
          centerValue={avgQa}
          centerLabel="Ort. QA"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Mükemmel (90 – 100)", value: bands.excellent, color: "#10b981", dot: "bg-emerald-500" },
            { label: "İyi (75 – 89)", value: bands.good, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Gelişmeli (60 – 74)", value: bands.fair, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Kritik (< 60)", value: bands.low, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük QA Değerlendirme Trendi"
          subtitle="Başarılı (≥75) vs. düşük (<75) puanlı görüşmeler"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          legend={[
            { label: "75+ Puan", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "< 75 Puan", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={dailyQa}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (75+: ${d.primary}, <75: ${d.secondary})`}
        />
        <HorizontalRankCard
          title="Temsilci Ortalama QA Puan Sıralaması"
          subtitle="100 üzerinden ortalama kalite puanı"
          items={agList.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.avg,
            pctOverride: Math.min(100, a.avg),
            barColorClass: a.avg >= 85 ? "bg-emerald-500" : a.avg >= 70 ? "bg-sky-500" : a.avg >= 60 ? "bg-amber-500" : "bg-rose-500",
            valueText: `${a.avg} puan`,
            subText: `(${a.count} çağrı)`,
            subTextClass: "text-slate-400",
          }))}
        />
        <BucketDistributionCard
          title="QA Puan Dağılımı (Adet)"
          subtitle="Kalite bantlarındaki görüşme sayıları"
          buckets={[
            { label: "90 – 100 (Mükemmel)", count: bands.excellent, color: "bg-emerald-500" },
            { label: "75 – 89 (İyi)", count: bands.good, color: "bg-sky-500" },
            { label: "60 – 74 (Orta)", count: bands.fair, color: "bg-amber-500" },
            { label: "< 60 (Kritik)", count: bands.low, color: "bg-rose-500" },
          ]}
          totalOverride={scored.length}
        />
      </ReportChartGrid>
    );
  }

  // 11. MÜŞTERİ ÇİLE NOKTALARI (friction)
  if (viewMode === "friction") {
    const calls = frictionData?.highFrictionCalls || [];
    const drivers = frictionData?.frictionDrivers || [];
    if (calls.length === 0 && drivers.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const totalFiltered = Number(frictionData?.totalFiltered) || calls.length;
    const frictionCnt = Number(frictionData?.frictionCallsCount) || calls.length;
    const dailyFric = buildDailySeries(calls, (c) => c.start_time, (c) => Number(c.frictionScore || 0) < 70);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Sürtünme (Çile) Oranı"
          subtitle="Yüksek sürtünme tespit edilen çağrıların toplam çağrılara oranı"
          badge={`Ort Skor: ${frictionData?.avgFrictionScore || 0}`}
          badgeTone="rose"
          centerValue={`%${frictionData?.frictionRatePct || 0}`}
          centerLabel="Sürtünme"
          centerColorClass="text-rose-600 dark:text-rose-400"
          segments={[
            { label: "Yüksek Sürtünmeli Çağrılar", value: frictionCnt, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Sorunsuz Çağrılar", value: Math.max(0, totalFiltered - frictionCnt), color: "#10b981", dot: "bg-emerald-500" },
          ]}
        />
        <HorizontalRankCard
          title="Başlıca Müşteri Çile Nedenleri"
          subtitle="En sık karşılaşılan sürtünme tetikleyicileri"
          primaryBarClass="bg-rose-500"
          items={drivers.slice(0, 8).map((d, i) => ({
            key: d.label || d.name || String(i),
            label: d.label || d.name || "Neden",
            value: Number(d.count || d.value || 0),
            valueText: `${d.count || d.value || 0} vaka`,
            subText: d.pct !== undefined ? `(%${d.pct})` : undefined,
          }))}
        />
        <VerticalBarTrendCard
          title="Günlük Sürtünme Vakaları"
          subtitle="Orta (kehribar) vs. Kritik (kırmızı) sürtünme trendi"
          primaryBarClass="bg-amber-500"
          secondaryBarClass="bg-rose-500/85"
          items={dailyFric}
          formatTooltip={(d) => `${d.label} — ${d.total} vaka`}
        />
        <BucketDistributionCard
          title="Sürtünme Skor Dağılımı"
          subtitle="Vakaların şiddet skorlarına göre dağılımı"
          buckets={[
            { label: "Kritik (70+)", count: calls.filter((c) => Number(c.frictionScore || 0) >= 70).length, color: "bg-rose-500" },
            { label: "Yüksek (50 – 69)", count: calls.filter((c) => Number(c.frictionScore || 0) >= 50 && Number(c.frictionScore || 0) < 70).length, color: "bg-orange-500" },
            { label: "Orta (30 – 49)", count: calls.filter((c) => Number(c.frictionScore || 0) >= 30 && Number(c.frictionScore || 0) < 50).length, color: "bg-amber-500" },
            { label: "Düşük (< 30)", count: calls.filter((c) => Number(c.frictionScore || 0) < 30).length, color: "bg-emerald-500" },
          ]}
          totalOverride={calls.length}
        />
      </ReportChartGrid>
    );
  }

  // 12. SENARYO SADAKATİ RAPORU (compliance)
  if (viewMode === "compliance") {
    const rows = complianceData?.complianceViolations || [];
    if (rows.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const perfect = rows.filter((r) => Number(r.complianceScore) >= 90).length;
    const compliant = rows.filter((r) => Number(r.complianceScore) >= 80 && Number(r.complianceScore) < 90).length;
    const warn = rows.filter((r) => Number(r.complianceScore) >= 60 && Number(r.complianceScore) < 80).length;
    const crit = rows.filter((r) => Number(r.complianceScore) < 60).length;
    const okPct = Math.round(((perfect + compliant) / rows.length) * 100);

    const agMap = new Map();
    rows.forEach((r) => {
      const ag = (getConversant && getConversant(r)) || "Bilinmiyor";
      const cur = agMap.get(ag) || { name: ag, sum: 0, cnt: 0 };
      cur.sum += Number(r.complianceScore || 0);
      cur.cnt += 1;
      agMap.set(ag, cur);
    });
    const agList = Array.from(agMap.values()).map((a) => ({ ...a, avg: Math.round(a.sum / a.cnt) })).sort((a, b) => b.avg - a.avg);
    const dailyComp = buildDailySeries(rows, (r) => r.start_time, (r) => Number(r.complianceScore || 0) >= 80);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Senaryo Sadakati Dağılımı"
          subtitle="Kusursuz, uyumlu, eşik altı ve kritik ihlal oranları"
          badge={`Uyum: %${okPct}`}
          badgeTone={okPct >= 80 ? "emerald" : "amber"}
          centerValue={`%${okPct}`}
          centerLabel="Senaryo Uyumu"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Kusursuz (90+)", value: perfect, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Uyumlu (80 – 89)", value: compliant, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Normal İhlal (60 – 79)", value: warn, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Kritik İhlal (< 60)", value: crit, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük Senaryo Uyum Trendi"
          subtitle="Uyumlu (≥80) vs. İhlal (<80) günlük kırılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          legend={[
            { label: "Uyumlu", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "İhlal", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={dailyComp}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Uyumlu: ${d.primary}, İhlal: ${d.secondary})`}
        />
        <HorizontalRankCard
          title="Temsilci Senaryo Sadakati Ortalaması"
          subtitle="Ortalama senaryo uyum skoru (%)"
          items={agList.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.avg,
            pctOverride: Math.min(100, a.avg),
            barColorClass: a.avg >= 80 ? "bg-emerald-500" : a.avg >= 60 ? "bg-amber-500" : "bg-rose-500",
            valueText: `%${a.avg}`,
            subText: `(${a.cnt} çağrı)`,
            subTextClass: "text-slate-400",
          }))}
        />
        <BucketDistributionCard
          title="İhlal Şiddet Dağılımı"
          subtitle="Uyum bantlarına göre çağrı adetleri"
          buckets={[
            { label: "Kusursuz (90+)", count: perfect, color: "bg-emerald-500" },
            { label: "Uyumlu (80 – 89)", count: compliant, color: "bg-sky-500" },
            { label: "Eşik Altı (60 – 79)", count: warn, color: "bg-amber-500" },
            { label: "Kritik İhlal (< 60)", count: crit, color: "bg-rose-500" },
          ]}
          totalOverride={rows.length}
        />
      </ReportChartGrid>
    );
  }

  // 13. SESSİZLİK & SÖZ KESME (silence)
  if (viewMode === "silence") {
    const rows = silenceData?.problematicCalls || [];
    if (rows.length === 0) {
      return <div className="p-5 flex-1"><ChartEmptyState /></div>;
    }

    const highSil = rows.filter((r) => Number(r.silencePercent || 0) > 20).length;
    const freqInt = rows.filter((r) => Number(r.interruptionCount || 0) > 3).length;
    const normal = rows.filter((r) => Number(r.silencePercent || 0) <= 20 && Number(r.interruptionCount || 0) <= 3).length;

    const silBuckets = [
      { label: "%0 – %10 (Akıcı)", count: 0, color: "bg-emerald-500" },
      { label: "%11 – %20 (Normal)", count: 0, color: "bg-sky-500" },
      { label: "%21 – %35 (Yüksek Sessizlik)", count: 0, color: "bg-amber-500" },
      { label: "%35+ (Kritik Ölü Hava)", count: 0, color: "bg-rose-500" },
    ];
    const agMap = new Map();
    rows.forEach((r) => {
      const sp = Number(r.silencePercent || 0);
      if (sp <= 10) silBuckets[0].count += 1;
      else if (sp <= 20) silBuckets[1].count += 1;
      else if (sp <= 35) silBuckets[2].count += 1;
      else silBuckets[3].count += 1;

      const ag = (getConversant && getConversant(r)) || "Bilinmiyor";
      const cur = agMap.get(ag) || { name: ag, silSum: 0, intSum: 0, cnt: 0 };
      cur.silSum += sp;
      cur.intSum += Number(r.interruptionCount || 0);
      cur.cnt += 1;
      agMap.set(ag, cur);
    });

    const agList = Array.from(agMap.values())
      .map((a) => ({ ...a, avgSil: Math.round(a.silSum / a.cnt), avgInt: (a.intSum / a.cnt).toFixed(1) }))
      .sort((a, b) => b.avgSil - a.avgSil);
    const dailySil = buildDailySeries(rows, (r) => r.start_time, (r) => Number(r.silencePercent || 0) <= 20);

    return (
      <ReportChartGrid>
        <DonutChartCard
          title="Sessizlik & Söz Kesme Sorun Dağılımı"
          subtitle="Ölü hava (>%20), sık söz kesme (>3) ve normal çağrılar"
          badge={`Ort Sessizlik: %${silenceData?.avgSilencePercent || 0}`}
          centerValue={rows.length}
          centerLabel="Analiz"
          segments={[
            { label: "Normal (Akıcı)", value: normal, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Yüksek Sessizlik (>%20)", value: highSil, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Sık Söz Kesme (>3)", value: freqInt, color: "#f59e0b", dot: "bg-amber-500" },
          ]}
        />
        <BucketDistributionCard
          title="Sessizlik (Ölü Hava) Yüzde Dilimleri"
          subtitle="Çağrılardaki sessizlik oranı dağılımı"
          badge={`Ort Kesme: ${silenceData?.avgInterruptionsPerCall || 0}`}
          buckets={silBuckets}
          totalOverride={rows.length}
        />
        <HorizontalRankCard
          title="Temsilci Bazlı Ortalama Sessizlik Oranı"
          subtitle="En yüksek sessizlik oranına sahip ilk 8 temsilci"
          items={agList.slice(0, 8).map((a) => ({
            key: a.name,
            label: a.name,
            value: a.avgSil,
            pctOverride: Math.min(100, a.avgSil),
            barColorClass: a.avgSil > 25 ? "bg-rose-500" : a.avgSil > 15 ? "bg-amber-500" : "bg-emerald-500",
            valueText: `%${a.avgSil}`,
            subText: `(Ort ${a.avgInt} kesme • ${a.cnt} çağrı)`,
            subTextClass: "text-slate-400",
          }))}
        />
        <VerticalBarTrendCard
          title="Günlük Sessizlik Kalite Trendi"
          subtitle="Normal (yeşil) vs. yüksek sessizlikli (kırmızı) çağrılar"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={dailySil}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Normal: ${d.primary}, Yüksek Sessizlik: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  return null;
}
