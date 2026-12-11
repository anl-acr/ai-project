import React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Network,
  PhoneCall,
  Server,
  ShieldAlert,
  Wifi,
} from "lucide-react";
import { useTheme } from "../../utils/theme";

const GRADE_STYLE = {
  excellent: {
    label: "Mükemmel",
    badge: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70",
    dot: "bg-emerald-500",
    card: "bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800",
  },
  good: {
    label: "İyi",
    badge: "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70",
    dot: "bg-sky-500",
    card: "bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800",
  },
  fair: {
    label: "Uyarı",
    badge: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70",
    dot: "bg-amber-500",
    card: "bg-amber-50/55 dark:bg-amber-950/25 border-amber-200/90 dark:border-amber-800/60",
  },
  poor: {
    label: "Kritik",
    badge: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70",
    dot: "bg-rose-500",
    card: "bg-rose-50/65 dark:bg-rose-950/30 border-rose-200/90 dark:border-rose-800/70",
  },
  unknown: {
    label: "Veri Yok",
    badge: "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700",
    dot: "bg-slate-400",
    card: "bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800/80",
  },
};

function fmt1(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0.0";
  return n.toFixed(1);
}

function fmtPct(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "%0";
  return `%${n.toFixed(n < 1 ? 2 : 1).replace(".", ",")}`;
}

export function QualityGradeBadge({ grade = "unknown", label, size = "sm" }) {
  const st = GRADE_STYLE[grade] || GRADE_STYLE.unknown;
  const pad = size === "xs" ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]";
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg border font-extrabold shrink-0 ${pad} ${st.badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
      <span>{label || st.label}</span>
    </span>
  );
}

