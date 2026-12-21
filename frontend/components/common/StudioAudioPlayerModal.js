import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Download,
  Loader2,
  X,
  Phone,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { trackUserAudit } from "../../utils/auditActivity";
import RecordingConsentModal from "./RecordingConsentModal";

const SPEED_STEPS = [1, 1.5, 2];

// In-memory cache for decoded waveform peaks & fetched blobs (instant segment switching)
const _WAVEFORM_CACHE = new Map();

function parseDurationSeconds(val) {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) return val;
  if (typeof val === "string" && val.trim()) {
    const parts = val.trim().split(":").map(Number);
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && Number.isFinite(parts[2])) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function formatClock(sec) {
  const n = Number(sec || 0);
  if (!Number.isFinite(n) || n <= 0) return "00:00";
  const total = Math.max(0, Math.round(n));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function buildFallbackEnvelope(seedStr, count = 240) {
  let s = 2166136261;
  const str = String(seedStr || "nornia");
  for (let i = 0; i < str.length; i++) {
    s ^= str.charCodeAt(i);
    s = Math.imul(s, 16777619) >>> 0;
  }
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const r = s / 4294967296;
    const env = 0.25 + 0.55 * Math.abs(Math.sin(i * 0.14 + (s % 7)));
    out[i] = Math.max(0.08, Math.min(0.85, env * (0.45 + 0.55 * r)));
  }
  return out;
}

function extractRealPeaks(audioBuffer, targetBars = 240) {
  const chData = audioBuffer.getChannelData(0);
  const totalSamples = chData.length;
  if (!totalSamples) return null;
  const blockSize = Math.max(1, Math.floor(totalSamples / targetBars));
  const peaks = new Array(targetBars);
  let maxPeak = 0.001;

  for (let i = 0; i < targetBars; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let sumSq = 0;
    let localPeak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    let count = 0;
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(chData[j]);
      if (v > localPeak) localPeak = v;
      sumSq += v * v;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    // Blend RMS and peak for natural voice visualization (clear syllables + visible quiet pauses)
    const val = rms * 0.65 + localPeak * 0.35;
    peaks[i] = val;
    if (val > maxPeak) maxPeak = val;
  }

  // Normalize gently with soft perceptual curve so quiet speech stays clearly legible
  for (let i = 0; i < targetBars; i++) {
    const norm = peaks[i] / maxPeak;
    peaks[i] = Math.max(0.04, Math.min(1.0, Math.pow(norm, 0.72)));
  }
  return peaks;
}

function getAuthHeaders() {
  const headers = {};
  try {
    const tok =
      localStorage.getItem("nornia_auth_token") ||
      sessionStorage.getItem("nornia_auth_token") ||
      localStorage.getItem("token") ||
      localStorage.getItem("authToken") ||
      "";
    if (tok) headers["Authorization"] = `Bearer ${tok}`;
    const tid = localStorage.getItem("active_tenant_id") || localStorage.getItem("tenant_id") || "";
    if (tid) headers["X-Tenant-ID"] = tid;
  } catch {
    // ignore storage access errors
  }
  return headers;
}

function getCompactSegmentLabel(seg, idx, allSegs = []) {
  if (seg.kind === "master" || seg.id === "master") return "Tüm Kayıt";
  const raw = String(seg.label || "").trim();
  if (seg.kind === "consult" || /ara görüşme|danışma/i.test(raw)) {
    const consultCount = Array.isArray(allSegs)
      ? allSegs.filter((s) => s && (s.kind === "consult" || /ara görüşme|danışma/i.test(String(s.label || "")))).length
      : 0;
    const prefixMatch = raw.match(/^(\d+)\.\s*Ara/i);
    if (prefixMatch) return `${prefixMatch[1]}. Ara Görüşme`;
    if (consultCount > 1) {
      const cIdx = Array.isArray(allSegs)
        ? allSegs
            .filter((s) => s && (s.kind === "consult" || /ara görüşme|danışma/i.test(String(s.label || ""))))
            .findIndex((s) => s.id === seg.id) + 1
        : idx;
      return `${cIdx || idx}. Ara Görüşme`;
    }
    return "Ara Görüşme";
  }

  const nonMasterCount = Array.isArray(allSegs)
    ? allSegs.filter((s) => s && s.kind !== "master" && s.id !== "master" && s.kind !== "consult").length
    : 0;
  const stepMatch = raw.match(/^(\d+)\.\s*Bölüm/i);
  const stepPrefix = nonMasterCount > 2 && stepMatch ? `${stepMatch[1]}. ` : "";

  const innerMatches = [...raw.matchAll(/\(([^()]+)\)/g)].map((m) => m[1].trim()).filter(Boolean);
  const detail = innerMatches.length > 0 ? innerMatches[innerMatches.length - 1] : "";

  if (/ai\s*asistan|yapay\s*zeka|\bai\b/i.test(raw)) {
    return detail ? `${stepPrefix}AI • ${detail.slice(0, 18)}` : `${stepPrefix || `${idx}. `}AI Asistan`;
  }

  // Handle "1. Bölüm (İlk Görüşme: Ad Soyad - 1000)" / "2. Bölüm (Ara Aktarım Görüşmesi: ...)" / "Transfer Sonrası Görüşme: ..."
  const colonMatch = raw.match(/(?:İlk Görüşme|Ara Aktarım Görüşmesi|Transfer Sonrası Görüşme|Transfer Öncesi Görüşme)\s*:\s*([^)]+)/i);
  if (colonMatch && colonMatch[1]) {
    const cleaned = colonMatch[1].replace(/\s*-\s*$/, "").trim();
    return `${stepPrefix}${cleaned.slice(0, 20)}${cleaned.length > 20 ? "…" : ""}`;
  }

  if (/canlı\s*temsilci|gsm|harici|dahili|temsilci/i.test(raw)) {
    return detail ? `${stepPrefix}Temsilci • ${detail.slice(0, 16)}` : `${stepPrefix || `${idx}. `}Temsilci`;
  }
  return raw.length > 22 ? `${raw.slice(0, 21)}…` : (raw || `Bölüm ${idx}`);
}

