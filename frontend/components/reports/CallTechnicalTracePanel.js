import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Clipboard,
  Check,
  Download,
  Archive,
  Terminal,
  Network,
  Search,
  RefreshCw,
  FileText,
  ChevronRight,
  ChevronLeft,
  Clock,
  Maximize2,
  Minimize2,
  X,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Info
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import * as XLSX from "../../utils/excelHelper";

/**
 * Clean second-by-second Call Chronology Table (`Tarih | İşlem | Bilgi`)
 * rendered inside the CDR Detail Modal -> "Arama Akışı" tab (Liste / İkisi Birlikte modes).
 */
export function CallChronologyTable({
  chronology = [],
  fallbackSteps = [],
  callId = "",
  customerNumber = "",
  loading = false
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() => {
    if (Array.isArray(chronology) && chronology.length > 0) {
      return chronology;
    }
    return (fallbackSteps || []).map((st) => ({
      time: st.time || "—",
      action: [st.title, st.description].filter(Boolean).join(" — "),
      info: "",
      category: "system"
    }));
  }, [chronology, fallbackSteps]);

  const handleCopy = () => {
    if (!rows.length) return;
    const textLines = [
      "Tarih\tİşlem\tBilgi",
      ...rows.map((r) => `${r.time || ""}\t${r.action || ""}\t${r.info || ""}`)
    ].join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(textLines).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }).catch(() => {});
    }
  };

  const handleExportExcel = () => {
    if (!rows.length) return;
    const sheetRows = rows.map((r, idx) => ({
      "Sıra": idx + 1,
      "Tarih": r.time || "",
      "İşlem": r.action || "",
      "Bilgi": r.info || ""
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), "Cagri_Kronolojisi");
    const safeNum = String(customerNumber || "cagri").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20) || "cagri";
    const safeId = String(callId || "").slice(0, 8) || "akis";
    XLSX.writeFile(wb, `Cagri_Akisi_${safeNum}_${safeId}.xlsx`);
  };

  const categoryDotClass = (cat) => {
    switch (cat) {
      case "start":
        return "bg-sky-500";
      case "dtmf":
        return "bg-amber-500";
      case "ivr":
        return "bg-indigo-500";
      case "queue":
        return "bg-violet-500";
      case "ring":
        return "bg-orange-400";
      case "answer":
        return "bg-emerald-500";
      case "ai":
        return "bg-fuchsia-500";
      case "transfer":
        return "bg-cyan-500";
      case "end":
        return "bg-slate-400";
      default:
        return "bg-slate-400";
    }
  };

  return (
    <div className="shrink-0 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Clock size={13} className={text} />
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Çağrı Yolculuğu (Adım Adım Kronoloji)
          </span>
          <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold ${lightBg} ${text}`}>
            {rows.length} adım
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!rows.length}
            title="Kronolojiyi panoya kopyala"
            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
          >
            {copied ? <Check size={11} className="text-emerald-500" /> : <Clipboard size={11} />}
            <span>{copied ? "Kopyalandı" : "Kopyala"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!rows.length}
            title="Excel olarak indir"
            className={`px-2 py-1 rounded-lg border ${borderLight} ${lightBg} ${text} text-[10px] font-bold hover:opacity-90 flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40`}
          >
            <Download size={11} />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div className="p-6 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <RefreshCw size={13} className="animate-spin" />
          <span>Çağrı kronolojisi hazırlanıyor...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="p-6 text-center text-xs font-semibold text-slate-400">
          Bu çağrı için adım kaydı bulunamadı.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
                <th className="py-2 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap w-[148px]">
                  Tarih
                </th>
                <th className="py-2 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  İşlem
                </th>
                <th className="py-2 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right whitespace-nowrap w-[110px]">
                  Bilgi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {rows.map((row, idx) => (
                <tr
                  key={idx}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2 px-3 text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap align-top">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${categoryDotClass(row.category)}`} />
                      <span>{row.time || "—"}</span>
                    </span>
                  </td>
                  <td className="py-2 px-3 text-[11px] font-semibold text-slate-800 dark:text-slate-200 leading-snug align-top">
                    {row.action || "—"}
                  </td>
                  <td className="py-2 px-3 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 text-right whitespace-nowrap align-top">
                    {row.info ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px]">
                        {row.info}
                      </span>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-700">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * CDR Detail Modal -> 4th Tab: "Teknik İz (SIP & Asterisk)"
 * Displays archived SIP signaling ladder (INVITE -> 180 -> 200 OK -> BYE), raw SIP header inspector,
 * one-click Wireshark/sngrep .pcap download, and searchable Asterisk / Dialplan call logs.
 */