function LegDetailBox({ leg, emptyTitle, emptySubtitle, compact = false }) {
  if (!leg) {
    return (
      <div className={`rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 ${compact ? "p-2.5" : "p-3"}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{emptyTitle}</p>
          <span className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">RTCP Kaydı Yok</span>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{emptySubtitle}</p>
      </div>
    );
  }

  const st = GRADE_STYLE[leg.quality_grade] || GRADE_STYLE.good;
  const isDegraded = leg.quality_grade === "fair" || leg.quality_grade === "poor";
  const hasTx = Number(leg.tx_jitter_ms || 0) > 0 || Number(leg.tx_packet_loss_pct || 0) > 0;
  const isTunnel = leg.connection_path === "tunnel";

  return (
    <div className={`rounded-xl border transition-colors ${st.card} ${compact ? "p-2.5" : "p-3"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`text-xs font-extrabold ${isDegraded ? "text-rose-700 dark:text-rose-300" : "text-slate-800 dark:text-slate-100"}`}>
              {leg.title}
            </span>
            {leg.interface && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[9px] font-mono font-bold text-slate-700 dark:text-slate-300">
                <Network size={9} />
                {leg.interface}
              </span>
            )}
            {leg.remote_ip && (
              <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">
                {leg.remote_ip}
              </span>
            )}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            {leg.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
            MOS {Number(leg.mos_score || 0).toFixed(2)}
          </span>
          <QualityGradeBadge grade={leg.quality_grade} label={leg.quality_label} size="xs" />
        </div>
      </div>

      {/* Metrics Row */}
      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-lg bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/80 px-2 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Jitter</p>
          <p className={`font-mono font-extrabold mt-0.5 ${Number(leg.rx_jitter_ms || 0) >= 30 || Number(leg.tx_jitter_ms || 0) >= 30 ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-200"}`}>
            {fmt1(leg.rx_jitter_ms)} ms <span className="text-[9px] font-normal text-slate-400">(gelen)</span>
          </p>
          {hasTx && (
            <p className={`font-mono text-[10px] font-bold ${Number(leg.tx_jitter_ms || 0) >= 30 ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-400"}`}>
              {fmt1(leg.tx_jitter_ms)} ms <span className="text-[9px] font-normal text-slate-400">(giden)</span>
            </p>
          )}
        </div>

        <div className="rounded-lg bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/80 px-2 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Kayıp</p>
          <p className={`font-mono font-extrabold mt-0.5 ${Number(leg.rx_packet_loss_pct || 0) >= 1 || Number(leg.tx_packet_loss_pct || 0) >= 1 ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-200"}`}>
            {fmtPct(leg.rx_packet_loss_pct)} <span className="text-[9px] font-normal text-slate-400">(gelen)</span>
          </p>
          {hasTx && (
            <p className={`font-mono text-[10px] font-bold ${Number(leg.tx_packet_loss_pct || 0) >= 1 ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-400"}`}>
              {fmtPct(leg.tx_packet_loss_pct)} <span className="text-[9px] font-normal text-slate-400">(giden)</span>
            </p>
          )}
        </div>

        <div className="rounded-lg bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/80 px-2 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Gecikme (RTT)</p>
          <p className={`font-mono font-extrabold mt-0.5 ${Number(leg.rtt_ms || 0) >= 250 ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-200"}`}>
            {fmt1(leg.rtt_ms)} ms
          </p>
          {leg.codec && (
            <p className="text-[9px] font-mono text-slate-400 truncate mt-0.5">{leg.codec}</p>
          )}
        </div>
      </div>

      {/* Tunnel vs User Leg Split (if Agent connected through WireGuard Tunnel) */}
      {isTunnel && leg.tunnel_jitter_ms != null && (
        <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-slate-400">
          <span>
            Santral ⇄ Tünel: <strong className="font-mono text-slate-800 dark:text-slate-200">±{fmt1(leg.tunnel_jitter_ms)} ms</strong>
            {leg.tunnel_rtt_ms != null ? ` (${fmt1(leg.tunnel_rtt_ms)} ms)` : ""}
          </span>
          <span>
            Kullanıcı ⇄ Tünel (Fark):{" "}
            <strong className={`font-mono ${Number(leg.user_leg_jitter_ms || 0) >= 25 ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-200"}`}>
              ±{fmt1(leg.user_leg_jitter_ms)} ms
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}

export default function DualLegCallQualityCard({
  qualityData,
  loading = false,
  compact = false,
  showPathDiagram = true,
}) {
  const { text, lightBg, borderLight } = useTheme();

  if (loading) {
    return (
      <div className="p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 animate-pulse flex items-center gap-2.5 text-xs text-slate-400">
        <Activity size={14} className="animate-spin" />
        <span>Çift bacaklı ses kalitesi & ağ yolu analiz ediliyor...</span>
      </div>
    );
  }

  if (!qualityData || !qualityData.has_quality_data) {
    if (compact) {
      return (
        <p className="text-[10px] text-slate-400 dark:text-slate-500 italic py-1">
          Bu çağrı için henüz RTCP / WebRTC kalite kaydı yok.
        </p>
      );
    }
    return (
      <div className="p-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity size={14} className="text-slate-400 shrink-0" />
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Bu çağrı için RTCP / WebRTC ses kalitesi kaydı bulunamadı (cevaplanmamış veya eski çağrı).
          </p>
        </div>
      </div>
    );
  }

  const trunkLeg = qualityData.trunk_leg || null;
  const agentLeg = qualityData.agent_leg || null;
  const overallGrade = qualityData.overall_grade || "good";
  const hasIssue = overallGrade === "fair" || overallGrade === "poor";

  const trunkDot = (GRADE_STYLE[trunkLeg?.quality_grade] || GRADE_STYLE.unknown).dot;
  const agentDot = (GRADE_STYLE[agentLeg?.quality_grade] || GRADE_STYLE.unknown).dot;

  return (
    <div className={compact ? "space-y-2" : "p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5"}>
      {!compact && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-xl flex items-center justify-center border ${lightBg} ${text} ${borderLight}`}>
              <Activity size={14} />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                Çift Bacaklı Ses Kalitesi & Ağ Arayüzü Teşhisi
              </h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Dış Hat (Operatör) ⇄ Santral ⇄ Agent Hattı RTP/RTCP Analizi
              </p>
            </div>
          </div>
          <QualityGradeBadge grade={overallGrade} label={qualityData.overall_label} />
        </div>
      )}

      {/* End-to-End Interface Path Visual Bar */}
      {showPathDiagram && (trunkLeg || agentLeg) && (
        <div className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-1.5 text-[10px] overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <PhoneCall size={11} className="text-slate-400" />
            <span className="font-bold text-slate-700 dark:text-slate-200">Operatör</span>
          </div>
          <div className="flex items-center gap-1 flex-1 justify-center min-w-[70px]">
            <span className={`w-2 h-2 rounded-full ${trunkDot} shrink-0`} />
            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate max-w-[115px]">
              {trunkLeg?.interface || "—"}
            </span>
          </div>
          <div className={`px-2 py-0.5 rounded-lg border font-extrabold shrink-0 flex items-center gap-1 ${lightBg} ${text} ${borderLight}`}>
            <Server size={10} />
            <span>Santral</span>
          </div>
          <div className="flex items-center gap-1 flex-1 justify-center min-w-[70px]">
            <span className={`w-2 h-2 rounded-full ${agentDot} shrink-0`} />
            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate max-w-[115px]">
              {agentLeg?.interface || "—"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Wifi size={11} className="text-slate-400" />
            <span className="font-bold text-slate-700 dark:text-slate-200">Agent</span>
          </div>
        </div>
      )}

      {/* Root-Cause Verdict Line */}
      {qualityData.diagnosis_summary && (
        <div
          className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold flex items-start gap-2 ${
            hasIssue
              ? "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200"
              : "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200"
          }`}
        >
          {hasIssue ? (
            overallGrade === "poor" ? (
              <ShieldAlert size={14} className="text-rose-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
            )
          ) : (
            <CheckCircle2 size={14} className="text-emerald-500 shrink-0 mt-0.5" />
          )}
          <span className="leading-snug">{qualityData.diagnosis_summary}</span>
        </div>
      )}

      {/* Dual-Leg Cards: 1) Dış Hat (Müşteri)  2) Agent Hattı */}
      <div className="space-y-2">
        <LegDetailBox
          leg={trunkLeg}
          compact={compact}
          emptyTitle="Dış Hat (Müşteri)"
          emptySubtitle="PBX ile operatör arası RTP kaydı yok (dahili görüşme veya kısa çağrı)."
        />
        <LegDetailBox
          leg={agentLeg}
          compact={compact}
          emptyTitle="Agent Hattı"
          emptySubtitle="Santral ile agent telefonu arası RTP kaydı henüz oluşmadı."
        />
      </div>
    </div>
  );
}