function getPrimaryRgbString() {
  if (typeof window === "undefined") return "21, 128, 61";
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim();
    if (raw) return raw;
  } catch {
    // ignore
  }
  return "21, 128, 61";
}

function isDarkModeActive() {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

export default function StudioAudioPlayerModal({
  call,
  segments = [],
  selectedSegId = "master",
  onSelectSegment,
  onClose,
  backendHost = "localhost:8000",
  customerNumber = "",
  statusLabel = "",
  directionLabel = "",
  dateLabel = "",
  conversantLabel = "",
  sourceReport = "Ses Kayıtları",
  consentReason = "",
  consentAlreadyLogged = false,
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const audioRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const instanceIdRef = useRef(`studio_wf_${Math.random().toString(36).slice(2, 10)}`);

  const activeSeg = useMemo(() => {
    return (
      segments.find((s) => s.id === (selectedSegId || "master")) ||
      segments[0] || {
        id: "master",
        kind: "master",
        label: "Tüm Görüşme (Tek Birleşik Ana Kayıt)",
        recording_path: call?.recording_path,
        duration_sec: call?.talk_duration || call?.duration || 0,
      }
    );
  }, [segments, selectedSegId, call]);

  const recordingUrl = useMemo(() => {
    if (!activeSeg?.recording_path || typeof window === "undefined") return "";
    if (/^https?:\/\//i.test(activeSeg.recording_path)) return activeSeg.recording_path;
    return `${window.location.protocol}//${backendHost}${activeSeg.recording_path}`;
  }, [activeSeg, backendHost]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() =>
    parseDurationSeconds(activeSeg?.duration_sec || call?.talk_duration || call?.duration)
  );
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isRealWaveform, setIsRealWaveform] = useState(false);
  const [peaks, setPeaks] = useState(() => buildFallbackEnvelope(recordingUrl, 240));
  const [audioPlaySrc, setAudioPlaySrc] = useState(recordingUrl);
  const [isDownloading, setIsDownloading] = useState(false);
  const [hoverInfo, setHoverInfo] = useState(null);
  const [localConsented, setLocalConsented] = useState(false);
  const [localConsentReason, setLocalConsentReason] = useState("");
  const [pendingConsentAction, setPendingConsentAction] = useState(null); // null | { mode: "play" | "download", seekTime?: number }
  const isConsentSatisfied = !requireConsent || consentAlreadyGranted || localConsented;

  const logInlineRecordingEvent = useCallback(
    (actionCode, reasonVal = "", filenameVal = "") => {
      if (!consentMeta) return;
      const isDl = actionCode === "RECORDING_DOWNLOAD";
      const numDisp = consentMeta.callerNumber || "-";
      const segLbl = title || "Tüm Kayıt";
      trackUserAudit({
        backendHost: consentMeta.backendHost,
        action: actionCode,
        module: "Recordings",
        screenName: consentMeta.sourceReport || "CDR Raporu",
        summary: isDl
          ? `${numDisp} numaralı çağrının ses kaydını indirdi (${filenameVal || segLbl}).`
          : `${numDisp} numaralı çağrının ses kaydını dinledi (${segLbl}).`,
        details: {
          consent_confirmed: true,
          source_report: consentMeta.sourceReport || "CDR Raporu",
          reason: reasonVal || localConsentReason || "",
          recording: {
            call_id: consentMeta.callId || "-",
            caller_number: numDisp,
            conversant: consentMeta.conversant || "-",
            call_date: consentMeta.callDate || "-",
            segment: segLbl,
            filename: filenameVal || undefined,
            duration_sec: Math.round(Number(duration || 0)),
          },
        },
        dedupKey: `inline:${actionCode}:${consentMeta.callId || src}:${segLbl}`,
        dedupWindowMs: 4000,
      });
    },
    [consentMeta, title, duration, src, localConsentReason]
  ); // { ratio, xPx, timeSec }

  const blobRef = useRef(null);
  const hoverRatioRef = useRef(null);

  // Stop any other WaveformAudioPlayer instances when this modal opens
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("aida-waveform-play", { detail: { id: instanceIdRef.current } })
    );
  }, [recordingUrl]);

  // Fetch audio once per recordingUrl & decode real PCM peaks with Web Audio API
  useEffect(() => {
    if (!recordingUrl) return;
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setPlaybackRate(1);
    const initDur = parseDurationSeconds(activeSeg?.duration_sec || call?.talk_duration || call?.duration);
    setDuration(initDur);

    const cached = _WAVEFORM_CACHE.get(recordingUrl);
    if (cached) {
      blobRef.current = cached.blob;
      setPeaks(cached.peaks);
      setIsRealWaveform(cached.isReal);
      setAudioPlaySrc(cached.blobUrl || recordingUrl);
      if (cached.duration > 0) setDuration(cached.duration);
      setIsDecoding(false);
      return;
    }

    setPeaks(buildFallbackEnvelope(recordingUrl, 240));
    setIsRealWaveform(false);
    setAudioPlaySrc(recordingUrl);
    setIsDecoding(true);

    (async () => {
      try {
        const res = await fetch(recordingUrl, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        if (cancelled) return;

        const blob = new Blob([arrayBuf], { type: res.headers.get("content-type") || "audio/wav" });
        const blobUrl = URL.createObjectURL(blob);
        blobRef.current = blob;
        setAudioPlaySrc(blobUrl);

        let decodedPeaks = null;
        let decodedDur = initDur;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          try {
            const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
            decodedPeaks = extractRealPeaks(audioBuf, 240);
            if (Number.isFinite(audioBuf.duration) && audioBuf.duration > 0) {
              decodedDur = audioBuf.duration;
            }
          } catch {
            // fallback envelope stays active if codec unsupported by AudioContext
          } finally {
            try {
              await ctx.close();
            } catch {
              // ignore
            }
          }
        }
        if (cancelled) return;
        const finalPeaks = decodedPeaks || buildFallbackEnvelope(recordingUrl, 240);
        const isReal = Boolean(decodedPeaks);
        _WAVEFORM_CACHE.set(recordingUrl, {
          peaks: finalPeaks,
          isReal,
          blob,
          blobUrl,
          duration: decodedDur,
        });
        // Cap cache size to 30 recordings to keep RAM lean
        if (_WAVEFORM_CACHE.size > 30) {
          const oldestKey = _WAVEFORM_CACHE.keys().next().value;
          const oldEntry = _WAVEFORM_CACHE.get(oldestKey);
          if (oldEntry?.blobUrl) URL.revokeObjectURL(oldEntry.blobUrl);
          _WAVEFORM_CACHE.delete(oldestKey);
        }
        setPeaks(finalPeaks);
        setIsRealWaveform(isReal);
        if (decodedDur > 0) setDuration(decodedDur);
      } catch {
        // Keep direct recordingUrl & fallback envelope
      } finally {
        if (!cancelled) setIsDecoding(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [recordingUrl]);

  // Auto-play on open / segment switch
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioPlaySrc) return;
    audio.volume = isMuted ? 0 : volume;
    audio.playbackRate = playbackRate;
    const t = setTimeout(() => {
      if (!audioRef.current) return;
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }, 80);
    return () => clearTimeout(t);
  }, [audioPlaySrc]);

  // Keep volume & mute synced
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Keyboard shortcuts: Escape close, Space play/pause, Left/Right skip 5s
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (typeof onClose === "function") onClose();
      } else if (e.code === "Space" && e.target?.tagName !== "INPUT" && e.target?.tagName !== "BUTTON") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        skipBy(-5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        skipBy(5);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = playbackRate;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [playbackRate]);

  const skipBy = useCallback(
    (deltaSec) => {
      const audio = audioRef.current;
      if (!audio) return;
      const total = duration > 0 ? duration : audio.duration || 0;
      const next = Math.max(0, Math.min(total || 99999, (audio.currentTime || 0) + deltaSec));
      audio.currentTime = next;
      setCurrentTime(next);
    },
    [duration]
  );

  const cycleSpeed = () => {
    const next = SPEED_STEPS[(SPEED_STEPS.indexOf(playbackRate) + 1) % SPEED_STEPS.length];
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  // Style B Canvas Renderer: Precision Acoustic Needles + Top Time Ruler (adapts automatically to Light/Dark & Nornia Theme Color!)
  const drawWaveform = useCallback(
    (overrideTime) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const W = rect.width;
      const H = rect.height;
      const dark = isDarkModeActive();
      const primRgb = getPrimaryRgbString();
      const accentSolid = `rgb(${primRgb})`;
      const accentSoft = `rgba(${primRgb}, 0.42)`;
      const rulerColor = dark ? "rgba(148, 163, 184, 0.72)" : "rgba(71, 85, 105, 0.72)";
      const tickMinorColor = dark ? "rgba(148, 163, 184, 0.22)" : "rgba(100, 116, 139, 0.24)";
      const unplayedNeedle = dark ? "rgba(148, 163, 184, 0.34)" : "rgba(100, 116, 139, 0.32)";
      const hairlineColor = dark ? "rgba(51, 65, 85, 0.7)" : "rgba(203, 213, 225, 0.85)";

      const rulerH = 20;
      const waveTop = rulerH + 6;
      const waveH = H - waveTop - 6;
      const midY = waveTop + waveH / 2;

      const curT = typeof overrideTime === "number" ? overrideTime : currentTime;
      const totalDur = duration > 0 ? duration : 0;
      const progress = totalDur > 0 ? Math.max(0, Math.min(1, curT / totalDur)) : 0;
      const playX = progress * W;
      const hRatio = hoverRatioRef.current;
      const hoverX = hRatio !== null ? hRatio * W : null;

      // 1. Top Precision Time Ruler
      ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      const effDur = totalDur > 0 ? totalDur : 60;
      const majorStep = effDur <= 35 ? 10 : effDur <= 90 ? 15 : effDur <= 240 ? 30 : 60;
      const minorStep = majorStep / 3;
      const maxSteps = Math.min(200, Math.floor(effDur / minorStep));

      for (let i = 0; i <= maxSteps; i++) {
        const sec = i * minorStep;
        const tx = (sec / effDur) * W;
        const isMajor = i % 3 === 0;
        ctx.fillStyle = isMajor ? rulerColor : tickMinorColor;
        ctx.fillRect(tx, isMajor ? rulerH - 7 : rulerH - 4, 1, isMajor ? 7 : 4);
        if (isMajor && tx < W - 32) {
          ctx.fillStyle = rulerColor;
          ctx.fillText(formatClock(sec), tx + 3, 11);
        }
      }
      ctx.fillStyle = hairlineColor;
      ctx.fillRect(0, rulerH, W, 1);

      // 2. High-Density Precision Acoustic Needles (Style B)
      const count = Math.min(240, Math.max(110, Math.floor(W / 2.85)));
      const step = W / count;
      const barW = 1.65;
      const srcLen = peaks.length || 1;
      const binSize = srcLen / count;
      const pulse = isPlaying ? Math.sin(performance.now() * 0.015) * 0.05 : 0;

      for (let i = 0; i < count; i++) {
        const a = Math.floor(i * binSize);
        const b = Math.min(srcLen, Math.max(a + 1, Math.floor((i + 1) * binSize)));
        let amp = 0;
        for (let j = a; j < b; j++) {
          if (peaks[j] > amp) amp = peaks[j];
        }
        const ratio = i / count;
        const passed = totalDur > 0 && ratio <= progress;
        const inHoverPreview =
          hoverX !== null &&
          ((ratio > progress && i * step <= hoverX) || (ratio < progress && i * step >= hoverX));

        if (isPlaying && Math.abs(ratio - progress) < 0.018) {
          amp = Math.min(1, amp + 0.07 + pulse);
        }

        const halfH = Math.max(1.5, amp * (waveH * 0.47));
        const x = i * step + (step - barW) / 2;

        ctx.fillStyle = passed ? accentSolid : inHoverPreview ? accentSoft : unplayedNeedle;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, midY - halfH, barW, halfH * 2, 1);
        } else {
          ctx.rect(x, midY - halfH, barW, halfH * 2);
        }
        ctx.fill();
      }

      // 3. Magnetic Hover Hairline
      if (hoverX !== null) {
        ctx.fillStyle = accentSoft;
        ctx.fillRect(hoverX, rulerH, 1, H - rulerH);
      }

      // 4. Precision Playhead Needle + Circular Cap on Ruler Axis
      const clampedPlayX = Math.max(4, Math.min(W - 4, playX));
      ctx.fillStyle = accentSolid;
      ctx.fillRect(clampedPlayX - 1, rulerH, 2, H - rulerH);
      ctx.beginPath();
      ctx.arc(clampedPlayX, rulerH, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark ? "#0f172a" : "#ffffff";
      ctx.beginPath();
      ctx.arc(clampedPlayX, rulerH, 1.8, 0, Math.PI * 2);
      ctx.fill();
    },
    [peaks, currentTime, duration, isPlaying]
  );

  const lastPlayLoggedRef = useRef(consentAlreadyLogged ? `${call?.id || ""}|${selectedSegId || "master"}` : "");
  useEffect(() => {
    if (!isPlaying) return;
    const playKey = `${call?.id || recordingUrl || "audio"}|${activeSeg?.id || "master"}`;
    if (lastPlayLoggedRef.current === playKey) return;
    lastPlayLoggedRef.current = playKey;
    const segLabel = getCompactSegmentLabel(activeSeg || {}, 0, segList || []);
    const numDisp = customerNumber || call?.caller_number || "-";
    trackUserAudit({
      backendHost,
      action: "RECORDING_PLAY",
      module: "Recordings",
      screenName: sourceReport || "Ses Kayıtları",
      summary: `${numDisp} numaralı çağrının ses kaydını dinledi (${segLabel}).`,
      details: {
        consent_confirmed: true,
        source_report: sourceReport || "Ses Kayıtları",
        reason: consentReason || "",
        recording: {
          call_id: call?.id || "-",
          caller_number: numDisp,
          conversant: conversantLabel || call?.agent_name || "-",
          direction: directionLabel || "-",
          status: statusLabel || "-",
          call_date: dateLabel || "-",
          segment: segLabel,
          duration_sec: Math.round(Number(duration || 0)),
        },
      },
      dedupKey: `play:${playKey}`,
      dedupWindowMs: 5000,
    });
  }, [isPlaying, call?.id, activeSeg?.id]);

  // Smooth 60 FPS needle sweep while playing
  useEffect(() => {
    if (!isPlaying) {
      drawWaveform();
      return;
    }
    let alive = true;
    const loop = () => {
      if (!alive) return;
      const t = audioRef.current ? audioRef.current.currentTime : currentTime;
      setCurrentTime(t);
      drawWaveform(t);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      alive = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, drawWaveform]);

  // Redraw on resize, peak decode, or theme/dark-mode change
  useEffect(() => {
    drawWaveform();
    const onResize = () => drawWaveform();
    window.addEventListener("resize", onResize);
    const obs = new MutationObserver(() => drawWaveform());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    return () => {
      window.removeEventListener("resize", onResize);
      obs.disconnect();
    };
  }, [drawWaveform]);

  const handleCanvasMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    hoverRatioRef.current = ratio;
    const total = duration > 0 ? duration : audioRef.current?.duration || 0;
    setHoverInfo({
      ratio,
      xPx: Math.max(26, Math.min(rect.width - 26, ratio * rect.width)),
      timeSec: ratio * total,
    });
    drawWaveform();
  };

  const handleCanvasMouseLeave = () => {
    hoverRatioRef.current = null;
    setHoverInfo(null);
    drawWaveform();
  };

  const handleCanvasClick = (e) => {
    const audio = audioRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!audio || !rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const total = duration > 0 ? duration : audio.duration || 0;
    if (total > 0 && Number.isFinite(total)) {
      const nextT = ratio * total;
      audio.currentTime = nextT;
      setCurrentTime(nextT);
      drawWaveform(nextT);
    }
    if (audio.paused) {
      audio.playbackRate = playbackRate;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleDownload = async () => {
    if (!recordingUrl || isDownloading) return;
    const cleanNum = String(customerNumber || "kayit").replace(/[^\d+a-zA-Z_-]/g, "");
    const cleanSeg = String(activeSeg?.id || "ana").replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = `cagri-${cleanNum}-${cleanSeg}.wav`;
    const segLabel = getCompactSegmentLabel(activeSeg || {}, 0, segList || []);
    trackUserAudit({
      backendHost,
      action: "RECORDING_DOWNLOAD",
      module: "Recordings",
      screenName: sourceReport || "Ses Kayıtları",
      summary: `${customerNumber || call?.caller_number || "-"} numaralı çağrının ses kaydını indirdi (${filename}).`,
      details: {
        consent_confirmed: true,
        source_report: sourceReport || "Ses Kayıtları",
        reason: consentReason || "",
        recording: {
          call_id: call?.id || "-",
          caller_number: customerNumber || call?.caller_number || "-",
          conversant: conversantLabel || call?.agent_name || "-",
          direction: directionLabel || "-",
          status: statusLabel || "-",
          call_date: dateLabel || "-",
          segment: segLabel,
          filename,
          duration_sec: Math.round(Number(duration || 0)),
        },
      },
      dedupKey: `dl:${call?.id || filename}`,
      dedupWindowMs: 3000,
    });

    setIsDownloading(true);
    try {
      let blob = blobRef.current;
      if (!blob) {
        const res = await fetch(recordingUrl, { credentials: "include", headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        blob = await res.blob();
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      const a = document.createElement("a");
      a.href = recordingUrl;
      a.download = filename;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setIsDownloading(false);
    }
  };

  const remaining = Math.max(0, (duration || 0) - currentTime);
  const hasMultiSegs = segments.length > 1;

  return (
    <div
      onClick={() => typeof onClose === "function" && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="aida-audio-popup-card w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
      >
        <audio
          ref={audioRef}
          src={audioPlaySrc}
          preload="metadata"
          className="hidden"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            if (!isPlaying) setCurrentTime(e.currentTarget.currentTime || 0);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />

        {/* Modal Header */}
        <div className="px-5 pt-4 pb-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}
            >
              <Phone size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  {customerNumber || "Ses Kaydı"}
                </h3>
                {(directionLabel || statusLabel) && (
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${lightBg} ${text} ${borderLight}`}
                  >
                    {[directionLabel, statusLabel].filter(Boolean).join(" • ")}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                {[dateLabel, conversantLabel].filter(Boolean).join(" • ") || `Çağrı ID: ${String(call?.id || "").slice(0, 12)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => typeof onClose === "function" && onClose()}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            title="Kapat (ESC)"
          >
            <X size={16} />
          </button>
        </div>

        {/* Multi-Segment Single-Row Segmented Switcher */}
        {hasMultiSegs && (
          <div className="px-5 pt-3.5">
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60 overflow-x-auto">
              {segments.map((seg, idx) => {
                const isAct = activeSeg?.id === seg.id;
                const shortLbl = getCompactSegmentLabel(seg, idx, segments);
                const segDur = parseDurationSeconds(seg.duration_sec);
                return (
                  <button
                    key={seg.id || idx}
                    type="button"
                    title={seg.label}
                    onClick={() => typeof onSelectSegment === "function" && onSelectSegment(seg.id)}
                    className={`flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      isAct
                        ? `${bg} text-white shadow-sm`
                        : "text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70"
                    }`}
                  >
                    <span>{shortLbl}</span>
                    {segDur > 0 && (
                      <span
                        className={`text-[9.5px] font-mono px-1.5 py-0.2 rounded-md ${
                          isAct
                            ? "bg-white/20 text-white"
                            : "bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {formatClock(segDur)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Style B Acoustic Precision Needle Waveform Stage */}
        <div className="px-5 pt-4 pb-3">
          <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-4 pt-3 pb-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 truncate" title={activeSeg?.label}>
                {activeSeg?.label || "Tüm Görüşme (Tek Birleşik Ana Kayıt)"}
              </span>
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 shrink-0 flex items-center gap-1">
                {isDecoding ? (
                  <>
                    <Loader2 size={11} className="animate-spin" />
                    <span>Dalga analiz ediliyor...</span>
                  </>
                ) : isRealWaveform ? (
                  "Gerçek Ses Dalgası • WAV"
                ) : (
                  "8 kHz PCM/WAV"
                )}
              </span>
            </div>

            <div className="relative select-none">
              {hoverInfo && (
                <div
                  style={{ left: `${hoverInfo.xPx}px` }}
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-mono font-extrabold shadow-md z-10 whitespace-nowrap"
                >
                  {formatClock(hoverInfo.timeSec)}
                </div>
              )}
              <canvas
                ref={canvasRef}
                onMouseMove={handleCanvasMouseMove}
                onMouseLeave={handleCanvasMouseLeave}
                onClick={handleCanvasClick}
                className="block w-full h-32 cursor-pointer rounded-xl"
              />
            </div>

            <div className="flex items-center justify-between mt-2 font-mono text-[11px] font-extrabold">
              <span className={text}>{formatClock(currentTime)}</span>
              <span className="text-slate-400 dark:text-slate-500">
                -{formatClock(remaining)} / {formatClock(duration)}
              </span>
            </div>
          </div>
        </div>

        {/* Transport Controls Footer */}
        <div className="px-5 pb-4 pt-1 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => skipBy(-10)}
              title="10 saniye geri sar"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-bold transition cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>10s</span>
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Duraklat" : "Oynat"}
              title={isPlaying ? "Duraklat (Boşluk)" : "Oynat (Boşluk)"}
              className={`h-11 w-11 rounded-full ${bg} ${hover} text-white shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer`}
            >
              {isPlaying ? (
                <Pause size={18} fill="currentColor" />
              ) : (
                <Play size={18} fill="currentColor" className="ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => skipBy(10)}
              title="10 saniye ileri sar"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-bold transition cursor-pointer"
            >
              <span>10s</span>
              <RotateCw size={12} />
            </button>

            <button
              type="button"
              onClick={cycleSpeed}
              title="Oynatma hızını değiştir (1x / 1.5x / 2x)"
              className={`ml-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${lightBg} ${text} ${borderLight} hover:opacity-90`}
            >
              {playbackRate}x
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                title={isMuted ? "Sesi Aç" : "Sessize Al"}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  if (v > 0 && isMuted) setIsMuted(false);
                }}
                className="w-16 accent-primary cursor-pointer"
                aria-label="Ses seviyesi"
              />
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading || !recordingUrl}
              aria-label="Ses Kaydını İndir (WAV)"
              title="Ses Kaydını İndir (WAV)"
              className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${lightBg} ${text} ${borderLight} hover:opacity-90`}
            >
              {isDownloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            </button>
          </div>
        </div>
      </div>
      <RecordingConsentModal
        isOpen={Boolean(pendingConsentAction)}
        mode={pendingConsentAction?.mode || "play"}
        callInfo={
          consentMeta
            ? {
                callId: consentMeta.callId,
                callerNumber: consentMeta.callerNumber,
                conversant: consentMeta.conversant,
                callDate: consentMeta.callDate,
                sourceReport: consentMeta.sourceReport || "CDR Raporu",
                segment: title || "Tüm Kayıt",
              }
            : null
        }
        onCancel={() => setPendingConsentAction(null)}
        onConfirm={(reason) => {
          const act = pendingConsentAction;
          setPendingConsentAction(null);
          setLocalConsented(true);
          setLocalConsentReason(reason || "");
          onConsentGranted?.(reason || "");
          if (act?.mode === "download") {
            executeDownloadDirect(reason || "");
          } else {
            logInlineRecordingEvent("RECORDING_PLAY", reason || "");
            startPlaybackDirect(act?.seekTime ?? null, reason || "");
          }
        }}
      />
    </div>
  );
}

/* ============================================================================
 * REUSABLE INLINE STYLE-B REAL STUDIO WAVEFORM PLAYER (For CDR Detail & Cards)
 * ==========================================================================*/
export function InlineStudioWaveformPlayer({
  src = "",
  initialDuration = 0,
  title = "",
  downloadFilename = "",
  compact = false,
  className = "",
  requireConsent = false,
  consentAlreadyGranted = false,
  onConsentGranted = null,
  consentMeta = null,
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const audioRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const blobRef = useRef(null);
  const hoverRatioRef = useRef(null);
  const instanceIdRef = useRef(`inline_studio_wf_${Math.random().toString(36).slice(2, 10)}`);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => parseDurationSeconds(initialDuration));
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isRealWaveform, setIsRealWaveform] = useState(false);
  const [peaks, setPeaks] = useState(() => buildFallbackEnvelope(src, 220));
  const [audioPlaySrc, setAudioPlaySrc] = useState(src);
  const [isDownloading, setIsDownloading] = useState(false);
  const [hoverInfo, setHoverInfo] = useState(null);
  const [localConsented, setLocalConsented] = useState(false);
  const [localConsentReason, setLocalConsentReason] = useState("");
  const [pendingConsentAction, setPendingConsentAction] = useState(null); // null | { mode: "play" | "download", seekTime?: number }
  const isConsentSatisfied = !requireConsent || consentAlreadyGranted || localConsented;

  const logInlineRecordingEvent = useCallback(
    (actionCode, reasonVal = "", filenameVal = "") => {
      if (!consentMeta) return;
      const isDl = actionCode === "RECORDING_DOWNLOAD";
      const numDisp = consentMeta.callerNumber || "-";
      const segLbl = title || "Tüm Kayıt";
      trackUserAudit({
        backendHost: consentMeta.backendHost,
        action: actionCode,
        module: "Recordings",
        screenName: consentMeta.sourceReport || "CDR Raporu",
        summary: isDl
          ? `${numDisp} numaralı çağrının ses kaydını indirdi (${filenameVal || segLbl}).`
          : `${numDisp} numaralı çağrının ses kaydını dinledi (${segLbl}).`,
        details: {
          consent_confirmed: true,
          source_report: consentMeta.sourceReport || "CDR Raporu",
          reason: reasonVal || localConsentReason || "",
          recording: {
            call_id: consentMeta.callId || "-",
            caller_number: numDisp,
            conversant: consentMeta.conversant || "-",
            call_date: consentMeta.callDate || "-",
            segment: segLbl,
            filename: filenameVal || undefined,
            duration_sec: Math.round(Number(duration || 0)),
          },
        },
        dedupKey: `inline:${actionCode}:${consentMeta.callId || src}:${segLbl}`,
        dedupWindowMs: 4000,
      });
    },
    [consentMeta, title, duration, src, localConsentReason]
  );

  // Pause automatically if another player starts playing
  useEffect(() => {
    const onOtherPlay = (ev) => {
      if (ev?.detail?.id && ev.detail.id !== instanceIdRef.current && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener("aida-waveform-play", onOtherPlay);
    return () => window.removeEventListener("aida-waveform-play", onOtherPlay);
  }, []);

  // Fetch & decode real PCM peaks (sharing _WAVEFORM_CACHE with StudioAudioPlayerModal)
  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setPlaybackRate(1);
    const initDur = parseDurationSeconds(initialDuration);
    setDuration(initDur);

    const cached = _WAVEFORM_CACHE.get(src);
    if (cached) {
      blobRef.current = cached.blob;
      setPeaks(cached.peaks);
      setIsRealWaveform(cached.isReal);
      setAudioPlaySrc(cached.blobUrl || src);
      if (cached.duration > 0) setDuration(cached.duration);
      setIsDecoding(false);
      return;
    }

    setPeaks(buildFallbackEnvelope(src, 220));
    setIsRealWaveform(false);
    setAudioPlaySrc(src);
    setIsDecoding(true);

    (async () => {
      try {
        const res = await fetch(src, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        if (cancelled) return;

        const blob = new Blob([arrayBuf], { type: res.headers.get("content-type") || "audio/wav" });
        const blobUrl = URL.createObjectURL(blob);
        blobRef.current = blob;
        setAudioPlaySrc(blobUrl);

        let decodedPeaks = null;
        let decodedDur = initDur;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          try {
            const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
            decodedPeaks = extractRealPeaks(audioBuf, 220);
            if (Number.isFinite(audioBuf.duration) && audioBuf.duration > 0) {
              decodedDur = audioBuf.duration;
            }
          } catch {
            // keep fallback envelope
          } finally {
            try {
              await ctx.close();
            } catch {
              // ignore
            }
          }
        }
        if (cancelled) return;
        const finalPeaks = decodedPeaks || buildFallbackEnvelope(src, 220);
        const isReal = Boolean(decodedPeaks);
        _WAVEFORM_CACHE.set(src, {
          peaks: finalPeaks,
          isReal,
          blob,
          blobUrl,
          duration: decodedDur,
        });
        if (_WAVEFORM_CACHE.size > 30) {
          const oldestKey = _WAVEFORM_CACHE.keys().next().value;
          const oldEntry = _WAVEFORM_CACHE.get(oldestKey);
          if (oldEntry?.blobUrl) URL.revokeObjectURL(oldEntry.blobUrl);
          _WAVEFORM_CACHE.delete(oldestKey);
        }
        setPeaks(finalPeaks);
        setIsRealWaveform(isReal);
        if (decodedDur > 0) setDuration(decodedDur);
      } catch {
        // keep direct src
      } finally {
        if (!cancelled) setIsDecoding(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [src, initialDuration]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const startPlaybackDirect = useCallback(
    (seekTime = null, reasonOverride = "") => {
      const audio = audioRef.current;
      if (!audio) return;
      if (seekTime !== null && Number.isFinite(seekTime)) {
        audio.currentTime = seekTime;
        setCurrentTime(seekTime);
        drawWaveform(seekTime);
      }
      window.dispatchEvent(new CustomEvent("aida-waveform-play", { detail: { id: instanceIdRef.current } }));
      audio.volume = isMuted ? 0 : volume;
      audio.playbackRate = playbackRate;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          logInlineRecordingEvent("RECORDING_PLAY", reasonOverride);
        })
        .catch(() => setIsPlaying(false));
    },
    [playbackRate, volume, isMuted, logInlineRecordingEvent]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      setIsPlaying(false);
    } else {
      if (!isConsentSatisfied) {
        setPendingConsentAction({ mode: "play" });
        return;
      }
      startPlaybackDirect();
    }
  }, [isConsentSatisfied, startPlaybackDirect]);

  const skipBy = useCallback(
    (deltaSec) => {
      const audio = audioRef.current;
      if (!audio) return;
      const total = duration > 0 ? duration : audio.duration || 0;
      const next = Math.max(0, Math.min(total || 99999, (audio.currentTime || 0) + deltaSec));
      audio.currentTime = next;
      setCurrentTime(next);
    },
    [duration]
  );

  const cycleSpeed = () => {
    const next = SPEED_STEPS[(SPEED_STEPS.indexOf(playbackRate) + 1) % SPEED_STEPS.length];
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const drawWaveform = useCallback(
    (overrideTime) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const W = rect.width;
      const H = rect.height;
      const dark = isDarkModeActive();
      const primRgb = getPrimaryRgbString();
      const accentSolid = `rgb(${primRgb})`;
      const accentSoft = `rgba(${primRgb}, 0.42)`;
      const rulerColor = dark ? "rgba(148, 163, 184, 0.72)" : "rgba(71, 85, 105, 0.72)";
      const tickMinorColor = dark ? "rgba(148, 163, 184, 0.22)" : "rgba(100, 116, 139, 0.24)";
      const unplayedNeedle = dark ? "rgba(148, 163, 184, 0.34)" : "rgba(100, 116, 139, 0.32)";
      const hairlineColor = dark ? "rgba(51, 65, 85, 0.7)" : "rgba(203, 213, 225, 0.85)";

      const rulerH = 18;
      const waveTop = rulerH + 5;
      const waveH = H - waveTop - 5;
      const midY = waveTop + waveH / 2;

      const curT = typeof overrideTime === "number" ? overrideTime : currentTime;
      const totalDur = duration > 0 ? duration : 0;
      const progress = totalDur > 0 ? Math.max(0, Math.min(1, curT / totalDur)) : 0;
      const playX = progress * W;
      const hRatio = hoverRatioRef.current;
      const hoverX = hRatio !== null ? hRatio * W : null;

      // 1. Top Precision Time Ruler
      ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      const effDur = totalDur > 0 ? totalDur : 60;
      const majorStep = effDur <= 35 ? 10 : effDur <= 90 ? 15 : effDur <= 240 ? 30 : 60;
      const minorStep = majorStep / 3;
      const maxSteps = Math.min(180, Math.floor(effDur / minorStep));

      for (let i = 0; i <= maxSteps; i++) {
        const sec = i * minorStep;
        const tx = (sec / effDur) * W;
        const isMajor = i % 3 === 0;
        ctx.fillStyle = isMajor ? rulerColor : tickMinorColor;
        ctx.fillRect(tx, isMajor ? rulerH - 6 : rulerH - 3.5, 1, isMajor ? 6 : 3.5);
        if (isMajor && tx < W - 30) {
          ctx.fillStyle = rulerColor;
          ctx.fillText(formatClock(sec), tx + 3, 10);
        }
      }
      ctx.fillStyle = hairlineColor;
      ctx.fillRect(0, rulerH, W, 1);

      // 2. High-Density Precision Acoustic Needles (Style B)
      const count = Math.min(220, Math.max(96, Math.floor(W / 2.9)));
      const step = W / count;
      const barW = 1.6;
      const srcLen = peaks.length || 1;
      const binSize = srcLen / count;
      const pulse = isPlaying ? Math.sin(performance.now() * 0.015) * 0.05 : 0;

      for (let i = 0; i < count; i++) {
        const a = Math.floor(i * binSize);
        const b = Math.min(srcLen, Math.max(a + 1, Math.floor((i + 1) * binSize)));
        let amp = 0;
        for (let j = a; j < b; j++) {
          if (peaks[j] > amp) amp = peaks[j];
        }
        const ratio = i / count;
        const passed = totalDur > 0 && ratio <= progress;
        const inHoverPreview =
          hoverX !== null &&
          ((ratio > progress && i * step <= hoverX) || (ratio < progress && i * step >= hoverX));

        if (isPlaying && Math.abs(ratio - progress) < 0.018) {
          amp = Math.min(1, amp + 0.07 + pulse);
        }

        const halfH = Math.max(1.5, amp * (waveH * 0.46));
        const x = i * step + (step - barW) / 2;

        ctx.fillStyle = passed ? accentSolid : inHoverPreview ? accentSoft : unplayedNeedle;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, midY - halfH, barW, halfH * 2, 1);
        } else {
          ctx.rect(x, midY - halfH, barW, halfH * 2);
        }
        ctx.fill();
      }

      // 3. Magnetic Hover Hairline
      if (hoverX !== null) {
        ctx.fillStyle = accentSoft;
        ctx.fillRect(hoverX, rulerH, 1, H - rulerH);
      }

      // 4. Precision Playhead Needle + Circular Cap on Ruler Axis
      const clampedPlayX = Math.max(4, Math.min(W - 4, playX));
      ctx.fillStyle = accentSolid;
      ctx.fillRect(clampedPlayX - 1, rulerH, 2, H - rulerH);
      ctx.beginPath();
      ctx.arc(clampedPlayX, rulerH, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark ? "#0f172a" : "#ffffff";
      ctx.beginPath();
      ctx.arc(clampedPlayX, rulerH, 1.6, 0, Math.PI * 2);
      ctx.fill();
    },
    [peaks, currentTime, duration, isPlaying]
  );

  useEffect(() => {
    if (!isPlaying) {
      drawWaveform();
      return;
    }
    let alive = true;
    const loop = () => {
      if (!alive) return;
      const t = audioRef.current ? audioRef.current.currentTime : currentTime;
      setCurrentTime(t);
      drawWaveform(t);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      alive = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, drawWaveform]);

  useEffect(() => {
    drawWaveform();
    const onResize = () => drawWaveform();
    window.addEventListener("resize", onResize);
    const obs = new MutationObserver(() => drawWaveform());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    return () => {
      window.removeEventListener("resize", onResize);
      obs.disconnect();
    };
  }, [drawWaveform]);

  const handleCanvasMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    hoverRatioRef.current = ratio;
    const total = duration > 0 ? duration : audioRef.current?.duration || 0;
    setHoverInfo({
      ratio,
      xPx: Math.max(24, Math.min(rect.width - 24, ratio * rect.width)),
      timeSec: ratio * total,
    });
    drawWaveform();
  };

  const handleCanvasMouseLeave = () => {
    hoverRatioRef.current = null;
    setHoverInfo(null);
    drawWaveform();
  };

  const handleCanvasClick = (e) => {
    const audio = audioRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!audio || !rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const total = duration > 0 ? duration : audio.duration || 0;
    const nextT = total > 0 && Number.isFinite(total) ? ratio * total : null;
    if (audio.paused && !isConsentSatisfied) {
      setPendingConsentAction({ mode: "play", seekTime: nextT });
      return;
    }
    if (nextT !== null) {
      audio.currentTime = nextT;
      setCurrentTime(nextT);
      drawWaveform(nextT);
    }
    if (audio.paused) {
      startPlaybackDirect(nextT);
    }
  };

  const executeDownloadDirect = async (reasonOverride = "") => {
    if (!src || isDownloading) return;
    const safeName = String(downloadFilename || title || "cagri-kaydi")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 40);
    const filename = safeName.endsWith(".wav") ? safeName : `${safeName}.wav`;
    logInlineRecordingEvent("RECORDING_DOWNLOAD", reasonOverride, filename);
    setIsDownloading(true);
    try {
      let blob = blobRef.current;
      if (!blob) {
        const res = await fetch(src, { credentials: "include", headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        blob = await res.blob();
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      const a = document.createElement("a");
      a.href = src;
      a.download = filename;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownload = async () => {
    if (!src || isDownloading) return;
    if (!isConsentSatisfied) {
      setPendingConsentAction({ mode: "download" });
      return;
    }
    await executeDownloadDirect();
  };

  const remaining = Math.max(0, (duration || 0) - currentTime);

  return (
    <div className={`rounded-2xl bg-white dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3.5 pt-2.5 pb-2.5 space-y-2 ${className}`}>
      <audio
        ref={audioRef}
        src={audioPlaySrc}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          if (!isPlaying) setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      {/* Top Meta Row */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 truncate">
          {title || "Ses Kaydı"}
        </span>
        <span className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500 shrink-0 flex items-center gap-1">
          {isDecoding ? (
            <>
              <Loader2 size={10} className="animate-spin" />
              <span>Dalga analiz ediliyor...</span>
            </>
          ) : isRealWaveform ? (
            "Gerçek Ses Dalgası • WAV"
          ) : (
            "8 kHz PCM/WAV"
          )}
        </span>
      </div>

      {/* Style B Acoustic Precision Needle Canvas */}
      <div className="relative select-none">
        {hoverInfo && (
          <div
            style={{ left: `${hoverInfo.xPx}px` }}
            className="pointer-events-none absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[9.5px] font-mono font-extrabold shadow-md z-10 whitespace-nowrap"
          >
            {formatClock(hoverInfo.timeSec)}
          </div>
        )}
        <canvas
          ref={canvasRef}
          onMouseMove={handleCanvasMouseMove}
          onMouseLeave={handleCanvasMouseLeave}
          onClick={handleCanvasClick}
          className={`block w-full ${compact ? "h-20" : "h-24"} cursor-pointer rounded-xl`}
        />
      </div>

      {/* Clocks + Transport Controls */}
      <div className="flex items-center justify-between font-mono text-[10.5px] font-extrabold">
        <span className={text}>{formatClock(currentTime)}</span>
        <span className="text-slate-400 dark:text-slate-500">
          -{formatClock(remaining)} / {formatClock(duration)}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => skipBy(-10)}
            title="10 saniye geri sar"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-[10.5px] font-bold transition cursor-pointer"
          >
            <RotateCcw size={11} />
            <span>10s</span>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Duraklat" : "Oynat"}
            title={isPlaying ? "Duraklat" : "Oynat"}
            className={`h-9 w-9 rounded-full ${bg} ${hover} text-white shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer`}
          >
            {isPlaying ? (
              <Pause size={15} fill="currentColor" />
            ) : (
              <Play size={15} fill="currentColor" className="ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => skipBy(10)}
            title="10 saniye ileri sar"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-[10.5px] font-bold transition cursor-pointer"
          >
            <span>10s</span>
            <RotateCw size={11} />
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            title="Oynatma hızı (1x / 1.5x / 2x)"
            className={`ml-0.5 px-2 py-1 rounded-xl border text-[10.5px] font-extrabold transition cursor-pointer ${lightBg} ${text} ${borderLight} hover:opacity-90`}
          >
            {playbackRate}x
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              title={isMuted ? "Sesi Aç" : "Sessize Al"}
              className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              {isMuted || volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (v > 0 && isMuted) setIsMuted(false);
              }}
              className="w-14 accent-primary cursor-pointer"
              aria-label="Ses seviyesi"
            />
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading || !src}
            aria-label="Ses Kaydını İndir (WAV)"
            title="Ses Kaydını İndir (WAV)"
            className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${lightBg} ${text} ${borderLight} hover:opacity-90`}
          >
            {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          </button>
        </div>
      </div>
      <RecordingConsentModal
        isOpen={Boolean(pendingConsentAction)}
        mode={pendingConsentAction?.mode || "play"}
        callInfo={
          consentMeta
            ? {
                callId: consentMeta.callId,
                callerNumber: consentMeta.callerNumber,
                conversant: consentMeta.conversant,
                callDate: consentMeta.callDate,
                sourceReport: consentMeta.sourceReport || "CDR Raporu",
                segment: title || "Tüm Kayıt",
              }
            : null
        }
        onCancel={() => setPendingConsentAction(null)}
        onConfirm={(reason) => {
          const act = pendingConsentAction;
          setPendingConsentAction(null);
          setLocalConsented(true);
          setLocalConsentReason(reason || "");
          onConsentGranted?.(reason || "");
          if (act?.mode === "download") {
            executeDownloadDirect(reason || "");
          } else {
            logInlineRecordingEvent("RECORDING_PLAY", reason || "");
            startPlaybackDirect(act?.seekTime ?? null, reason || "");
          }
        }}
      />
    </div>
  );
}
