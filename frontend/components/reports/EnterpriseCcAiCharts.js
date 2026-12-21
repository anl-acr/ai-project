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

export const ENTERPRISE_CC_AI_CHART_TYPES = new Set([
  "breaks-attendance",
  "omnichannel",
  "disposition",
  "dialer-callback",
  "queue-sla",
  "repeat-callers",
  "supervisor-audit",
  "ai-appointments-rag",
  "recording-access",
]);

/**
 * Tailored Pure-SVG Visual Chart Views for the 8 CC & AI reports inside EnterpriseReportsPanel.
 */
export default function EnterpriseCcAiCharts({
  reportType,
  data = null,
  summary = {},
  matchSearch,
  slaSeconds = 20,
}) {
  if (!data) {
    return <ChartEmptyState />;
  }

  // 1. MOLA & PUANTAJ RAPORU (breaks-attendance)
  if (reportType === "breaks-attendance") {
    const agents = (data?.agents || []).filter((r) =>
      matchSearch ? matchSearch(r, ["extension", "agent_name", "break_summary", "planned_shift"]) : true
    );
    const byBreakType = data?.by_break_type || [];
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["extension", "agent_name", "break_name"]) : true
    );

    if (agents.length === 0 && byBreakType.length === 0 && items.length === 0) {
      return <ChartEmptyState />;
    }

    const totalBreakMin = Math.round((Number(summary.total_break_seconds) || 0) / 60);
    const dailyBreaks = buildDailySeries(items, (it) => it.start_time, (it) => !it.is_overlimit);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Mola Türü Dağılımı (Süre)"
          subtitle="Mola tiplerine göre harcanan dakika payları"
          badge={`${summary.total_breaks_count || 0} Mola`}
          centerValue={`${totalBreakMin} dk`}
          centerLabel="Toplam Mola"
          valueSuffix=" dk"
          emptyText="Mola türü kaydı bulunamadı."
          segments={byBreakType.slice(0, 7).map((bt, i) => ({
            label: bt.break_name,
            value: Math.max(1, Math.round((Number(bt.total_seconds) || 0) / 60)),
            color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <HorizontalRankCard
          title="Vardiya Uyumu (Adherence %) Sıralaması"
          subtitle="Planlı vardiyaya göre temsilci uyum yüzdeleri"
          badge={`Ort: %${summary.avg_adherence_pct ?? 0}`}
          badgeTone={(summary.avg_adherence_pct ?? 100) >= 85 ? "emerald" : "amber"}
          items={[...agents]
            .sort((a, b) => (Number(b.adherence_pct) || 0) - (Number(a.adherence_pct) || 0))
            .slice(0, 8)
            .map((a) => {
              const adh = Math.round(Number(a.adherence_pct ?? 100));
              return {
                key: a.extension,
                label: `${a.agent_name} (${a.extension})`,
                value: adh,
                pctOverride: Math.min(100, adh),
                barColorClass: adh >= 90 ? "bg-emerald-500" : adh >= 75 ? "bg-amber-500" : "bg-rose-500",
                valueText: `%${adh}`,
                subText: `(Doluluk: %${a.occupancy_pct || 0})`,
              };
            })}
        />
        <HorizontalRankCard
          title="En Çok Mola Kullanan Temsilciler"
          subtitle="Toplam mola süresi ve aşım adedi"
          primaryBarClass="bg-amber-500"
          items={[...agents]
            .sort((a, b) => (Number(b.total_break_seconds) || 0) - (Number(a.total_break_seconds) || 0))
            .slice(0, 8)
            .map((a) => ({
              key: a.extension,
              label: `${a.agent_name} (${a.extension})`,
              value: Number(a.total_break_seconds) || 0,
              valueText: formatChartDuration(a.total_break_seconds || 0),
              subText: a.overlimit_count > 0 ? `(${a.overlimit_count} aşım)` : `(${a.break_count || 0} kez)`,
              subTextClass: a.overlimit_count > 0 ? "text-rose-500" : "text-slate-400",
            }))}
        />
        <VerticalBarTrendCard
          title="Günlük Mola Hareketleri"
          subtitle="Normal (yeşil) vs. süre aşımı (kırmızı) mola kayıtları"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          legend={[
            { label: "Normal", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Süre Aşımı", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={dailyBreaks}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Normal: ${d.primary}, Aşım: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 2. OMNICHANNEL KANAL & SLA (omnichannel)
  if (reportType === "omnichannel") {
    const channels = data?.by_channel || [];
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["channel", "sender_info", "recipient_info", "handler"]) : true
    );

    if (channels.length === 0 && items.length === 0) {
      return <ChartEmptyState />;
    }

    const dailyOmni = buildDailySeries(items, (r) => r.last_message_time, (r) => !r.is_human_handoff);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Kanal Bazlı Sohbet Dağılımı"
          subtitle="WhatsApp, Telegram, Instagram, Web Chat ve E-Posta payları"
          badge={`${summary.total_sessions || 0} Oturum`}
          centerValue={summary.total_sessions || 0}
          centerLabel="Oturum"
          segments={channels.slice(0, 7).map((c, i) => ({
            label: String(c.channel || "Kanal").toUpperCase(),
            value: Number(c.sessions) || 0,
            color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <DonutChartCard
          title="AI Otonom Çözüm vs. Temsilci Devir"
          subtitle="Omnichannel görüşmelerin yapay zeka ve insan temsilci oranları"
          badge={`AI: %${summary.ai_resolution_pct || 0}`}
          badgeTone="emerald"
          centerValue={`%${summary.ai_resolution_pct || 0}`}
          centerLabel="AI Çözüm"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "AI Otonom Çözüm", value: summary.ai_only_sessions || 0, color: "#8b5cf6", dot: "bg-violet-500" },
            { label: "Canlı Temsilci Devir", value: summary.human_handoff_sessions || 0, color: "#0ea5e9", dot: "bg-sky-500" },
          ]}
        />
        <HorizontalRankCard
          title="Kanal Bazlı Ortalama İlk Yanıt Süresi (FRT)"
          subtitle="Her kanalın müşteriye ilk dönüş hızı"
          badge={`Ort: ${formatChartDuration(summary.avg_frt_seconds || 0)}`}
          items={[...channels]
            .sort((a, b) => (Number(b.avg_frt_seconds) || 0) - (Number(a.avg_frt_seconds) || 0))
            .slice(0, 8)
            .map((c) => ({
              key: c.channel,
              label: String(c.channel || "Kanal").toUpperCase(),
              value: Number(c.avg_frt_seconds) || 0,
              valueText: formatChartDuration(c.avg_frt_seconds || 0),
              subText: `(${c.sessions || 0} oturum • AI %${c.ai_rate_pct || 0})`,
            }))}
        />
        <VerticalBarTrendCard
          title="Günlük Omnichannel Sohbet Trendi"
          subtitle="AI otonom (mor) vs. canlı temsilci (mavi) oturumları"
          primaryBarClass="bg-violet-500"
          secondaryBarClass="bg-sky-500/85"
          legend={[
            { label: "AI Otonom", dotClass: "bg-violet-500", textClass: "text-violet-600 dark:text-violet-400" },
            { label: "Canlı Temsilci", dotClass: "bg-sky-500", textClass: "text-sky-600 dark:text-sky-400" },
          ]}
          items={dailyOmni}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (AI: ${d.primary}, Temsilci: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 3. ÇAĞRI SONUÇ KODLARI (disposition)
  if (reportType === "disposition") {
    const byCode = data?.by_code || [];
    const byAgent = data?.by_agent || [];
    const items = data?.items || [];

    if (byCode.length === 0 && items.length === 0) {
      return <ChartEmptyState />;
    }

    const dailyDisp = buildDailySeries(items, (r) => r.start_time || r.timestamp, (r) => Boolean(r.disposition_code || r.is_tagged));

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Sonuç Kodu Dağılımı"
          subtitle="Temsilcilerin seçtiği wrap-up kodlarının payları"
          badge={`Kodlama: %${summary.wrapup_completion_pct || 0}`}
          badgeTone="emerald"
          centerValue={summary.tagged_calls || 0}
          centerLabel="Kodlanan"
          segments={byCode.slice(0, 7).map((c, i) => ({
            label: c.code || "Kodsuz",
            value: Number(c.count) || 0,
            color: !c.is_tagged ? "#94a3b8" : DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: !c.is_tagged ? "bg-slate-400" : DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <HorizontalRankCard
          title="En Sık Kullanılan Sonuç Kodları"
          subtitle="Adet ve toplam çağrı içindeki pay"
          items={[...byCode]
            .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0))
            .slice(0, 8)
            .map((c) => ({
              key: c.code,
              label: c.code || "Kodsuz",
              value: Number(c.count) || 0,
              valueText: `${c.count || 0} çağrı`,
              subText: `(%${c.share_pct || 0})`,
              barColorClass: !c.is_tagged ? "bg-slate-400" : undefined,
            }))}
        />
        <HorizontalRankCard
          title="Temsilci Wrap-Up Tamamlama Oranı"
          subtitle="Kodlanan (yeşil) vs. eksik bırakılan (kırmızı) çağrılar"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          emptyText="Temsilci kodlama verisi bulunamadı."
          items={[...byAgent]
            .sort((a, b) => (Number(b.total_answered || b.total || 0)) - (Number(a.total_answered || a.total || 0)))
            .slice(0, 8)
            .map((a, idx) => {
              const tot = Number(a.total_answered || a.total || 0);
              const tagged = Number(a.tagged_calls ?? a.tagged ?? 0);
              const pct = tot > 0 ? Math.round((tagged / tot) * 100) : 0;
              return {
                key: a.extension || a.agent_name || String(idx),
                label: a.agent_name ? `${a.agent_name}${a.extension ? ` (${a.extension})` : ""}` : a.extension || "Temsilci",
                value: tot,
                primaryValue: tagged,
                valueText: `${tagged}/${tot}`,
                subText: `(%${pct})`,
              };
            })}
        />
        <VerticalBarTrendCard
          title="Günlük Wrap-Up Kodlama Trendi"
          subtitle="Gün bazlı kodlanan ve kodsuz kalan çağrılar"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-amber-500/85"
          items={dailyDisp}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Kodlanan: ${d.primary}, Eksik: ${d.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 4. KAMPANYA & GERİ ARAMA (dialer-callback)
  if (reportType === "dialer-callback") {
    const callbacks = (data?.callbacks || []).filter((r) =>
      matchSearch ? matchSearch(r, ["customer_number", "target", "recovered_by"]) : true
    );
    const campaigns = (data?.campaigns || []).filter((r) =>
      matchSearch ? matchSearch(r, ["name", "status", "destination"]) : true
    );

    if (callbacks.length === 0 && campaigns.length === 0) {
      return <ChartEmptyState />;
    }

    const delayBuckets = [
      { label: "0 – 10 dk (Çok Hızlı)", count: 0, color: "bg-emerald-500" },
      { label: "11 – 30 dk", count: 0, color: "bg-sky-500" },
      { label: "31 – 60 dk", count: 0, color: "bg-indigo-500" },
      { label: "1 – 4 saat", count: 0, color: "bg-amber-500" },
      { label: "4+ saat / Bekleyen", count: 0, color: "bg-rose-500" },
    ];
    callbacks.forEach((cb) => {
      if (!cb.recovered || cb.delay_minutes == null) {
        delayBuckets[4].count += 1;
      } else {
        const m = Number(cb.delay_minutes) || 0;
        if (m <= 10) delayBuckets[0].count += 1;
        else if (m <= 30) delayBuckets[1].count += 1;
        else if (m <= 60) delayBuckets[2].count += 1;
        else if (m <= 240) delayBuckets[3].count += 1;
        else delayBuckets[4].count += 1;
      }
    });

    const hourlyCb = buildHourlySeries(callbacks, (c) => c.missed_at, (c) => Boolean(c.recovered));
    const peakHour = hourlyCb.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyCb[0]);

    const statusBreakdown = (data?.status_breakdown || []).map((b) => ({
      label: b.label,
      count: Number(b.count) || 0,
      color:
        b.key === "answered"
          ? "bg-emerald-500"
          : b.key === "pending"
          ? "bg-slate-400"
          : b.key === "retry" || b.key === "busy"
          ? "bg-amber-500"
          : b.key === "voicemail"
          ? "bg-violet-500"
          : b.key === "dnc" || b.key === "failed"
          ? "bg-rose-500"
          : "bg-orange-500",
    }));
    const retryBreakdown = data?.retry_breakdown || [];
    const dialerHourly = (data?.hourly_trend || []).map((h) => ({
      label: h.hour,
      total: Number(h.dialed) || 0,
      primary: Number(h.answered) || 0,
      secondary: Math.max(0, (Number(h.dialed) || 0) - (Number(h.answered) || 0)),
    }));
    const peakDialerHr = dialerHourly.reduce(
      (best, cur) => (cur.total > (best?.total || 0) ? cur : best),
      dialerHourly[0] || { label: "-", total: 0 }
    );

    return (
      <ReportChartGrid embedded>
        <HorizontalRankCard
          title="Kampanya Bazlı İsabet (Hit) & Penetrasyon"
          subtitle="Ulaşılan (yeşil) vs. ulaşılamayan (kırmızı) aramalar"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          emptyText="Dış arama kampanyası bulunamadı."
          items={campaigns.slice(0, 8).map((c) => ({
            key: c.id || c.name,
            label: c.name,
            value: Number(c.dialed_leads || c.total_leads) || 0,
            primaryValue: Number(c.connected_leads) || 0,
            valueText: `%${c.hit_rate_pct || 0} hit`,
            subText: `(${c.connected_leads || 0}/${c.dialed_leads || 0} • Pen %${c.penetration_pct || 0})`,
          }))}
        />
        {statusBreakdown.some((b) => b.count > 0) && (
          <BucketDistributionCard
            title="Dış Arama Sonuç Dağılımı"
            subtitle="Ulaşıldı, cevapsız, meşgul, telesekreter (AMD) ve DNC kırılımı"
            badge={`Toplam: ${summary.total_leads || 0}`}
            buckets={statusBreakdown.filter((b) => b.count > 0)}
            totalOverride={summary.total_leads || 0}
          />
        )}
        {retryBreakdown.some((r) => r.total > 0) && (
          <HorizontalRankCard
            title="Deneme Sayısına Göre Başarı Oranı"
            subtitle="1., 2. ve 3+ denemede ulaşım (Hit Rate) kırılımı"
            primaryBarClass="bg-emerald-500"
            secondaryBarClass="bg-amber-400/85"
            emptyText="Deneme verisi bulunamadı."
            items={retryBreakdown.map((r) => ({
              key: `retry-${r.attempt}`,
              label: r.label,
              value: Number(r.total) || 0,
              primaryValue: Number(r.answered) || 0,
              valueText: `%${r.hit_rate_pct || 0}`,
              subText: `(${r.answered || 0}/${r.total || 0} ulaşıldı)`,
            }))}
          />
        )}
        {dialerHourly.some((h) => h.total > 0) && (
          <VerticalBarTrendCard
            title="Saatlik Dış Arama & Ulaşım Trendi"
            subtitle="Cevaplanan (yeşil) vs. ulaşılamayan (turuncu) kampanya aramaları"
            compact
            primaryBarClass="bg-emerald-500"
            secondaryBarClass="bg-amber-500/85"
            badge={peakDialerHr && peakDialerHr.total > 0 ? `Pik: ${peakDialerHr.label} (${peakDialerHr.total})` : undefined}
            items={dialerHourly}
            formatTooltip={(h) => `${h.label} — Aranan: ${h.total} (Ulaşılan: ${h.primary}, Diğer: ${h.secondary})`}
          />
        )}
        <DonutChartCard
          title="Kaçan Müşteri Geri Kazanım Oranı"
          subtitle="Geri aranan ve dönüş bekleyen tekil müşteri dağılımı"
          badge={`Geri Kazanım: %${summary.recovery_rate_pct || 0}`}
          badgeTone="emerald"
          centerValue={`%${summary.recovery_rate_pct || 0}`}
          centerLabel="Geri Kazanım"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Geri Kazanıldı", value: summary.recovered_customers || 0, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Dönüş Bekliyor", value: summary.unrecovered_customers || 0, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <BucketDistributionCard
          title="Geri Dönüş Hızı Dilimleri"
          subtitle="Cevapsız çağrıdan geri kazanıma kadar geçen süre"
          badge={`Ort: ${summary.avg_callback_minutes || 0} dk`}
          buckets={delayBuckets}
          totalOverride={callbacks.length}
        />
        <VerticalBarTrendCard
          title="Saatlik Geri Arama Yoğunluğu (00:00 – 23:00)"
          subtitle="Geri kazanılan (yeşil) vs. bekleyen (kırmızı)"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          items={hourlyCb}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Kazanılan: ${h.primary}, Bekleyen: ${h.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 5. KUYRUK SLA & HIZ DİLİMLERİ (queue-sla)
  if (reportType === "queue-sla") {
    const queues = (data?.queues || []).filter((r) =>
      matchSearch ? matchSearch(r, ["queue_extension", "queue_name"]) : true
    );
    const buckets = data?.buckets || [];
    const dailyVol = data?.daily_volume || [];

    if (queues.length === 0 && buckets.length === 0) {
      return <ChartEmptyState />;
    }

    const bucketColors = ["bg-emerald-500", "bg-sky-500", "bg-indigo-500", "bg-amber-500", "bg-rose-500"];

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title={`Genel Hizmet Seviyesi (SL${summary.sla_threshold_seconds || slaSeconds})`}
          subtitle="Hedef sürede cevaplanan, geç cevaplanan ve terk edilen çağrılar"
          badge={`SLA: %${summary.sla_pct ?? 100}`}
          badgeTone={(summary.sla_pct ?? 100) >= 80 ? "emerald" : "amber"}
          centerValue={`%${summary.sla_pct ?? 100}`}
          centerLabel="SLA %"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "SLA İçi Cevaplanan", value: summary.answered_in_sla || 0, color: "#10b981", dot: "bg-emerald-500" },
            {
              label: "SLA Dışı Cevaplanan",
              value: Math.max(0, (summary.total_answered || 0) - (summary.answered_in_sla || 0)),
              color: "#f59e0b",
              dot: "bg-amber-500",
            },
            { label: "Terk Edilen", value: summary.total_abandoned || 0, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <BucketDistributionCard
          title="Cevaplama Hızı Dilimleri (Speed of Answer)"
          subtitle="Bekleme süresi dilimlerine göre çağrı dağılımı"
          badge={`ASA: ${summary.asa_seconds || 0} sn`}
          buckets={buckets.map((b, i) => ({
            label: b.bucket,
            count: (Number(b.answered) || 0) + (Number(b.abandoned) || 0),
            displayValue: `${b.answered || 0} cvp / ${b.abandoned || 0} terk`,
            color: bucketColors[i % bucketColors.length],
          }))}
        />
        <HorizontalRankCard
          title="Kuyruk Bazlı SLA & AHT Karşılaştırması"
          subtitle="Kuyrukların hedef hizmet seviyesi yüzdeleri"
          items={[...queues]
            .sort((a, b) => (Number(b.offered) || 0) - (Number(a.offered) || 0))
            .slice(0, 8)
            .map((q) => {
              const sla = Math.round(Number(q.sla_pct) || 0);
              return {
                key: q.queue_extension,
                label: `${q.queue_name} (${q.queue_extension})`,
                value: sla,
                pctOverride: Math.min(100, sla),
                barColorClass: sla >= 80 ? "bg-emerald-500" : sla >= 60 ? "bg-amber-500" : "bg-rose-500",
                valueText: `%${sla} SLA`,
                subText: `(${q.offered || 0} çağrı • ASA ${q.asa_seconds || 0} sn)`,
              };
            })}
        />
        <VerticalBarTrendCard
          title="Günlük Kuyruk Hacmi & Terk Trendi"
          subtitle="Cevaplanan (yeşil) vs. terk edilen (kırmızı)"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          legend={[
            { label: "Cevaplanan", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Terk", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={dailyVol.slice(-14).map((d) => ({
            key: d.date,
            label: String(d.date || "").slice(5).replace("-", "."),
            total: Number(d.offered) || 0,
            primary: Number(d.answered) || 0,
            secondary: Number(d.abandoned) || 0,
            tooltip: `${d.date} — Gelen: ${d.offered}, Cevaplanan: ${d.answered}, Terk: ${d.abandoned} (SLA %${d.sla_pct})`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 6. TEKRAR EDEN ARAYANLAR (repeat-callers)
  if (reportType === "repeat-callers") {
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["phone_number", "contact_name", "last_agent", "targets"]) : true
    );

    if (items.length === 0) {
      return <ChartEmptyState />;
    }

    const crit = items.filter((r) => r.risk_level === "critical").length;
    const high = items.filter((r) => r.risk_level === "high").length;
    const med = items.length - crit - high;
    const unresolved = items.filter((r) => r.is_unresolved).length;

    const freqBuckets = [
      { label: "2 Arama", count: items.filter((r) => Number(r.call_count) === 2).length, color: "bg-sky-500" },
      { label: "3 – 4 Arama", count: items.filter((r) => Number(r.call_count) >= 3 && Number(r.call_count) <= 4).length, color: "bg-amber-500" },
      { label: "5 – 7 Arama (Kronik)", count: items.filter((r) => Number(r.call_count) >= 5 && Number(r.call_count) <= 7).length, color: "bg-orange-500" },
      { label: "8+ Arama (Acil Müdahale)", count: items.filter((r) => Number(r.call_count) >= 8).length, color: "bg-rose-500" },
    ];

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Tekrar Arayan Risk Seviyesi"
          subtitle="Kritik (5+), Yüksek (3+) ve Orta (2+) dağılımı"
          badge={`Tekrar Oranı: %${summary.repeat_rate_pct || 0}`}
          badgeTone="rose"
          centerValue={items.length}
          centerLabel="Tekrar Arayan"
          segments={[
            { label: "Kritik (5+ Arama)", value: crit, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Yüksek (3–4 Arama)", value: high, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Orta (2 Arama)", value: med, color: "#0ea5e9", dot: "bg-sky-500" },
          ]}
        />
        <DonutChartCard
          title="Son Arama Çözüm Durumu"
          subtitle="Son araması yanıtlanan vs. cevapsız kalan tekrar arayanlar"
          badge={`${unresolved} Bekleyen`}
          badgeTone={unresolved > 0 ? "rose" : "emerald"}
          centerValue={items.length}
          centerLabel="Müşteri"
          segments={[
            { label: "Son Çağrı Yanıtlandı", value: Math.max(0, items.length - unresolved), color: "#10b981", dot: "bg-emerald-500" },
            { label: "Son Çağrı Cevapsız", value: unresolved, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <HorizontalRankCard
          title="En Sık Tekrar Arayan Numaralar (İlk 8)"
          subtitle="Cevaplanan (yeşil) vs. cevapsız (kırmızı) çağrı kırılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={[...items]
            .sort((a, b) => (Number(b.call_count) || 0) - (Number(a.call_count) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.phone_number,
              label: r.contact_name && r.contact_name !== "-" ? `${r.contact_name} (${r.phone_number})` : r.phone_number,
              value: Number(r.call_count) || 0,
              primaryValue: Number(r.answered_count) || 0,
              valueText: `${r.call_count} kez`,
              subText: `(${r.missed_count || 0} cevapsız)`,
              subTextClass: (r.missed_count || 0) > 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400",
            }))}
        />
        <BucketDistributionCard
          title="Tekrar Arama Sıklık Dilimleri"
          subtitle="Arayanların dönem içi arama adedi dağılımı"
          buckets={freqBuckets}
          totalOverride={items.length}
        />
      </ReportChartGrid>
    );
  }

  // 7. SÜPERVİZÖR DİNLEME & MÜDAHALE (supervisor-audit)
  if (reportType === "supervisor-audit") {
    const bySup = (data?.by_supervisor || []).filter((r) =>
      matchSearch ? matchSearch(r, ["supervisor"]) : true
    );
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["supervisor", "type_label", "target_agent", "details", "ip_address"]) : true
    );

    if (bySup.length === 0 && items.length === 0) {
      return <ChartEmptyState />;
    }

    const dailyAudit = buildDailySeries(items, (it) => it.timestamp);
    const targetMap = new Map();
    items.forEach((it) => {
      const t = String(it.target_agent || "Bilinmiyor").trim();
      targetMap.set(t, (targetMap.get(t) || 0) + 1);
    });
    const topTargets = Array.from(targetMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Süpervizör Müdahale Türü Dağılımı"
          subtitle="Sessiz dinleme, sufle (fısıldama), araya girme ve durum müdahalesi"
          badge={`${summary.total_interventions || 0} İşlem`}
          centerValue={summary.total_interventions || 0}
          centerLabel="Müdahale"
          segments={[
            { label: "Sessiz Dinleme", value: summary.listen_count || 0, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Sufle / Fısıldama", value: summary.whisper_count || 0, color: "#8b5cf6", dot: "bg-violet-500" },
            { label: "Araya Girme (Barge)", value: summary.barge_count || 0, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Durum Müdahalesi", value: summary.status_override_count || 0, color: "#f59e0b", dot: "bg-amber-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük Süpervizör Denetim Trendi"
          subtitle="Gün bazlı gerçekleştirilen denetim ve müdahale sayısı"
          badge={formatChartDuration(summary.total_monitor_seconds || 0)}
          items={dailyAudit}
          formatTooltip={(d) => `${d.label} — ${d.total} müdahale`}
        />
        <HorizontalRankCard
          title="Süpervizör Bazlı Denetim Aktivitesi"
          subtitle="Toplam işlem sayısı ve dinleme süresi"
          items={[...bySup]
            .sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0))
            .slice(0, 8)
            .map((s) => ({
              key: s.supervisor,
              label: s.supervisor,
              value: Number(s.total) || 0,
              valueText: `${s.total} işlem`,
              subText: `(${formatChartDuration(s.duration_seconds || 0)})`,
              subTextClass: "text-slate-400",
            }))}
        />
        <HorizontalRankCard
          title="En Çok Denetlenen / Destek Verilen Temsilciler"
          subtitle="İlk 8 hedef temsilci"
          items={topTargets.slice(0, 8).map((t) => ({
            key: t.name,
            label: t.name,
            value: t.count,
            valueText: `${t.count} denetim`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 8. AI RANDEVU & BİLGİ BANKASI (RAG) (ai-appointments-rag)
  if (reportType === "ai-appointments-rag") {
    const appts = (data?.appointments || []).filter((r) =>
      matchSearch ? matchSearch(r, ["customer_name", "customer_phone", "customer_email", "notes", "status"]) : true
    );
    const rags = (data?.rag_sources || []).filter((r) =>
      matchSearch ? matchSearch(r, ["filename", "source_type"]) : true
    );
    const gaps = (data?.knowledge_gaps || []).filter((r) =>
      matchSearch ? matchSearch(r, ["caller_number", "reason", "topic", "summary"]) : true
    );

    if (appts.length === 0 && rags.length === 0 && gaps.length === 0) {
      return <ChartEmptyState />;
    }

    const dailyAppts = buildDailySeries(appts, (a) => a.appointment_time, (a) => a.status !== "cancelled");
    const gapReasonMap = new Map();
    gaps.forEach((g) => {
      const k = String(g.reason || "Bilgi Eksikliği").trim();
      gapReasonMap.set(k, (gapReasonMap.get(k) || 0) + 1);
    });
    const gapReasons = Array.from(gapReasonMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="AI Randevu Durum Dağılımı"
          subtitle="Onaylı, yaklaşan ve iptal edilen AI randevuları"
          badge={`Dönüşüm: %${summary.appointment_conversion_pct || 0}`}
          badgeTone="emerald"
          centerValue={appts.length}
          centerLabel="Randevu"
          segments={[
            { label: "Onaylı Randevu", value: summary.confirmed_appointments || 0, color: "#10b981", dot: "bg-emerald-500" },
            { label: "İptal Edilen", value: summary.cancelled_appointments || 0, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük AI Randevu Trendi"
          subtitle="Onaylı (yeşil) vs. iptal (kırmızı) randevu dağılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          items={dailyAppts}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Onaylı: ${d.primary}, İptal: ${d.secondary})`}
        />
        <HorizontalRankCard
          title="Bilgi Bankası (RAG) Kaynak Büyüklüğü"
          subtitle="Vektör parça (chunk) sayısına göre en kapsamlı kaynaklar"
          badge={`${summary.rag_chunks_count || 0} Chunk`}
          emptyText="RAG kaynağı bulunamadı."
          items={[...rags]
            .sort((a, b) => (Number(b.chunk_count) || 0) - (Number(a.chunk_count) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.filename,
              label: r.filename,
              value: Number(r.chunk_count) || 0,
              valueText: `${r.chunk_count || 0} chunk`,
              subText: `(~${(r.est_tokens || 0).toLocaleString("tr-TR")} tok)`,
              subTextClass: "text-slate-400",
            }))}
        />
        <HorizontalRankCard
          title="AI Aktarım & Bilgi Açığı Nedenleri"
          subtitle="Yapay zekanın canlı temsilciye devretme gerekçeleri"
          primaryBarClass="bg-amber-500"
          emptyText="Bilgi açığı veya aktarım kaydı bulunmuyor."
          items={gapReasons.slice(0, 8).map((g) => ({
            key: g.name,
            label: g.name,
            value: g.count,
            valueText: `${g.count} kez`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  // 9. SES KAYDI ERİŞİM & DİNLEME DENETİM RAPORU (recording-access)
  if (reportType === "recording-access") {
    const items = data?.items || [];
    const byUser = data?.by_user || [];
    const daily = data?.daily_trend || [];
    if (items.length === 0) {
      return <ChartEmptyState title="Seçili aralıkta ses kaydı erişim kaydı bulunamadı" />;
    }

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Erişim Türü Dağılımı"
          subtitle="KVKK onaylı ses dinleme vs. dosya indirme oranları"
          badge={`${summary.total_events || items.length} Erişim`}
          badgeTone="emerald"
          centerValue={summary.total_events || items.length}
          centerLabel="Toplam"
          segments={[
            { label: "Ses Dinleme", value: summary.play_count || 0, color: "#8b5cf6", dot: "bg-violet-500" },
            { label: "Ses İndirme", value: summary.download_count || 0, color: "#ec4899", dot: "bg-pink-500" },
          ]}
        />
        <HorizontalRankCard
          title="En Çok Ses Kaydı Erişen Kullanıcılar"
          subtitle="Dinleme (mor) + indirme (pembe) bazında ilk 8 kullanıcı"
          primaryBarClass="bg-violet-500"
          secondaryBarClass="bg-pink-500/85"
          items={byUser.slice(0, 8).map((u) => ({
            key: u.user_id,
            label: u.user_id,
            value: Number(u.total_count || 0),
            primaryValue: Number(u.play_count || 0),
            valueText: `${u.total_count} erişim`,
            subText: `(${u.play_count} dinleme • ${u.download_count} indirme)`,
            subTextClass: "text-slate-400",
          }))}
        />
        <VerticalBarTrendCard
          title="Günlük Ses Kaydı Erişim Trendi"
          subtitle="Günlere göre dinleme (mor) ve indirme (pembe) hareketleri"
          primaryBarClass="bg-violet-500"
          secondaryBarClass="bg-pink-500/85"
          legend={[
            { label: "Dinleme", dotClass: "bg-violet-500", textClass: "text-violet-600 dark:text-violet-400" },
            { label: "İndirme", dotClass: "bg-pink-500", textClass: "text-pink-600 dark:text-pink-400" },
          ]}
          items={daily.map((d) => ({
            key: d.date,
            label: String(d.date || "").slice(5).replace("-", "."),
            total: Number(d.total || 0),
            primary: Number(d.play_count || 0),
            secondary: Number(d.download_count || 0),
            tooltip: `${d.date} — Dinleme: ${d.play_count}, İndirme: ${d.download_count}`,
          }))}
        />
      </ReportChartGrid>
    );
  }

  return null;
}