export default function CallTechnicalTracePanel({
  traceData = null,
  loading = false,
  callId = "",
  backendHost = "localhost:8000"
}) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const [selectedPacketIdx, setSelectedPacketIdx] = useState(null);
  const [logSearch, setLogSearch] = useState("");
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [copiedRawSip, setCopiedRawSip] = useState(false);
  const [downloadingPcap, setDownloadingPcap] = useState(false);
  const [downloadingBundle, setDownloadingBundle] = useState(false);
  const [isLogFullscreen, setIsLogFullscreen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState("diagnostics"); // "diagnostics" | "sip" | "core_log"
  const [aiDiagState, setAiDiagState] = useState(null);
  const [aiDiagLoading, setAiDiagLoading] = useState(false);
  const [aiDiagError, setAiDiagError] = useState("");
  const [copiedDiag, setCopiedDiag] = useState(false);
  const [copiedReply, setCopiedReply] = useState(false);

  useEffect(() => {
    setAiDiagState(traceData?.ai_diagnosis || null);
    setAiDiagError("");
    setAiDiagLoading(false);
  }, [callId, traceData?.ai_diagnosis]);

  useEffect(() => {
    setActiveSubTab("diagnostics");
    setSelectedPacketIdx(null);
  }, [callId]);

  const diagnostics = traceData?.diagnostics || null;
  const activeAiDiag = aiDiagState || traceData?.ai_diagnosis || null;

  const handleRunAiDiagnosis = async (force = false) => {
    if (!callId || aiDiagLoading) return;
    setAiDiagLoading(true);
    setAiDiagError("");
    try {
      const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
      const tid = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const token = typeof window !== "undefined" ? (localStorage.getItem("aida_token") || sessionStorage.getItem("aida_token") || localStorage.getItem("token") || "") : "";
      const res = await fetch(
        `${proto}//${backendHost}/api/calls/${encodeURIComponent(callId)}/technical-trace/ai-diagnose${force ? "?force=true" : ""}`,
        {
          method: "POST",
          headers: {
            "X-Tenant-ID": tid,
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        }
      );
      if (!res.ok) throw new Error("AI teşhis servisi yanıt vermedi.");
      const data = await res.json();
      if (data?.ai_diagnosis) {
        setAiDiagState(data.ai_diagnosis);
      }
    } catch (err) {
      setAiDiagError(err?.message || "Analiz sırasında hata oluştu.");
    } finally {
      setAiDiagLoading(false);
    }
  };

  const handleCopyDiagnosisReport = () => {
    const src = activeAiDiag || diagnostics;
    if (!src) return;
    const lines = [
      `Çağrı Kök Neden Teşhisi (Call ID: ${callId || "-"})`,
      `Durum / Kök Neden: ${activeAiDiag ? activeAiDiag.root_cause : diagnostics?.title}`,
      `Sorumlu Taraf: ${src.responsible_party || "-"}`,
      `Özet: ${src.summary || "-"}`,
    ];
    const steps = activeAiDiag?.solution_steps || diagnostics?.recommended_actions || [];
    if (steps.length > 0) {
      lines.push("Önerilen Adımlar:");
      steps.forEach((st, i) => lines.push(`  ${i + 1}. ${st}`));
    }
    if (activeAiDiag?.customer_reply_draft) {
      lines.push("", `Müşteri / Ticket Açıklaması: ${activeAiDiag.customer_reply_draft}`);
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(lines.join("\n")).then(() => {
        setCopiedDiag(true);
        setTimeout(() => setCopiedDiag(false), 1800);
      }).catch(() => {});
    }
  };

  const getDiagTheme = (sev) => {
    switch (sev) {
      case "error":
        return {
          wrap: "border-rose-200/90 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20",
          badge: "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70",
          Icon: ShieldAlert,
          iconCls: "text-rose-600 dark:text-rose-400",
          label: "Hata Tespit Edildi"
        };
      case "warning":
        return {
          wrap: "border-amber-200/90 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20",
          badge: "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70",
          Icon: AlertTriangle,
          iconCls: "text-amber-600 dark:text-amber-400",
          label: "Uyarı / İnceleme"
        };
      case "ok":
        return {
          wrap: "border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/35 dark:bg-emerald-950/20",
          badge: "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70",
          Icon: CheckCircle2,
          iconCls: "text-emerald-600 dark:text-emerald-400",
          label: "Sorunsuz"
        };
      default:
        return {
          wrap: "border-sky-200/90 dark:border-sky-900/70 bg-sky-50/35 dark:bg-sky-950/20",
          badge: "bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70",
          Icon: Info,
          iconCls: "text-sky-600 dark:text-sky-400",
          label: "Bilgi"
        };
    }
  };

  useEffect(() => {
    if (!isLogFullscreen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setIsLogFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLogFullscreen]);

  // Real Asterisk CLI colorizer: [exten@ctx:prio] & Dialplan Apps in purple/magenta,
  // channels in cyan, string args in amber, timestamps in slate, WARNING/ERROR in amber/rose.
  const renderAsteriskLine = (rawLine) => {
    const s = String(rawLine || "");
    const low = s.toLowerCase();
    if (low.includes("error[") || low.includes("] error")) {
      return <span className="text-rose-400">{s}</span>;
    }
    if (low.includes("warning[") || low.includes("] warning")) {
      return <span className="text-amber-300">{s}</span>;
    }

    // Match Asterisk Executing line (both `pbx.c: Executing [...]` and `    -- Executing [...]`)
    const execM = s.match(
      /^((?:\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\]\s+)?(?:(?:VERBOSE|NOTICE)\[\d+\](?:\[C-[0-9a-fA-F]+\])?:\s+\S+:\s+)?(?:\s*--\s*)?)(Executing\s+)(\[[^\]]+\])(\s+)([A-Za-z0-9_]+)(\()("[^"]+")(,\s*)(.*)(\)\s+in new stack.*)$/
    );
    if (execM) {
      return (
        <>
          <span className="text-slate-500">{execM[1]}</span>
          <span className="text-slate-300">{execM[2]}</span>
          <span className="text-fuchsia-400 font-semibold">{execM[3]}</span>
          <span>{execM[4]}</span>
          <span className="text-purple-400 font-bold">{execM[5]}</span>
          <span className="text-slate-400">{execM[6]}</span>
          <span className="text-cyan-300">{execM[7]}</span>
          <span className="text-slate-400">{execM[8]}</span>
          <span className="text-amber-200">{execM[9]}</span>
          <span className="text-slate-400">{execM[10]}</span>
        </>
      );
    }

    // Match Goto / MixMonitor / Bridge / Strict RTP / Channel status lines with inline token highlights
    const parts = [];
    const tokenRe = /(\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\]|(?:VERBOSE|NOTICE)\[\d+\](?:\[C-[0-9a-fA-F]+\])?:|(?:\[[^\]]+@[^\]]+\])|(?:PJSIP|SIP|Local)\/[^\s",'()<>]+|basic-bridge\s+<[^>]+>|Goto\s+\([^)]+\)|(?:Begin|End)\s+MixMonitor\s+Recording|Strict RTP[^\n]*)/g;
    let lastIdx = 0;
    let m;
    let keyIdx = 0;
    while ((m = tokenRe.exec(s)) !== null) {
      if (m.index > lastIdx) {
        parts.push(<span key={keyIdx++} className="text-slate-300">{s.slice(lastIdx, m.index)}</span>);
      }
      const tok = m[0];
      let cls = "text-slate-300";
      if (/^\[\d{4}-/.test(tok)) cls = "text-slate-500";
      else if (/^(?:VERBOSE|NOTICE)\[/.test(tok)) cls = "text-emerald-400/75";
      else if (tok.startsWith("[") && tok.includes("@")) cls = "text-fuchsia-400 font-semibold";
      else if (/^(?:PJSIP|SIP|Local)\//.test(tok)) cls = "text-cyan-300";
      else if (tok.startsWith("Goto ")) cls = "text-purple-400 font-semibold";
      else if (tok.startsWith("basic-bridge")) cls = "text-fuchsia-300";
      else if (tok.includes("MixMonitor")) cls = "text-emerald-300 font-semibold";
      else if (tok.startsWith("Strict RTP")) cls = "text-purple-300";
      parts.push(<span key={keyIdx++} className={cls}>{tok}</span>);
      lastIdx = m.index + tok.length;
    }
    if (lastIdx < s.length) {
      parts.push(<span key={keyIdx++} className="text-slate-300">{s.slice(lastIdx)}</span>);
    }
    return parts.length > 0 ? parts : <span className="text-slate-300">{s}</span>;
  };

  const sipPackets = Array.isArray(traceData?.sip_packets) ? traceData.sip_packets : [];
  const sipNodes = useMemo(() => {
    if (Array.isArray(traceData?.sip_nodes) && traceData.sip_nodes.length > 0) {
      return traceData.sip_nodes.slice(0, 4);
    }
    const found = [];
    for (const pkt of sipPackets) {
      for (const ip of [pkt.src_ip, pkt.dst_ip]) {
        if (ip && !found.includes(ip)) found.push(ip);
      }
      if (found.length >= 4) break;
    }
    return found;
  }, [traceData, sipPackets]);

  const asteriskLogs = Array.isArray(traceData?.asterisk_logs) ? traceData.asterisk_logs : [];
  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return asteriskLogs;
    return asteriskLogs.filter((ln) => String(ln || "").toLowerCase().includes(q));
  }, [asteriskLogs, logSearch]);

  const activePacket =
    selectedPacketIdx !== null && sipPackets[selectedPacketIdx]
      ? sipPackets[selectedPacketIdx]
      : null;

  const formatBytes = (b) => {
    const n = Number(b || 0);
    if (!n) return "0 B";
    if (n < 1024) return `${n} B`;
    return `${(n / 1024).toFixed(1)} KB`;
  };

  const getSipLabel = (pkt) => {
    const rawFirst = String(pkt?.raw || pkt?.raw_text || "").split(/\r?\n/)[0]?.trim() || "";
    const respM = rawFirst.match(/^SIP\/2\.0\s+(\d{3}\s+.+)$/i);
    if (respM) return respM[1].trim();
    const reqM = rawFirst.match(/^([A-Z]+)\s+sip:/i);
    if (reqM) return reqM[1].toUpperCase();
    if (pkt?.is_response && pkt?.status_code) {
      return `${pkt.status_code} ${pkt.status_text || ""}`.trim();
    }
    return String(pkt?.method || pkt?.status_text || "SIP").trim();
  };

  const getSipBadgeStyle = (pkt) => {
    const lbl = getSipLabel(pkt).toUpperCase();
    const code = parseInt(pkt?.status_code || (lbl.match(/^(\d{3})\b/)?.[1] || 0), 10);
    if (code >= 400 || lbl.startsWith("4") || lbl.startsWith("5") || lbl.startsWith("6")) {
      return "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/70";
    }
    if ((code >= 200 && code < 300) || lbl.startsWith("200")) {
      return "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/70";
    }
    if ((code >= 100 && code < 200) || lbl.startsWith("100") || lbl.startsWith("180") || lbl.startsWith("183")) {
      return "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/70";
    }
    return `${lightBg} ${text} ${borderLight}`;
  };

  const formatEndpoint = (ip, port) => {
    const ipStr = String(ip || "").trim();
    if (!ipStr) return "-";
    if (ipStr.includes(":")) return ipStr;
    return port ? `${ipStr}:${port}` : ipStr;
  };

  const handleDownloadPcap = async () => {
    if (!callId || downloadingPcap) return;
    setDownloadingPcap(true);
    try {
      const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
      const tid = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const token = typeof window !== "undefined" ? (localStorage.getItem("aida_token") || sessionStorage.getItem("aida_token") || localStorage.getItem("token") || "") : "";
      const res = await fetch(`${proto}//${backendHost}/api/calls/${encodeURIComponent(callId)}/technical-trace/pcap`, {
        headers: {
          "X-Tenant-ID": tid,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) throw new Error("PCAP oluşturulamadı");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nornia_sip_${String(callId).slice(0, 12)}.pcap`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error("PCAP download error:", e);
    } finally {
      setDownloadingPcap(false);
    }
  };

  const handleDownloadSupportBundle = async () => {
    if (!callId || downloadingBundle) return;
    setDownloadingBundle(true);
    try {
      const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
      const tid = typeof window !== "undefined" ? (localStorage.getItem("active_tenant_id") || "tenant-default") : "tenant-default";
      const token = typeof window !== "undefined" ? (localStorage.getItem("nornia_auth_token") || sessionStorage.getItem("nornia_auth_token") || localStorage.getItem("aida_token") || sessionStorage.getItem("aida_token") || localStorage.getItem("token") || "") : "";
      const res = await fetch(`${proto}//${backendHost}/api/calls/${encodeURIComponent(callId)}/technical-trace/support-bundle`, {
        headers: {
          "X-Tenant-ID": tid,
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) throw new Error("Destek paketi oluşturulamadı");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nornia_destek_${String(callId).slice(0, 12)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Support bundle download error:", e);
    } finally {
      setDownloadingBundle(false);
    }
  };

  const handleCopyLogs = () => {
    if (!filteredLogs.length) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(filteredLogs.join("\n")).then(() => {
        setCopiedLogs(true);
        setTimeout(() => setCopiedLogs(false), 1800);
      }).catch(() => {});
    }
  };

  const handleDownloadLogs = () => {
    if (!filteredLogs.length) return;
    const blob = new Blob([filteredLogs.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nornia_asterisk_${String(callId || "call").slice(0, 12)}.log`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  if (loading && !traceData) {
    return (
      <div className="p-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
        <RefreshCw size={14} className="animate-spin" />
        <span>SIP sinyalizasyon akışı ve Asterisk logları yükleniyor...</span>
      </div>
    );
  }

  const diagDotCls =
    diagnostics?.severity === "error"
      ? "bg-rose-500"
      : diagnostics?.severity === "warning"
      ? "bg-amber-500"
      : diagnostics?.severity === "ok"
      ? "bg-emerald-500"
      : "bg-sky-500";

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top 3 Sub-Tabs for Teknik İz */}
      <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-4 pt-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab("diagnostics")}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === "diagnostics"
                ? `${border} ${text} bg-white dark:bg-slate-900`
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Sparkles size={13} />
            <span>Otomatik Sorun Tespit Sistemi</span>
            {diagnostics && (
              <span className={`w-2 h-2 rounded-full ${diagDotCls} shrink-0`} title={diagnostics.title} />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("sip")}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === "sip"
                ? `${border} ${text} bg-white dark:bg-slate-900`
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Network size={13} />
            <span>SIP Sinyalleşmesi</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-mono ${activeSubTab === "sip" ? `${lightBg} ${text}` : "bg-slate-200/70 dark:bg-slate-800 text-slate-500"}`}>
              {sipPackets.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("core_log")}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === "core_log"
                ? `${border} ${text} bg-white dark:bg-slate-900`
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Terminal size={13} />
            <span>Core Logu</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-mono ${activeSubTab === "core_log" ? `${lightBg} ${text}` : "bg-slate-200/70 dark:bg-slate-800 text-slate-500"}`}>
              {asteriskLogs.length}
            </span>
          </button>
        </div>

        {/* Compact UID + Arşiv + [↓ pcap] on right of sub-tab bar */}
        <div className="flex items-center gap-2 pb-1.5 shrink-0">
          {Number(traceData?.stored_bytes || 0) > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300" title="Sıkıştırılmış (gzip) arşiv boyutu — RTP hariç">
              {formatBytes(traceData.stored_bytes)}
            </span>
          )}
          {traceData?.asterisk_uniqueid && (
            <span className="hidden sm:inline font-mono text-[10px] text-slate-400">
              UID: {traceData.asterisk_uniqueid}
            </span>
          )}
          <button
            type="button"
            onClick={handleDownloadSupportBundle}
            disabled={!callId || downloadingBundle}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight} hover:opacity-90 shadow-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
            title="Otomatik sorun analizi, Asterisk Core logu, SIP .pcap ve maskeli NAT/Trunk özetini tek .zip destek paketi olarak indir"
          >
            <Archive size={12} />
            <span>{downloadingBundle ? "..." : "Destek Paketi (.zip)"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPcap}
            disabled={!traceData?.has_pcap || downloadingPcap}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white ${bg} ${hover} shadow-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
            title="SIP sinyalizasyon paketlerini .pcap (Wireshark / sngrep) olarak indir"
          >
            <Download size={12} />
            <span>{downloadingPcap ? "..." : "pcap"}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tab Body: diagnostics scrolls naturally; sip & core_log stretch full-height with zero bottom gap */}
      <div className={activeSubTab === "diagnostics" ? "flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4" : "flex-1 min-h-0 p-4 flex flex-col overflow-hidden"}>

      {/* SUB-TAB 1: OTOMATİK SORUN TESPİT SİSTEMİ */}
      {activeSubTab === "diagnostics" && diagnostics && (() => {
        const dt = getDiagTheme(diagnostics.severity);
        const StatusIcon = dt.Icon;
        return (
          <div className={`shrink-0 rounded-2xl border overflow-hidden ${dt.wrap}`}>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap border-b border-slate-200/60 dark:border-slate-800/70">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <StatusIcon size={15} className={`${dt.iconCls} shrink-0`} />
                <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                  {diagnostics.title}
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold ${dt.badge}`}>
                  {dt.label}
                </span>
                {diagnostics.responsible_party && (
                  <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700 text-[9.5px] font-bold text-slate-600 dark:text-slate-300">
                    Sorumlu: {diagnostics.responsible_party}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyDiagnosisReport}
                  title={copiedDiag ? "Teşhis Kopyalandı" : "Teşhis Raporunu Kopyala"}
                  className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-all"
                >
                  {copiedDiag ? <Check size={12} className="text-emerald-500" /> : <Clipboard size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => handleRunAiDiagnosis(Boolean(activeAiDiag))}
                  disabled={aiDiagLoading}
                  className={`h-7 px-2.5 rounded-lg text-[10.5px] font-extrabold text-white ${bg} ${hover} shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all`}
                  title="SIP paketleri ve Asterisk loglarını yapay zekâya detaylı analiz ettir"
                >
                  {aiDiagLoading ? <RefreshCw size={11} className="animate-spin" /> : <Sparkles size={11} />}
                  <span>{aiDiagLoading ? "Analiz Ediliyor..." : activeAiDiag ? "AI Yenile" : "AI ile Derin Analiz Et"}</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2.5 bg-white/70 dark:bg-slate-900/60">
              <p className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                {diagnostics.summary}
              </p>

              {Array.isArray(diagnostics.findings) && diagnostics.findings.length > 0 && (
                <div className="space-y-1.5">
                  {diagnostics.findings.map((f, fIdx) => {
                    const fTheme = getDiagTheme(f.severity);
                    return (
                      <div
                        key={fIdx}
                        className="p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-extrabold ${fTheme.badge}`}>
                              {f.code}
                            </span>
                            <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                              {f.title}
                            </span>
                          </div>
                          <span className="text-[9.5px] font-bold text-slate-400">
                            {f.responsible_party}
                          </span>
                        </div>
                        <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
                          {f.detail}
                        </p>
                        {f.action && (
                          <p className={`text-[10.5px] font-bold ${text}`}>
                            Öneri: {f.action}
                          </p>
                        )}
                        {f.evidence && (
                          <div className="font-mono text-[9.5px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded-lg truncate" title={f.evidence}>
                            Kanıt: {f.evidence}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {(!diagnostics.findings || diagnostics.findings.length === 0) &&
                Array.isArray(diagnostics.recommended_actions) &&
                diagnostics.recommended_actions.length > 0 && (
                <div className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                  {diagnostics.recommended_actions[0]}
                </div>
              )}

              {aiDiagError && (
                <div className="p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-[10.5px] font-bold text-rose-600 dark:text-rose-400">
                  {aiDiagError}
                </div>
              )}

              {/* Layer 2: Cached AI Deep Diagnosis Result */}
              {activeAiDiag && (
                <div className={`mt-2 p-3.5 rounded-xl border ${borderLight} ${lightBg} space-y-2.5`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <Sparkles size={13} className={text} />
                      <span className={`text-[11px] font-extrabold uppercase tracking-wider ${text}`}>
                        AI Derin Kök Neden Raporu
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 text-[9.5px] font-bold text-slate-600 dark:text-slate-300">
                        Sorumlu: {activeAiDiag.responsible_party}
                      </span>
                    </div>
                    {activeAiDiag.analyzed_at && (
                      <span className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400">
                        {activeAiDiag.analyzed_at}
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800 space-y-2">
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Ne Oldu?</div>
                      <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 mt-0.5 leading-relaxed">
                        {activeAiDiag.summary}
                      </p>
                    </div>

                    {activeAiDiag.root_cause && (
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Kesin Kök Neden</div>
                        <p className="text-[11px] font-extrabold text-slate-800 dark:text-white mt-0.5">
                          {activeAiDiag.root_cause}
                        </p>
                      </div>
                    )}

                    {Array.isArray(activeAiDiag.solution_steps) && activeAiDiag.solution_steps.length > 0 && (
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Çözüm Adımları</div>
                        <ol className="list-decimal list-inside space-y-0.5 mt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {activeAiDiag.solution_steps.map((st, sIdx) => (
                            <li key={sIdx}>{st}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {Array.isArray(activeAiDiag.evidence) && activeAiDiag.evidence.length > 0 && (
                      <div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Teknik Kanıtlar</div>
                        <div className="mt-1 space-y-1">
                          {activeAiDiag.evidence.map((ev, eIdx) => (
                            <div key={eIdx} className="font-mono text-[9.5px] text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-900 px-2 py-1 rounded-lg break-all">
                              {ev}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeAiDiag.customer_reply_draft && (
                      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            Müşteri / Ticket Cevap Taslağı
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (typeof navigator !== "undefined" && navigator.clipboard) {
                                navigator.clipboard.writeText(activeAiDiag.customer_reply_draft).then(() => {
                                  setCopiedReply(true);
                                  setTimeout(() => setCopiedReply(false), 1600);
                                }).catch(() => {});
                              }
                            }}
                            title="Cevap taslağını kopyala"
                            className="h-6 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
                          >
                            {copiedReply ? <Check size={10} className="text-emerald-500" /> : <Clipboard size={10} />}
                            <span>{copiedReply ? "Kopyalandı" : "Kopyala"}</span>
                          </button>
                        </div>
                        <p className="text-[11px] italic font-medium text-slate-600 dark:text-slate-300 mt-1">
                          &ldquo;{activeAiDiag.customer_reply_draft}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* SUB-TAB 2: SIP SİNYALLEŞMESİ (INVITE / 180 / 200 OK / ACK / BYE) */}
      {activeSubTab === "sip" && (
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 shrink-0">
            <Network size={13} className={text} />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              SIP Sinyalizasyon Akışı (RTP Hariç)
            </span>
          </div>
          {sipNodes.length > 0 && (
            <span className="text-[10px] font-mono text-slate-400 truncate max-w-[360px]" title={sipNodes.join(" ↔ ")}>
              {sipNodes.join(" ↔ ")}
            </span>
          )}
        </div>

        {sipPackets.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-xs font-semibold text-slate-400">
            Bu çağrı için arşivlenmiş SIP sinyalizasyon paketi bulunamadı (eski çağrı veya yerel kanal olabilir).
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-x-auto">
            {/* Fixed-column header so IPs never shift horizontally */}
            <div className="shrink-0 min-w-[580px] grid grid-cols-[76px_minmax(0,1fr)_168px_minmax(0,1fr)_46px] items-center gap-2 px-3.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
              <span>Saat</span>
              <span className="text-right">Kaynak</span>
              <span className="text-center">Sinyal</span>
              <span className="text-left">Hedef</span>
              <span className="text-right">Proto</span>
            </div>
            <div className="flex-1 min-h-0 min-w-[580px] divide-y divide-slate-100 dark:divide-slate-800/70 overflow-y-auto">
              {sipPackets.map((pkt, idx) => {
                const isSelected = selectedPacketIdx === idx;
                const srcDisp = formatEndpoint(pkt.src_ip, pkt.src_port);
                const dstDisp = formatEndpoint(pkt.dst_ip, pkt.dst_port);
                const label = getSipLabel(pkt);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedPacketIdx(isSelected ? null : idx)}
                    className={`w-full grid grid-cols-[76px_minmax(0,1fr)_168px_minmax(0,1fr)_46px] items-center gap-2 px-3.5 py-2 text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? `${lightBg}`
                        : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <span className="font-mono text-[10px] text-slate-400 text-left tabular-nums truncate">
                      {pkt.timestamp || `#${idx + 1}`}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-600 dark:text-slate-300 text-right tabular-nums truncate" title={srcDisp}>
                      {srcDisp}
                    </span>
                    <span className="flex items-center justify-center gap-1 min-w-0">
                      <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-extrabold truncate max-w-[144px] ${getSipBadgeStyle(pkt)}`} title={label}>
                        {label}
                      </span>
                      <ChevronRight size={12} className="text-slate-400 shrink-0" />
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-600 dark:text-slate-300 text-left tabular-nums truncate" title={dstDisp}>
                      {dstDisp}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[9px] font-bold text-slate-500 text-center justify-self-end">
                      {pkt.protocol || "UDP"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Raw SIP Packet Header / SDP Inspector */}
        {activePacket && (
          <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Ham SIP Başlık &amp; SDP — Paket #{selectedPacketIdx + 1} ({activePacket.src_ip}:{activePacket.src_port} → {activePacket.dst_ip}:{activePacket.dst_port})
              </span>
              <button
                type="button"
                onClick={() => {
                  const rawTxt = String(activePacket.raw || activePacket.raw_text || "");
                  if (rawTxt && typeof navigator !== "undefined" && navigator.clipboard) {
                    navigator.clipboard.writeText(rawTxt).then(() => {
                      setCopiedRawSip(true);
                      setTimeout(() => setCopiedRawSip(false), 1600);
                    }).catch(() => {});
                  }
                }}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                {copiedRawSip ? <Check size={11} className="text-emerald-400" /> : <Clipboard size={11} />}
                <span>{copiedRawSip ? "Kopyalandı" : "Kopyala"}</span>
              </button>
            </div>
            <pre className="text-[10.5px] font-mono leading-relaxed text-emerald-300/95 whitespace-pre-wrap break-all max-h-[220px] overflow-y-auto">
              {activePacket.raw || activePacket.raw_text || "Ham paket gövdesi bulunamadı."}
            </pre>
          </div>
        )}
      </div>
      )}

      {/* SUB-TAB 3: CORE LOGU (ASTERISK -RVVVV) */}
      {activeSubTab === "core_log" && (
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal size={13} className={text} />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Asterisk &amp; Santral Olay Logu
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              ({filteredLogs.length}/{asteriskLogs.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Log içinde ara..."
                className="pl-6 pr-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none w-[140px]"
              />
            </div>
            <button
              type="button"
              onClick={handleCopyLogs}
              disabled={!filteredLogs.length}
              title={copiedLogs ? "Kopyalandı" : "Asterisk Loglarını Kopyala"}
              className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer disabled:opacity-40 transition-all"
            >
              {copiedLogs ? <Check size={12} className="text-emerald-500" /> : <Clipboard size={12} />}
            </button>
            <button
              type="button"
              onClick={handleDownloadLogs}
              disabled={!filteredLogs.length}
              title="Asterisk Logunu .log Olarak İndir"
              className={`h-7 px-2 rounded-lg border ${borderLight} ${lightBg} ${text} text-[10px] font-bold hover:opacity-90 flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-all`}
            >
              <FileText size={11} />
              <span>.log</span>
            </button>
            <button
              type="button"
              onClick={() => setIsLogFullscreen(true)}
              disabled={!asteriskLogs.length}
              title="Asterisk Logunu Tam Ekran İncele"
              className={`h-7 w-7 rounded-lg text-white ${bg} ${hover} flex items-center justify-center cursor-pointer disabled:opacity-40 transition-all shadow-xs`}
            >
              <Maximize2 size={12} />
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-xs font-semibold text-slate-400">
            {asteriskLogs.length === 0
              ? "Bu çağrı için arşivlenmiş Asterisk log satırı bulunamadı."
              : "Arama kriterine uyan log satırı bulunamadı."}
          </div>
        ) : (
          <div className="flex-1 min-h-0 bg-slate-950 text-slate-200 p-3 font-mono text-[11px] leading-relaxed overflow-auto space-y-0.5">
            {filteredLogs.map((ln, i) => (
              <div key={i} className="flex gap-2.5 hover:bg-slate-900/80 px-1 rounded whitespace-pre">
                <span className="text-slate-600 select-none w-7 text-right shrink-0">{i + 1}</span>
                <span>{renderAsteriskLine(ln)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
      </div>

      {/* Fullscreen Asterisk Console Log Viewer Modal */}
      {isLogFullscreen && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsLogFullscreen(false);
          }}
        >
          <div className="w-full h-full max-w-[96vw] max-h-[94vh] rounded-2xl border border-slate-700/80 bg-slate-950 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className={`h-8 w-8 rounded-xl flex items-center justify-center ${lightBg} ${text}`}>
                  <Terminal size={15} />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-white tracking-wide flex items-center gap-2">
                    <span>Asterisk Konsol Logu (Tam Ekran)</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono text-[10px]">
                      {filteredLogs.length}/{asteriskLogs.length} satır
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    Call ID: {callId || "-"}{traceData?.asterisk_uniqueid ? `  •  UID: ${traceData.asterisk_uniqueid}` : ""}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Log içinde ara (örn. PJSIP/, Queue, Dial)..."
                    className="pl-7 pr-3 py-1.5 rounded-xl border border-slate-700 bg-slate-950 text-xs font-semibold text-slate-100 focus:outline-none w-[240px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCopyLogs}
                  disabled={!filteredLogs.length}
                  title={copiedLogs ? "Kopyalandı" : "Kopyala"}
                  className="h-8 w-8 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  {copiedLogs ? <Check size={14} className="text-emerald-400" /> : <Clipboard size={14} />}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadLogs}
                  disabled={!filteredLogs.length}
                  title=".log indir"
                  className={`h-8 px-2.5 rounded-xl border ${borderLight} ${lightBg} ${text} text-[11px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-40`}
                >
                  <FileText size={12} />
                  <span>.log</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLogFullscreen(false)}
                  title="Tam Ekrandan Çık (ESC)"
                  className="h-8 w-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <Minimize2 size={14} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 font-mono text-[11.5px] leading-relaxed space-y-0.5 bg-slate-950">
              {filteredLogs.map((ln, i) => (
                <div key={i} className="flex gap-3 hover:bg-slate-900/90 px-1.5 py-0.5 rounded whitespace-pre">
                  <span className="text-slate-600 select-none w-8 text-right shrink-0">{i + 1}</span>
                  <span>{renderAsteriskLine(ln)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
