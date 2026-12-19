import React, { useState, useRef, useEffect, useMemo } from "react";
import { Play, Pause, Volume2, Download, Loader2 } from "lucide-react";
import { useTheme } from "../../utils/theme";

const DEFAULT_WAVEFORM_BARS = [
  3, 5, 8, 4, 6, 9, 7, 3, 5, 8, 6, 4, 7, 9, 5, 3, 6, 8, 4, 7, 5, 9, 6, 3, 7, 8,
  4, 6, 5, 9, 7, 4, 8, 6, 3, 5, 9, 7, 4, 6,
];

const SPEED_STEPS = [1, 1.5, 2];

// In-memory cache of real decoded studio peaks keyed by src URL
const _STUDIO_PEAKS_CACHE = new Map();

function buildStudioFallbackPeaks(seedStr, count = 72) {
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
    const phrase = 0.22 + 0.62 * Math.abs(Math.sin(i * 0.22 + (s % 5)));
    const pause = (i > count * 0.34 && i < count * 0.40) || (i > count * 0.68 && i < count * 0.73) ? 0.22 : 1;
    out[i] = Math.max(0.12, Math.min(0.96, phrase * pause * (0.45 + 0.55 * r)));
  }
  return out;
}

function decodeRealPeaks(audioBuffer, targetBars = 72) {
  const chData = audioBuffer.getChannelData(0);
  const totalSamples = chData.length;
  if (!totalSamples) return null;
  const blockSize = Math.max(1, Math.floor(totalSamples / targetBars));
  const peaks = new Array(targetBars);
  let maxPeak = 0.001;
  for (let i = 0; i < targetBars; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    const stride = Math.max(1, Math.floor((end - start) / 96));
    let sumSq = 0;
    let localPeak = 0;
    let count = 0;
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(chData[j]);
      if (v > localPeak) localPeak = v;
      sumSq += v * v;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const val = rms * 0.65 + localPeak * 0.35;
    peaks[i] = val;
    if (val > maxPeak) maxPeak = val;
  }
  for (let i = 0; i < targetBars; i++) {
    const norm = peaks[i] / maxPeak;
    peaks[i] = Math.max(0.08, Math.min(0.98, Math.pow(norm, 0.72)));
  }
  return peaks;
}

function parseInitialDurationSeconds(val) {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return val;
  }
  if (typeof val === "string" && val.trim()) {
    const parts = val.trim().split(":").map((n) => Number(n));
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && Number.isFinite(parts[2])) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    const asNum = Number(val);
    if (Number.isFinite(asNum) && asNum > 0) return asNum;
  }
  return 0;
}

