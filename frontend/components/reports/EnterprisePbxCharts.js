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

export const ENTERPRISE_PBX_CHART_TYPES = new Set([
  "dept-pickup",
  "voip-quality",
  "forwarding-gsm",
  "blacklist-security",
  "voicemail",
  "conferences",
]);

/**
 * Tailored Pure-SVG Visual Chart Views for the 6 PBX reports inside EnterpriseReportsPanel.
 */
export default function EnterprisePbxCharts({
  reportType,
  data = null,
  summary = {},
  matchSearch,
  selectedExtensions = [],
  vmCallbackStatus = "all",
  vmEmailStatus = "all",
  callerFilter = "",
}) {
  if (!data) {
    return <ChartEmptyState />;
  }

  // 1. DEPARTMAN & ÇAĞRI TOPLAMA (dept-pickup)
  if (reportType === "dept-pickup") {
    const depts = (data?.by_department || []).filter((r) => (matchSearch ? matchSearch(r, ["department"]) : true));
    const locs = (data?.by_location || []).filter((r) => (matchSearch ? matchSearch(r, ["location"]) : true));
    const pickers = (data?.by_picker || []).filter((r) =>
      matchSearch ? matchSearch(r, ["picker_extension", "picker_name", "department", "pickup_group"]) : true
    );

    if (depts.length === 0 && locs.length === 0 && pickers.length === 0) {
      return <ChartEmptyState />;
    }

    const deptWithTotals = depts
      .map((d) => ({
        ...d,
        total: (Number(d.inbound) || 0) + (Number(d.outbound) || 0) + (Number(d.internal) || 0),
      }))
      .sort((a, b) => b.total - a.total);

    const locWithTotals = locs
      .map((l) => ({
        ...l,
        total: (Number(l.inbound) || 0) + (Number(l.outbound) || 0) + (Number(l.internal) || 0),
      }))
      .sort((a, b) => b.total - a.total);

    const totalDeptCalls = deptWithTotals.reduce((s, d) => s + d.total, 0);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Departman Trafik Payı"
          subtitle="Birim bazlı toplam çağrı dağılımı"
          badge={`${deptWithTotals.length} Departman`}
          centerValue={totalDeptCalls}
          centerLabel="Toplam Çağrı"
          segments={deptWithTotals.slice(0, 7).map((d, i) => ({
            label: d.department || "Genel",
            value: d.total,
            color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
            dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
          }))}
        />
        <HorizontalRankCard
          title="Departman Cevaplama Performansı"
          subtitle="Cevaplanan (yeşil) vs. cevapsız (kırmızı) kırılımı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          items={deptWithTotals.slice(0, 8).map((d) => {
            const ans = Number(d.answered) || 0;
            const mis = Number(d.missed) || 0;
            const base = Math.max(d.total, ans + mis);
            const pct = base > 0 ? Math.round((ans / base) * 100) : 0;
            return {
              key: d.department,
              label: d.department || "Genel",
              value: base,
              primaryValue: ans,
              valueText: `${base} çağrı`,
              subText: `(%${pct} • ${formatChartDuration(d.talk_seconds)})`,
            };
          })}
        />
        <HorizontalRankCard
          title="Lokasyon / Şube Trafik Karşılaştırması"
          subtitle="Konum bazlı toplam çağrı ve cevaplama başarısı"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          emptyText="Lokasyon / şube bazlı trafik verisi bulunamadı."
          items={locWithTotals.slice(0, 8).map((l) => ({
            key: l.location,
            label: l.location || "Merkez",
            value: l.total,
            primaryValue: Number(l.answered) || 0,
            valueText: `${l.total} çağrı`,
            subText: `(${formatChartDuration(l.talk_seconds)})`,
          }))}
        />
        <HorizontalRankCard
          title="Çağrı Toplama (Pickup) Liderleri"
          subtitle="*8 / **dahili ile en çok çağrı kurtaran personel"
          badge={`${summary.total_picked_calls || 0} Pickup`}
          emptyText="Bu dönemde çağrı toplama (Pickup) kaydı bulunmuyor."
          items={[...pickers]
            .sort((a, b) => (Number(b.picked_count) || 0) - (Number(a.picked_count) || 0))
            .slice(0, 8)
            .map((p) => ({
              key: p.picker_extension,
              label: `${p.picker_name || "Personel"} (${p.picker_extension})`,
              value: Number(p.picked_count) || 0,
              valueText: `${p.picked_count || 0} çağrı`,
              subText: `(${formatChartDuration(p.talk_seconds)})`,
              subTextClass: "text-slate-400",
            }))}
        />
      </ReportChartGrid>
    );
  }

  // 2. VOIP & SES KALİTESİ (MOS) (voip-quality)
  if (reportType === "voip-quality") {
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["extension", "agent_name", "remote_number", "codec"]) : true
    );
    const byExt = (data?.by_extension || []).filter((r) =>
      matchSearch ? matchSearch(r, ["extension", "agent_name"]) : true
    );

    if (items.length === 0 && byExt.length === 0) {
      return <ChartEmptyState />;
    }

    const mosBands = { excellent: 0, good: 0, fair: 0, poor: 0 };
    const jitterBuckets = [
      { label: "0 – 10 ms (Mükemmel)", count: 0, color: "bg-emerald-500" },
      { label: "10 – 20 ms (İyi)", count: 0, color: "bg-sky-500" },
      { label: "20 – 30 ms (Kabul Edilebilir)", count: 0, color: "bg-indigo-500" },
      { label: "30 – 50 ms (Yüksek)", count: 0, color: "bg-amber-500" },
      { label: "50+ ms (Kritik)", count: 0, color: "bg-rose-500" },
    ];

    items.forEach((it) => {
      const m = Number(it.mos_score) || 0;
      if (m >= 4.2) mosBands.excellent += 1;
      else if (m >= 3.6) mosBands.good += 1;
      else if (m >= 3.1) mosBands.fair += 1;
      else mosBands.poor += 1;

      const j = Number(it.jitter_ms) || 0;
      if (j <= 10) jitterBuckets[0].count += 1;
      else if (j <= 20) jitterBuckets[1].count += 1;
      else if (j <= 30) jitterBuckets[2].count += 1;
      else if (j <= 50) jitterBuckets[3].count += 1;
      else jitterBuckets[4].count += 1;
    });

    const hourlyMos = buildHourlySeries(items, (it) => it.timestamp, (it) => (Number(it.mos_score) || 0) >= 3.6);
    const peakHour = hourlyMos.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyMos[0]);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="MOS Ses Kalitesi Bantları"
          subtitle="ITU-T G.107 E-Model kalite sınıflandırması"
          badge={`Ort: ${summary.avg_mos ?? "4.40"}`}
          badgeTone="emerald"
          centerValue={summary.avg_mos ?? "4.40"}
          centerLabel="Ort. MOS"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Mükemmel (4.20+)", value: mosBands.excellent, color: "#10b981", dot: "bg-emerald-500" },
            { label: "İyi (3.60 – 4.19)", value: mosBands.good, color: "#0ea5e9", dot: "bg-sky-500" },
            { label: "Orta (3.10 – 3.59)", value: mosBands.fair, color: "#f59e0b", dot: "bg-amber-500" },
            { label: "Sorunlu (< 3.10)", value: mosBands.poor, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <BucketDistributionCard
          title="Jitter (Gecikme Salınımı) Dağılımı"
          subtitle="Hedef değer: < 30 ms — ağ kararlılık profili"
          badge={`Ort: ${summary.avg_jitter_ms || 0} ms`}
          buckets={jitterBuckets}
          totalOverride={items.length}
        />
        <HorizontalRankCard
          title="Dahili Bazlı Ses Kalitesi (En Düşük MOS Öncelikli)"
          subtitle="Sorun yaşanabilecek dahilileri hızlı tespit etmek için sıralanmıştır"
          badge={`${byExt.length} Dahili`}
          emptyText="Dahili bazlı MOS verisi bulunamadı."
          items={[...byExt]
            .sort((a, b) => (Number(a.avg_mos) || 0) - (Number(b.avg_mos) || 0))
            .slice(0, 8)
            .map((e) => {
              const m = Number(e.avg_mos) || 0;
              const barColorClass =
                m >= 4.0 ? "bg-emerald-500" : m >= 3.6 ? "bg-sky-500" : m >= 3.1 ? "bg-amber-500" : "bg-rose-500";
              return {
                key: e.extension,
                label: `${e.agent_name || "Dahili"} (${e.extension})`,
                value: m,
                pctOverride: Math.round((m / 4.5) * 100),
                barColorClass,
                valueText: `MOS ${m.toFixed(2)}`,
                subText: `(${e.calls || 0} çağrı • ${e.avg_jitter_ms || 0} ms)`,
                subTextClass: m < 3.6 ? "text-rose-500" : "text-slate-400",
              };
            })}
        />
        <VerticalBarTrendCard
          title="Saatlik Medya Kalite Dağılımı (00:00 – 23:00)"
          subtitle="Saat bazlı sağlıklı (MOS ≥ 3.6) ve düşük kaliteli çağrılar"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          legend={[
            { label: "Sağlıklı", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Düşük MOS", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={hourlyMos}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Sağlıklı: ${h.primary}, Sorunlu: ${h.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 3. YÖNLENDİRME (FOLLOW-ME / GSM) (forwarding-gsm)
  if (reportType === "forwarding-gsm") {
    const subs = (data?.subscribers || []).filter((r) =>
      matchSearch
        ? matchSearch(r, ["extension", "full_name", "gsm_number", "always_rule", "busy_rule", "no_answer_rule"])
        : true
    );
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["caller_number", "extension", "agent_name", "target_gsm", "rule_type", "trunk_name"]) : true
    );

    if (subs.length === 0 && items.length === 0) {
      return <ChartEmptyState />;
    }

    const ruleMap = new Map();
    items.forEach((it) => {
      const rt = String(it.rule_type || "Yönlendirme").trim();
      ruleMap.set(rt, (ruleMap.get(rt) || 0) + 1);
    });
    const ruleSegments = Array.from(ruleMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value], i) => ({
        label,
        value,
        color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
        dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
      }));

    const hourlyFwd = buildHourlySeries(items, (it) => it.timestamp, (it) => it.status === "answered");
    const peakHour = hourlyFwd.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlyFwd[0]);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="GSM Yönlendirme Cevaplanma Oranı"
          subtitle="Dış hat / GSM'e aktarılan çağrıların sonuç dağılımı"
          badge={`%${summary.answer_rate_pct || 0} Cevaplama`}
          badgeTone="emerald"
          centerValue={`%${summary.answer_rate_pct || 0}`}
          centerLabel="Cevaplanan"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Cevaplanan GSM", value: summary.answered_forwarded_calls || 0, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Cevapsız GSM", value: summary.missed_forwarded_calls || 0, color: "#f43f5e", dot: "bg-rose-500" },
          ]}
        />
        <DonutChartCard
          title="Tetiklenen Yönlendirme Kural Türü"
          subtitle="Her Zaman, Meşgulde, Cevapsızda ve Mobil Transfer payları"
          badge={`${items.length} Kayıt`}
          centerValue={items.length}
          centerLabel="Yönlendirme"
          segments={ruleSegments}
        />
        <HorizontalRankCard
          title="En Çok Yönlendirme Yapan Aboneler"
          subtitle="İlk 8 dahili — yönlendirilen çağrı ve GSM süresi"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-400/85"
          items={[...subs]
            .filter((s) => (Number(s.forwarded_calls) || 0) > 0)
            .sort((a, b) => (Number(b.forwarded_calls) || 0) - (Number(a.forwarded_calls) || 0))
            .slice(0, 8)
            .map((s) => ({
              key: s.extension,
              label: `${s.full_name || "Abone"} (${s.extension})`,
              value: Number(s.forwarded_calls) || 0,
              primaryValue: Number(s.answered_calls) || 0,
              valueText: `${s.forwarded_calls || 0} çağrı`,
              subText: `(${formatChartDuration(s.talk_seconds)})`,
            }))}
        />
        <VerticalBarTrendCard
          title="Saatlik Yönlendirme Yoğunluğu (00:00 – 23:00)"
          subtitle="Saat bazlı cevaplanan ve cevapsız yönlendirilen çağrılar"
          compact
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-rose-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          legend={[
            { label: "Cevaplanan", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Cevapsız", dotClass: "bg-rose-500", textClass: "text-rose-500" },
          ]}
          items={hourlyFwd}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Cevaplanan: ${h.primary}, Cevapsız: ${h.secondary})`}
        />
      </ReportChartGrid>
    );
  }

  // 4. ENGELLENEN ÇAĞRI & İHLAL (blacklist-security)
  if (reportType === "blacklist-security") {
    const items = (data?.items || []).filter((r) =>
      matchSearch ? matchSearch(r, ["caller_number", "callee_number", "incident_label", "matched_rule", "summary"]) : true
    );
    const offenders = (data?.top_offenders || []).filter((r) =>
      matchSearch ? matchSearch(r, ["caller_number", "reason"]) : true
    );
    const rules = (data?.blacklist_rules || []).filter((r) =>
      matchSearch ? matchSearch(r, ["value", "reason", "type"]) : true
    );

    if (items.length === 0 && offenders.length === 0 && rules.length === 0) {
      return <ChartEmptyState />;
    }

    const hourlySec = buildHourlySeries(items, (it) => it.timestamp, (it) => it.incident_type === "blacklist");
    const peakHour = hourlySec.reduce((best, cur) => (cur.total > best.total ? cur : best), hourlySec[0]);

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Güvenlik İhlali Türü Dağılımı"
          subtitle="Kara liste reddi ile uygunsuz dil / küfür tespit payı"
          badge={`${summary.total_security_events || items.length} Olay`}
          badgeTone="rose"
          centerValue={summary.total_security_events || items.length}
          centerLabel="İhlal"
          centerColorClass="text-rose-600 dark:text-rose-400"
          segments={[
            { label: "Kara Liste Engellemesi", value: summary.blocked_calls_count || 0, color: "#f43f5e", dot: "bg-rose-500" },
            { label: "Uygunsuz Dil / Küfür", value: summary.profanity_incidents_count || 0, color: "#f59e0b", dot: "bg-amber-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Saatlik Engelleme & İhlal Yoğunluğu (00:00 – 23:00)"
          subtitle="Saat bazlı kara liste reddi ve uygunsuz dil olayları"
          compact
          primaryBarClass="bg-rose-500"
          secondaryBarClass="bg-amber-500/85"
          badge={peakHour && peakHour.total > 0 ? `Pik: ${peakHour.label} (${peakHour.total})` : undefined}
          badgeTone="rose"
          legend={[
            { label: "Kara Liste", dotClass: "bg-rose-500", textClass: "text-rose-500" },
            { label: "Küfür/İhlal", dotClass: "bg-amber-500", textClass: "text-amber-600 dark:text-amber-400" },
          ]}
          items={hourlySec}
          formatTooltip={(h) => `${h.label} — Toplam: ${h.total} (Kara Liste: ${h.primary}, Küfür/İhlal: ${h.secondary})`}
        />
        <HorizontalRankCard
          title="En Çok İhlal Yapan Numaralar"
          subtitle="Tekrarlayan spam / taciz kaynakları"
          primaryBarClass="bg-rose-500"
          secondaryBarClass="bg-amber-500/85"
          emptyText="Tekrarlayan ihlalci numara bulunamadı."
          items={[...offenders]
            .sort((a, b) => (Number(b.attempts) || 0) - (Number(a.attempts) || 0))
            .slice(0, 8)
            .map((o) => ({
              key: o.caller_number,
              label: o.caller_number,
              value: Number(o.attempts) || 0,
              primaryValue: Number(o.blocked_count) || 0,
              valueText: `${o.attempts || 0} deneme`,
              subText: o.reason ? `(${o.reason})` : undefined,
              subTextClass: "text-slate-400",
            }))}
        />
        <HorizontalRankCard
          title="En Sık Tetiklenen Kara Liste Kuralları"
          subtitle="Dönem içi yakalama sayısına göre kurallar"
          primaryBarClass="bg-rose-500"
          emptyText="Tetiklenen kara liste kuralı bulunamadı."
          items={[...rules]
            .filter((r) => (Number(r.hit_count) || 0) > 0)
            .sort((a, b) => (Number(b.hit_count) || 0) - (Number(a.hit_count) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.value,
              label: `${r.value} (${r.type || "tel"})`,
              value: Number(r.hit_count) || 0,
              valueText: `${r.hit_count || 0} yakalama`,
              subText: r.reason ? `(${r.reason})` : undefined,
              subTextClass: "text-slate-400",
            }))}
        />
      </ReportChartGrid>
    );
  }

  // 5. SESLİ POSTA (VOICEMAIL) (voicemail)
  if (reportType === "voicemail") {
    const filteredVmItems = (data?.items || []).filter((r) => {
      if (matchSearch && !matchSearch(r, ["caller_number", "extension", "agent_name", "callback_by"])) return false;
      if (selectedExtensions.length > 0 && !selectedExtensions.includes(String(r.extension || ""))) return false;
      if (vmCallbackStatus === "done" && !r.callback_done) return false;
      if (vmCallbackStatus === "pending" && r.callback_done) return false;
      if (vmEmailStatus === "sent" && !r.email_forwarded) return false;
      if (vmEmailStatus === "off" && r.email_forwarded) return false;
      if (callerFilter.trim() && !String(r.caller_number || "").toLowerCase().includes(callerFilter.trim().toLowerCase())) return false;
      return true;
    });

    const filteredVmBoxes = (data?.by_extension || []).filter((r) => {
      if (matchSearch && !matchSearch(r, ["extension", "full_name", "email"])) return false;
      if (selectedExtensions.length > 0 && !selectedExtensions.includes(String(r.extension || ""))) return false;
      if (vmEmailStatus === "sent" && !r.voicemail_to_email) return false;
      if (vmEmailStatus === "off" && r.voicemail_to_email) return false;
      return true;
    });

    if (filteredVmItems.length === 0 && filteredVmBoxes.length === 0) {
      return <ChartEmptyState />;
    }

    const doneCount = filteredVmItems.filter((r) => r.callback_done).length;
    const pendCount = filteredVmItems.length - doneCount;
    const cbRate = filteredVmItems.length > 0 ? Math.round((doneCount / filteredVmItems.length) * 100) : 100;
    const dailyVm = buildDailySeries(filteredVmItems, (r) => r.timestamp, (r) => Boolean(r.callback_done));

    const durBuckets = [
      { label: "0 – 15 sn (Kısa)", count: 0, color: "bg-sky-500" },
      { label: "16 – 30 sn", count: 0, color: "bg-indigo-500" },
      { label: "31 – 60 sn", count: 0, color: "bg-emerald-500" },
      { label: "1 – 2 dk", count: 0, color: "bg-amber-500" },
      { label: "2+ dk (Uzun Mesaj)", count: 0, color: "bg-rose-500" },
    ];
    filteredVmItems.forEach((r) => {
      const s = Number(r.duration_seconds) || 0;
      if (s <= 15) durBuckets[0].count += 1;
      else if (s <= 30) durBuckets[1].count += 1;
      else if (s <= 60) durBuckets[2].count += 1;
      else if (s <= 120) durBuckets[3].count += 1;
      else durBuckets[4].count += 1;
    });

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Sesli Mesaj Geri Dönüş Durumu"
          subtitle="Bırakılan sesli mesajların geri aranma ve bekleme oranları"
          badge={`Dönüş: %${cbRate}`}
          badgeTone="emerald"
          centerValue={`%${cbRate}`}
          centerLabel="Geri Dönüş"
          centerColorClass="text-emerald-600 dark:text-emerald-400"
          segments={[
            { label: "Geri Arandı", value: doneCount, color: "#10b981", dot: "bg-emerald-500" },
            { label: "Bekliyor", value: pendCount, color: "#f59e0b", dot: "bg-amber-500" },
          ]}
        />
        <VerticalBarTrendCard
          title="Günlük Sesli Mesaj Trendi"
          subtitle="Gün bazlı bırakılan sesli mesajlar (dönülen / bekleyen)"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-amber-500/85"
          legend={[
            { label: "Geri Arandı", dotClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
            { label: "Bekliyor", dotClass: "bg-amber-500", textClass: "text-amber-600 dark:text-amber-400" },
          ]}
          items={dailyVm}
          formatTooltip={(d) => `${d.label} — Toplam: ${d.total} (Dönülen: ${d.primary}, Bekleyen: ${d.secondary})`}
        />
        <HorizontalRankCard
          title="En Çok Mesaj Alan Posta Kutuları"
          subtitle="Dahili bazlı bırakılan mesaj ve geri dönüş durumu"
          primaryBarClass="bg-emerald-500"
          secondaryBarClass="bg-amber-500/85"
          items={[...filteredVmBoxes]
            .filter((b) => (Number(b.messages_count) || 0) > 0)
            .sort((a, b) => (Number(b.messages_count) || 0) - (Number(a.messages_count) || 0))
            .slice(0, 8)
            .map((b) => ({
              key: b.extension,
              label: `${b.full_name || "Dahili"} (${b.extension})`,
              value: Number(b.messages_count) || 0,
              primaryValue: Number(b.returned_count) || 0,
              valueText: `${b.messages_count || 0} mesaj`,
              subText: b.pending_count > 0 ? `(${b.pending_count} bekliyor)` : "(Tümü dönüldü)",
              subTextClass: b.pending_count > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400",
            }))}
        />
        <BucketDistributionCard
          title="Sesli Mesaj Süresi Dilimleri"
          subtitle="Bırakılan sesli mesajların uzunluk dağılımı"
          badge={`Ort: ${formatChartDuration(summary.avg_duration_sec || 0)}`}
          buckets={durBuckets}
          totalOverride={filteredVmItems.length}
        />
      </ReportChartGrid>
    );
  }

  // 6. KONFERANS ODASI KULLANIMI (conferences)
  if (reportType === "conferences") {
    const rooms = (data?.rooms || []).filter((r) => (matchSearch ? matchSearch(r, ["room_number", "name"]) : true));
    const sessions = (data?.sessions || []).filter((r) =>
      matchSearch ? matchSearch(r, ["room_number", "room_name", "participant_numbers"]) : true
    );

    if (rooms.length === 0 && sessions.length === 0) {
      return <ChartEmptyState />;
    }

    const activeRooms = [...rooms].sort((a, b) => (Number(b.total_minutes) || 0) - (Number(a.total_minutes) || 0));
    const dailyConf = buildDailySeries(sessions, (s) => s.start_time);

    const sizeBuckets = [
      { label: "2 Katılımcı", count: 0, color: "bg-sky-500" },
      { label: "3 – 4 Katılımcı", count: 0, color: "bg-indigo-500" },
      { label: "5 – 8 Katılımcı", count: 0, color: "bg-emerald-500" },
      { label: "9+ Katılımcı (Geniş Toplantı)", count: 0, color: "bg-violet-500" },
    ];
    sessions.forEach((s) => {
      const p = Number(s.participants_count) || 0;
      if (p <= 2) sizeBuckets[0].count += 1;
      else if (p <= 4) sizeBuckets[1].count += 1;
      else if (p <= 8) sizeBuckets[2].count += 1;
      else sizeBuckets[3].count += 1;
    });

    return (
      <ReportChartGrid embedded>
        <DonutChartCard
          title="Oda Bazlı Konferans Dakikası Payı"
          subtitle="Konferans odalarına göre toplam ses süresi dağılımı"
          badge={`${summary.total_conference_minutes || 0} dk`}
          centerValue={`${summary.total_conference_minutes || 0} dk`}
          centerLabel="Toplam Süre"
          valueSuffix=" dk"
          segments={activeRooms
            .filter((r) => (Number(r.total_minutes) || 0) > 0)
            .slice(0, 7)
            .map((r, i) => ({
              label: `[${r.room_number}] ${r.name}`,
              value: Number(r.total_minutes) || 0,
              color: DONUT_PALETTE[i % DONUT_PALETTE.length].color,
              dot: DONUT_PALETTE[i % DONUT_PALETTE.length].dot,
            }))}
        />
        <VerticalBarTrendCard
          title="Günlük Konferans Oturum Trendi"
          subtitle="Seçili aralıkta gün bazlı gerçekleşen toplantı sayısı"
          badge={`${sessions.length} Toplantı`}
          items={dailyConf}
          formatTooltip={(d) => `${d.label} — ${d.total} konferans toplantısı`}
        />
        <HorizontalRankCard
          title="En Aktif Konferans Odaları"
          subtitle="Toplantı adedi ve toplam katılımcı girişine göre sıralama"
          items={[...rooms]
            .sort((a, b) => (Number(b.sessions_count) || 0) - (Number(a.sessions_count) || 0))
            .slice(0, 8)
            .map((r) => ({
              key: r.room_number,
              label: `[${r.room_number}] ${r.name}`,
              value: Number(r.sessions_count) || 0,
              valueText: `${r.sessions_count || 0} toplantı`,
              subText: `(${r.participants_count || 0} katılımcı • ${r.total_minutes || 0} dk)`,
            }))}
        />
        <BucketDistributionCard
          title="Toplantı Katılımcı Büyüklüğü"
          subtitle="Konferans oturumlarının katılımcı sayısına göre dağılımı"
          badge={`Pik: ${summary.peak_participants || 0} kişi`}
          buckets={sizeBuckets}
          totalOverride={sessions.length}
        />
      </ReportChartGrid>
    );
  }

  return null;
}
