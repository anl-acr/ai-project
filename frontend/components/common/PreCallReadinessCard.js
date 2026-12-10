import React, { useState, useRef, useEffect } from "react";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Mic,
  Wifi,
  PhoneCall,
  RefreshCw,
  Headphones
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";
import { webphoneManager } from "../../utils/webphoneManager";

function computeMos(rttMs, jitterMs, lossPct) {
  const rtt = Math.max(0, Number(rttMs) || 0);
  const jit = Math.max(0, Number(jitterMs) || 0);
  const loss = Math.max(0, Number(lossPct) || 0);
  const effLat = rtt / 2.0 + jit * 2.0 + 10.0;
  let rVal = 93.2 - (effLat > 160 ? (effLat - 120) / 10.0 : effLat / 40.0);
  rVal -= 2.5 * loss;
  rVal = Math.max(0, Math.min(100, rVal));
  if (rVal <= 0) return 1.0;
  const mos = 1.0 + 0.035 * rVal + rVal * (rVal - 60) * (100 - rVal) * 7e-6;
  return Math.round(Math.max(1.0, Math.min(4.5, mos)) * 100) / 100;
}

export default function PreCallReadinessCard({ visible = true }) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [result, setResult] = useState(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  if (!visible) return null;

  const runReadinessTest = async () => {
    if (running) return;
    cancelledRef.current = false;
    setRunning(true);
    setProgressPct(10);
    setResult(null);

    const apiBase = getApiBaseUrl();
    const wpState = webphoneManager.getState();
    const sipRegistered = Boolean(wpState?.registered);

    // 1) Microphone & Speaker Hardware Probe (parallel with network probes)
    const runAudioCheck = async () => {
      let micOk = false;
      let micPeakPct = 0;
      let micError = "";
      let speakerCount = 0;
      let stream = null;
      let audioCtx = null;

      try {
        if (navigator?.mediaDevices?.enumerateDevices) {
          const devs = await navigator.mediaDevices.enumerateDevices();
          speakerCount = devs.filter((d) => d.kind === "audiooutput").length;
        }
      } catch (e) {}

      try {
        if (!navigator?.mediaDevices?.getUserMedia) {
          micError = "Tarayıcı mikrofon API'sini desteklemiyor.";
        } else {
          const savedMic = typeof localStorage !== "undefined" ? localStorage.getItem("nornia_mic_device_id") : "";
          const constraints = savedMic ? { audio: { deviceId: { ideal: savedMic } } } : { audio: true };
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          micOk = true;
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
            const src = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            const buf = new Uint8Array(analyser.frequencyBinCount);
            let maxRms = 0;
            for (let i = 0; i < 16; i++) {
              if (cancelledRef.current) break;
              await new Promise((r) => setTimeout(r, 120));
              analyser.getByteTimeDomainData(buf);
              let sumSq = 0;
              for (let j = 0; j < buf.length; j++) {
                const v = (buf[j] - 128) / 128;
                sumSq += v * v;
              }
              const rms = Math.sqrt(sumSq / buf.length);
              if (rms > maxRms) maxRms = rms;
            }
            micPeakPct = Math.min(100, Math.round(maxRms * 320));
          }
        }
      } catch (err) {
        micOk = false;
        micError = err?.name === "NotAllowedError" ? "Mikrofon izni reddedildi." : (err?.message || "Mikrofon açılamadı.");
      } finally {
        try {
          if (stream) stream.getTracks().forEach((t) => t.stop());
        } catch (e) {}
        try {
          if (audioCtx && audioCtx.state !== "closed") await audioCtx.close();
        } catch (e) {}
      }

      return { micOk, micPeakPct, micError, speakerCount };
    };

    // 2) 6-probe Network RTT, Jitter & Server Tunnel Breakdown (~2.4s)
    const runNetworkCheck = async () => {
      const rtts = [];
      let failed = 0;
      let lastServerNq = null;
      const totalProbes = 6;

      for (let i = 0; i < totalProbes; i++) {
        if (cancelledRef.current) break;
        const t0 = performance.now();
        try {
          const res = await fetch(`${apiBase}/api/system/network-quality?_t=${Date.now()}_${i}`, {
            cache: "no-store"
          });
          const elapsed = Math.max(0.5, performance.now() - t0);
          if (res.ok) {
            rtts.push(elapsed);
            if (i === totalProbes - 1 || !lastServerNq) {
              try {
                lastServerNq = await res.json();
              } catch (e) {}
            }
          } else {
            failed += 1;
          }
        } catch (e) {
          failed += 1;
        }
        setProgressPct(Math.round(15 + ((i + 1) / totalProbes) * 75));
        if (i < totalProbes - 1) {
          await new Promise((r) => setTimeout(r, 280));
        }
      }

      // Drop first warmup TCP/TLS handshake spike if we have enough samples
      const cleanRtts = rtts.length >= 4 ? rtts.slice(1) : rtts;
      const avgRtt = cleanRtts.length
        ? Math.round((cleanRtts.reduce((a, b) => a + b, 0) / cleanRtts.length) * 10) / 10
        : null;
      let jitterMs = 0;
      if (cleanRtts.length >= 2) {
        let diffSum = 0;
        for (let k = 1; k < cleanRtts.length; k++) {
          diffSum += Math.abs(cleanRtts[k] - cleanRtts[k - 1]);
        }
        jitterMs = Math.round((diffSum / (cleanRtts.length - 1)) * 10) / 10;
      }
      const lossPct = Math.round((failed / totalProbes) * 1000) / 10;
      const mos = avgRtt != null ? computeMos(avgRtt, jitterMs, lossPct) : 1.0;

      const tun = lastServerNq?.tunnel || null;
      const tunActive = Boolean(tun && Number(tun.samples || 0) > 0);
      return {
        avgRtt,
        jitterMs,
        lossPct,
        mos,
        tunnelActive: tunActive,
        tunnelRttMs: tunActive ? tun.rtt_ms : null,
        tunnelJitterMs: tunActive ? tun.jitter_ms : null,
        overallNetOk: avgRtt != null && lossPct < 2 && jitterMs < 35 && avgRtt < 180
      };
    };

    const [audioRes, netRes] = await Promise.all([runAudioCheck(), runNetworkCheck()]);
    if (cancelledRef.current) return;

    setProgressPct(100);

    let verdict = "ready"; // "ready" | "warning" | "fail"
    let verdictTitle = `Görüşmeye Hazırsınız (Tahmini MOS ${netRes.mos.toFixed(2)})`;
    let verdictDetail = "Ağ gecikmesi, jitter, mikrofon izni ve santral bağlantınız HD sesli görüşme için uygun.";

    if (!audioRes.micOk || !sipRegistered || netRes.avgRtt == null || netRes.lossPct >= 5) {
      verdict = "fail";
      const reasons = [];
      if (!sipRegistered) reasons.push("Web Telefon santrale kayıtlı değil");
      if (!audioRes.micOk) reasons.push(audioRes.micError || "Mikrofon izni yok");
      if (netRes.avgRtt == null || netRes.lossPct >= 5) reasons.push(`Ağ paket kaybı yüksek (%${netRes.lossPct})`);
      verdictTitle = "Görüşme Öncesi Müdahale Gerekiyor";
      verdictDetail = reasons.join(" • ") + ".";
    } else if (!netRes.overallNetOk || netRes.mos < 4.0) {
      verdict = "warning";
      verdictTitle = `Ağ Dalgalı (Jitter ±${netRes.jitterMs} ms • MOS ${netRes.mos.toFixed(2)})`;
      verdictDetail = "Görüşme yapılabilir ancak kesinti riskini azaltmak için mümkünse kablolu Ethernet veya daha güçlü Wi-Fi kullanın.";
    }

    setResult({
      verdict,
      verdictTitle,
      verdictDetail,
      sipRegistered,
      ...audioRes,
      ...netRes,
      testedAt: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    });
    setRunning(false);
  };

  return (
    <div className={`p-3.5 rounded-2xl border ${borderLight} bg-white/90 dark:bg-slate-900/90 shadow-xs space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-7 h-7 rounded-xl ${lightBg} ${text} flex items-center justify-center shrink-0`}>
            <Wifi size={14} />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wide block">
              3 Saniyelik Görüşme Hazırlık Testi (Ağ, Tünel &amp; Donanım)
            </span>
            <span className="text-[9.5px] text-slate-500 dark:text-slate-400 block truncate">
              Mesaiye başlarken SIP kaydı, Jitter/MOS, Tünel (wg0) ve mikrofon sağlığını tek tıkla doğrulayın
            </span>
          </div>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={runReadinessTest}
          className={`px-3 py-1.5 rounded-xl text-[10.5px] font-extrabold text-white flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-60 shrink-0 ${bg} ${hover}`}
        >
          <RefreshCw size={11} className={running ? "animate-spin" : ""} />
          <span>{running ? `Test Ediliyor (%${progressPct})` : "Testi Başlat"}</span>
        </button>
      </div>

      {running && (
        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${bg}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {result && (
        <div className="space-y-2.5 animate-in fade-in duration-200">
          <div
            className={`p-2.5 rounded-xl border flex items-start gap-2 text-[11px] ${
              result.verdict === "ready"
                ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300"
                : result.verdict === "warning"
                ? "bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300"
                : "bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300"
            }`}
          >
            {result.verdict === "ready" ? (
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            ) : result.verdict === "warning" ? (
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            ) : (
              <XCircle size={15} className="shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold">{result.verdictTitle}</span>
                <span className="text-[9.5px] font-mono opacity-75 shrink-0">{result.testedAt}</span>
              </div>
              <p className="text-[10px] opacity-90 mt-0.5 leading-snug">{result.verdictDetail}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <PhoneCall size={10} /> SIP / WebRTC
              </div>
              <div className={`font-extrabold mt-0.5 ${result.sipRegistered ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                {result.sipRegistered ? "Kayıtlı (Hazır)" : "Bağlı Değil"}
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Activity size={10} /> Ağ &amp; Jitter
              </div>
              <div className="font-mono font-extrabold text-slate-800 dark:text-slate-100 mt-0.5">
                {result.avgRtt != null ? `${result.avgRtt}ms / ±${result.jitterMs}ms` : "Hata"}
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Wifi size={10} /> Tünel (wg0)
              </div>
              <div className="font-mono font-extrabold text-slate-800 dark:text-slate-100 mt-0.5">
                {result.tunnelActive
                  ? `${result.tunnelRttMs ?? "-"}ms / ±${result.tunnelJitterMs ?? 0}ms`
                  : "Doğrudan Ağ"}
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Mic size={10} /> Ses Donanımı
              </div>
              <div className={`font-extrabold mt-0.5 flex items-center gap-1 ${result.micOk ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                <span>{result.micOk ? `Mikrofon OK` : "Mikrofon Hata"}</span>
                {result.speakerCount > 0 && (
                  <span className="text-[9.5px] font-mono text-slate-400" title={`${result.speakerCount} ses çıkış aygıtı`}>
                    ({result.speakerCount} <Headphones size={9} className="inline" />)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