export function formatWaveformDuration(sec) {
  const n = Number(sec || 0);
  if (!Number.isFinite(n) || n <= 0) return "00:00";
  const total = Math.max(0, Math.round(n));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function buildSafeDownloadName(downloadFilename, title, src) {
  if (downloadFilename && String(downloadFilename).trim()) {
    return String(downloadFilename).trim();
  }
  let ext = "wav";
  try {
    const cleanUrl = String(src || "").split("?")[0];
    const m = cleanUrl.match(/\.([a-z0-9]{2,5})$/i);
    if (m && m[1]) ext = m[1].toLowerCase();
  } catch {
    // ignore
  }
  const base = String(title || "ses-kaydi")
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${base || "ses-kaydi"}.${ext}`;
}

export default function WaveformAudioPlayer({
  src,
  initialDuration = 0,
  autoPlay = false,
  onPlay,
  onDurationLoaded,
  size = "md",
  barCount = 36,
  className = "",
  title = "Ses Kaydı",
  showDownload = true,
  downloadFilename = "",
  showSpeed,
  variant = "classic",
}) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const audioRef = useRef(null);
  const instanceIdRef = useRef(`wf_${Math.random().toString(36).slice(2, 10)}`);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => parseInitialDurationSeconds(initialDuration));
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isDownloading, setIsDownloading] = useState(false);

  const isStudio = variant === "studio";
  const isSmall = size === "sm";
  const shouldShowSpeed = typeof showSpeed === "boolean" ? showSpeed : !isSmall;
  const studioBarCount = Math.max(40, Math.min(96, Number(barCount) || 72));
  const [studioPeaks, setStudioPeaks] = useState(() => {
    if (!isStudio) return null;
    if (src && _STUDIO_PEAKS_CACHE.has(`${src}::${studioBarCount}`)) {
      return _STUDIO_PEAKS_CACHE.get(`${src}::${studioBarCount}`);
    }
    return buildStudioFallbackPeaks(src || title, studioBarCount);
  });

  useEffect(() => {
    if (!isStudio || !src) return;
    const cacheKey = `${src}::${studioBarCount}`;
    if (_STUDIO_PEAKS_CACHE.has(cacheKey)) {
      setStudioPeaks(_STUDIO_PEAKS_CACHE.get(cacheKey));
      return;
    }
    setStudioPeaks(buildStudioFallbackPeaks(src || title, studioBarCount));
    let cancelled = false;
    (async () => {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const headers = {};
        try {
          const tok =
            localStorage.getItem("nornia_auth_token") ||
            sessionStorage.getItem("nornia_auth_token") ||
            localStorage.getItem("token") ||
            "";
          if (tok) headers["Authorization"] = `Bearer ${tok}`;
          const tid = localStorage.getItem("active_tenant_id") || "";
          if (tid) headers["X-Tenant-ID"] = tid;
        } catch {}
        const res = await fetch(src, { credentials: "include", headers });
        if (!res.ok || cancelled) return;
        const arrBuf = await res.arrayBuffer();
        if (cancelled || !arrBuf.byteLength) return;
        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
          const peaks = decodeRealPeaks(decoded, studioBarCount);
          if (!cancelled && peaks) {
            _STUDIO_PEAKS_CACHE.set(cacheKey, peaks);
            setStudioPeaks(peaks);
          }
          if (!cancelled && decoded?.duration && Number.isFinite(decoded.duration)) {
            setDuration((prev) => (prev > 0 ? prev : decoded.duration));
            if (typeof onDurationLoaded === "function") {
              onDurationLoaded(Math.round(decoded.duration));
            }
          }
        } finally {
          ctx.close().catch(() => {});
        }
      } catch {
        // Fallback envelope stays visible silently if browser cannot decode
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isStudio, src, studioBarCount]);

  useEffect(() => {
    const parsed = parseInitialDurationSeconds(initialDuration);
    if (parsed > 0 && duration <= 0) {
      setDuration(parsed);
    }
  }, [initialDuration]);

  const bars = useMemo(() => {
    const count = Math.max(12, Math.min(54, Number(barCount) || 36));
    const seedStr = String(src || title || "aida");
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) {
      hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
    }
    const result = [];
    for (let i = 0; i < count; i++) {
      const base = DEFAULT_WAVEFORM_BARS[(i + (hash % 11)) % DEFAULT_WAVEFORM_BARS.length];
      result.push(base);
    }
    return result;
  }, [src, title, barCount]);

  useEffect(() => {
    const handleGlobalPlay = (e) => {
      if (e?.detail?.id && e.detail.id !== instanceIdRef.current) {
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        setIsPlaying(false);
      }
    };
    window.addEventListener("aida-waveform-play", handleGlobalPlay);
    return () => {
      window.removeEventListener("aida-waveform-play", handleGlobalPlay);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setPlaybackRate(1);
    const parsed = parseInitialDurationSeconds(initialDuration);
    setDuration(parsed > 0 ? parsed : 0);
    if (autoPlay && src && audioRef.current) {
      const timer = setTimeout(() => {
        if (!audioRef.current) return;
        window.dispatchEvent(
          new CustomEvent("aida-waveform-play", { detail: { id: instanceIdRef.current } })
        );
        audioRef.current
          .play()
          .then(() => {
            setIsPlaying(true);
            if (typeof onPlay === "function") onPlay();
          })
          .catch(() => setIsPlaying(false));
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [src, autoPlay]);

  const togglePlay = (e) => {
    if (e) e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !src) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    window.dispatchEvent(
      new CustomEvent("aida-waveform-play", { detail: { id: instanceIdRef.current } })
    );
    audio.playbackRate = playbackRate;
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
        if (typeof onPlay === "function") onPlay();
      })
      .catch(() => {
        setIsPlaying(false);
      });
  };

  const handleCycleSpeed = (e) => {
    e.stopPropagation();
    const curIdx = SPEED_STEPS.indexOf(playbackRate);
    const nextRate = SPEED_STEPS[(curIdx + 1) % SPEED_STEPS.length];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleSeek = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const totalDur = duration > 0 ? duration : audio.duration || 0;
    if (totalDur > 0 && Number.isFinite(totalDur)) {
      audio.currentTime = ratio * totalDur;
      setCurrentTime(audio.currentTime);
    }
    if (!isPlaying) {
      togglePlay();
    }
  };

  const handleDownload = async (e) => {
    e.stopPropagation();
    if (!src || isDownloading) return;
    const fname = buildSafeDownloadName(downloadFilename, title, src);
    setIsDownloading(true);
    try {
      const headers = {};
      try {
        const tok = localStorage.getItem("token") || localStorage.getItem("authToken") || "";
        if (tok) headers["Authorization"] = `Bearer ${tok}`;
        const tid = localStorage.getItem("active_tenant_id") || localStorage.getItem("tenant_id") || "";
        if (tid) headers["X-Tenant-ID"] = tid;
      } catch {
        // ignore storage errors
      }
      const res = await fetch(src, { credentials: "include", headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    } catch {
      const a = document.createElement("a");
      a.href = src;
      a.download = fname;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setIsDownloading(false);
    }
  };

  const totalDur = duration > 0 ? duration : 0;
  const progressRatio = totalDur > 0 ? Math.min(1, currentTime / totalDur) : 0;

  const btnSizeClass = isSmall ? "w-[32px] h-[32px]" : "w-[38px] h-[38px]";
  const waveHeightClass = isSmall ? "h-6" : "h-8";

  if (isStudio) {
    const activePeaks = Array.isArray(studioPeaks) && studioPeaks.length > 0
      ? studioPeaks
      : buildStudioFallbackPeaks(src || title, studioBarCount);
    const hasProgress = currentTime > 0 && totalDur > 0;
    const headPct = Math.max(0, Math.min(100, progressRatio * 100));

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`group flex items-center gap-3 min-w-0 overflow-hidden px-3 py-2 rounded-2xl border transition-all ${
          isPlaying
            ? `${borderLight} ${lightBg}`
            : "bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
        } ${className}`}
      >
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          className="hidden"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
              if (typeof onDurationLoaded === "function") {
                onDurationLoaded(Math.round(d));
              }
            }
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime || 0);
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0 && d !== duration) {
              setDuration(d);
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? `${title} duraklat` : `${title} dinle`}
          title={isPlaying ? "Duraklat" : "Dinle"}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-sm transition-transform active:scale-95 cursor-pointer ${bg} ${hover} text-white`}
        >
          {isPlaying ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" className="ml-0.5" />
          )}
        </button>

        {/* High-density responsive studio waveform with live playhead */}
        <div
          onClick={handleSeek}
          title="İstediğiniz saniyeye atlamak için dalga üzerine tıklayın"
          className="relative flex items-center gap-[2px] h-9 flex-1 min-w-0 overflow-hidden px-0.5 cursor-pointer select-none"
        >
          {hasProgress && (
            <div
              className={`pointer-events-none absolute top-0 bottom-0 w-[2px] ${bg} z-10`}
              style={{ left: `${headPct.toFixed(2)}%` }}
            >
              <div
                className={`w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900 border-2 ${border} -ml-[4px] -mt-0.5 shadow-sm`}
              />
            </div>
          )}
          {activePeaks.map((amp, i) => {
            const barRatio = i / activePeaks.length;
            const isPassed = hasProgress && barRatio <= progressRatio;
            return (
              <div
                key={i}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  isPassed ? bg : "bg-slate-300/90 dark:bg-slate-700"
                }`}
                style={{ height: `${Math.max(14, Math.round(amp * 96))}%` }}
              />
            );
          })}
        </div>

        {/* Crisp non-wrapping clock & speed control */}
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <span className="font-mono text-xs tabular-nums tracking-tight">
            <span className={`font-extrabold ${text}`}>{formatWaveformDuration(currentTime)}</span>
            <span className="text-slate-400 dark:text-slate-500"> / {formatWaveformDuration(totalDur)}</span>
          </span>

          {shouldShowSpeed && (
            <button
              type="button"
              onClick={handleCycleSpeed}
              title="Oynatma hızını değiştir (1x / 1.5x / 2x)"
              className={`px-2 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${lightBg} ${text} ${borderLight} hover:opacity-90`}
            >
              {playbackRate}x
            </button>
          )}

          {showDownload && src && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              aria-label={`${title} ses kaydını indir`}
              title="Ses Kaydını İndir (WAV)"
              className={`h-8 w-8 rounded-xl border ${borderLight} ${lightBg} ${text} hover:opacity-90 flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer disabled:opacity-50`}
            >
              {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`group flex items-center gap-2 min-w-0 overflow-hidden px-3 py-1.5 rounded-2xl bg-white/90 dark:bg-slate-900/75 border ${
        isPlaying ? borderLight : "border-slate-200/80 dark:border-slate-700/60"
      } shadow-xs hover:border-slate-300 dark:hover:border-slate-600 transition-all ${className}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
            if (typeof onDurationLoaded === "function") {
              onDurationLoaded(Math.round(d));
            }
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0 && d !== duration) {
            setDuration(d);
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? `${title} duraklat` : `${title} dinle`}
        title={isPlaying ? "Duraklat" : "Dinle"}
        className={`${btnSizeClass} rounded-full flex items-center justify-center shrink-0 shadow-sm transition-transform active:scale-95 cursor-pointer ${bg} ${hover} text-white`}
      >
        {isPlaying ? (
          <Pause size={isSmall ? 13 : 15} fill="currentColor" />
        ) : (
          <Play size={isSmall ? 14 : 16} fill="currentColor" className="ml-0.5" />
        )}
      </button>

      <div
        onClick={handleSeek}
        title="İstediğiniz saniyeye gitmek için tıklayın"
        className={`flex items-center justify-between ${waveHeightClass} flex-1 min-w-[70px] overflow-hidden mx-0.5 cursor-pointer select-none`}
      >
        {bars.map((h, i) => {
          const barRatio = i / bars.length;
          const isPassed = currentTime > 0 && totalDur > 0 && barRatio <= progressRatio;
          return (
            <div
              key={i}
              className={`w-[3px] mx-[1px] rounded-full shrink-0 ${bg} transition-all duration-150`}
              style={{
                height: `${Math.max(20, h * 10)}%`,
                opacity: isPassed ? 0.95 : isPlaying ? 0.34 : 0.26,
              }}
            />
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
        <span className={`text-[10.5px] font-bold ${text} font-mono tracking-tight`}>
          {formatWaveformDuration(currentTime)}
          <span className="opacity-45 mx-0.5">/</span>
          {formatWaveformDuration(totalDur)}
        </span>

        {shouldShowSpeed && (
          <button
            type="button"
            onClick={handleCycleSpeed}
            title="Oynatma hızını değiştir (1x / 1.5x / 2x)"
            className={`px-1.5 py-0.5 rounded-lg text-[9.5px] font-extrabold border transition cursor-pointer ${lightBg} ${text} ${borderLight} hover:opacity-90`}
          >
            {playbackRate}x
          </button>
        )}

        {!isSmall && (
          <Volume2 size={14} className={`${text} opacity-75 shrink-0`} aria-hidden="true" />
        )}

        {showDownload && src && (
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            aria-label={`${title} ses kaydını indir`}
            title="Ses Kaydını İndir (WAV)"
            className={`${
              isSmall ? "h-7 w-7" : "h-8 w-8"
            } rounded-xl border ${borderLight} ${lightBg} ${text} hover:opacity-90 flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer disabled:opacity-50`}
          >
            {isDownloading ? (
              <Loader2 size={isSmall ? 12 : 14} className="animate-spin" />
            ) : (
              <Download size={isSmall ? 12 : 14} />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
