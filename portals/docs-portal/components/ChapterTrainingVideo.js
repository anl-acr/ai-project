import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  PlayCircle,
  Download,
  Globe,
  Gauge,
  Clock,
  HardDrive,
  ChevronDown,
  ChevronUp,
  Film,
  AlertCircle,
  Sparkles
} from "lucide-react";

const SPEED_OPTIONS = [1, 1.25, 1.5, 2];

export default function ChapterTrainingVideo({ chapter, video }) {
  const videoRef = useRef(null);
  const availableLangs = ["tr", "en"].filter((l) => Boolean(video?.[l]?.src));
  const [lang, setLang] = useState(() => (availableLangs.includes("tr") ? "tr" : availableLangs[0] || "tr"));
  const [speed, setSpeed] = useState(1);
  const [collapsed, setCollapsed] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("nornia_docs_video_lang");
    if (saved && availableLangs.includes(saved)) {
      setLang(saved);
    } else if (!availableLangs.includes(lang) && availableLangs.length > 0) {
      setLang(availableLangs[0]);
    }
    setHasStarted(false);
    setLoadError(false);
  }, [chapter?.id, video?.slug]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, lang]);

  if (!video || availableLangs.length === 0) return null;

  const active = video[lang] || video[availableLangs[0]];
  const isEn = lang === "en";
  const posterSrc = video.poster || chapter?.screenshots?.[0]?.src || "";

  const handleLangSwitch = (nextLang) => {
    if (nextLang === lang || !video[nextLang]) return;
    const wasPlaying = videoRef.current && !videoRef.current.paused;
    setLang(nextLang);
    setLoadError(false);
    setHasStarted(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("nornia_docs_video_lang", nextLang);
    }
    if (wasPlaying) {
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.playbackRate = speed;
          videoRef.current.play().catch(() => {});
        }
      }, 120);
    }
  };

  const handleStartOverlayClick = () => {
    if (!videoRef.current) return;
    videoRef.current.playbackRate = speed;
    videoRef.current.play().catch(() => {});
    setHasStarted(true);
  };

  return (
    <section
      id="egitim-videosu"
      className="no-print rounded-3xl overflow-hidden bg-gradient-to-br from-white via-emerald-50/40 to-indigo-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/35 border border-emerald-200/80 dark:border-emerald-500/25 shadow-sm"
    >
      {/* Top Studio Header Bar */}
      <div className="px-5 sm:px-6 py-4 border-b border-emerald-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Film size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider">
                <Sparkles size={10} />
                {isEn ? "Interactive Video Guide • HD" : "Eğitim Videosu • HD"}
              </span>
              {active.duration && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <Clock size={11} />
                  {active.duration}
                </span>
              )}
              {active.sizeMb && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  <HardDrive size={11} />
                  {active.sizeMb}
                </span>
              )}
            </div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight mt-0.5 truncate">
              {active.title}
            </h2>
          </div>
        </div>

        {/* Right Controls: Language Toggle + Download + Collapse */}
        <div className="flex flex-wrap items-center gap-2">
          {/* TR / EN Language Switcher */}
          {availableLangs.length > 1 && (
            <div
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700"
              role="group"
              aria-label="Video dili"
            >
              <button
                type="button"
                onClick={() => handleLangSwitch("tr")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  lang === "tr"
                    ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Globe size={12} />
                <span>Türkçe</span>
              </button>
              <button
                type="button"
                onClick={() => handleLangSwitch("en")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  lang === "en"
                    ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Globe size={12} />
                <span>English</span>
              </button>
            </div>
          )}

          {/* Direct Download Button */}
          <a
            href={active.src}
            download={active.downloadName || `nornia-${video.slug}-${lang}.mp4`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs transition"
            title={isEn ? "Download MP4 video for offline viewing" : "Videoyu MP4 olarak bilgisayarına indir"}
          >
            <Download size={13} />
            <span>{isEn ? "Download MP4" : "Videoyu İndir"}</span>
          </a>

          {/* Collapse / Expand */}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            title={collapsed ? "Videoyu Genişlet" : "Videoyu Daralt"}
            aria-label={collapsed ? "Videoyu Genişlet" : "Videoyu Daralt"}
          >
            {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>
      </div>

      {/* Collapsible Video Body */}
      {!collapsed && (
        <div className="p-4 sm:p-5 space-y-3.5">
          {active.description && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {active.description}
            </p>
          )}

          {/* Cinema Video Frame */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800/90 shadow-md aspect-[16/10]">
            {!loadError ? (
              <>
                <video
                  ref={videoRef}
                  key={active.src}
                  src={active.src}
                  poster={posterSrc}
                  controls
                  preload="metadata"
                  playsInline
                  controlsList="nodownload"
                  onPlay={() => setHasStarted(true)}
                  onError={() => setLoadError(true)}
                  className="w-full h-full object-contain bg-slate-950"
                />

                {/* Elegant Play Overlay before first play */}
                {!hasStarted && (
                  <button
                    type="button"
                    onClick={handleStartOverlayClick}
                    className="group absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/45 hover:bg-slate-950/35 backdrop-blur-[1px] transition cursor-pointer"
                    aria-label={isEn ? "Play training video" : "Eğitim videosunu oynat"}
                  >
                    <span className="w-16 h-16 rounded-full bg-emerald-500 group-hover:bg-emerald-400 group-hover:scale-105 text-white flex items-center justify-center shadow-xl ring-4 ring-emerald-400/30 transition">
                      <Play size={28} className="fill-white ml-1" />
                    </span>
                    <span className="px-3.5 py-1.5 rounded-full bg-slate-900/85 border border-white/15 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
                      <PlayCircle size={14} className="text-emerald-400" />
                      <span>
                        {isEn
                          ? `Watch in English (${active.duration || "HD"})`
                          : `Türkçe İzle (${active.duration || "HD"})`}
                      </span>
                    </span>
                  </button>
                )}
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 gap-2.5 text-slate-300">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                  <AlertCircle size={22} />
                </div>
                <div className="text-sm font-extrabold text-white">
                  {isEn ? "Video file is being published" : "Video dosyası sunucuya henüz yüklenmemiş"}
                </div>
                <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                  {isEn
                    ? `Expected static file: ${active.src}. Sync videos to /var/www/nornia-docs/videos/ on the panel server.`
                    : `Beklenen dosya: ${active.src}. Panel sunucusuna video senkronizasyonu tamamlandığında burada doğrudan oynatılacaktır.`}
                </p>
              </div>
            )}
          </div>

          {/* Bottom Playback Speed & Info Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                <Gauge size={13} className="text-emerald-600 dark:text-emerald-400" />
                <span>{isEn ? "Playback Speed:" : "Oynatma Hızı:"}</span>
              </span>
              <div className="inline-flex items-center gap-1">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setSpeed(rate)}
                    className={`px-2 py-0.5 rounded-lg font-mono font-extrabold text-[11px] transition cursor-pointer ${
                      speed === rate
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400"
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>

            <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {isEn
                ? "1440×900 HD • Synchronized voiceover & subtitles • Privacy-masked numbers"
                : "1440×900 HD • Senkron seslendirme & altyazı • Maskeli telefon numaraları"}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
