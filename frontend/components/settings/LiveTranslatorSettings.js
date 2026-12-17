import React, { useState, useEffect, useCallback } from "react";
import {
  Languages,
  Zap,
  ShieldCheck,
  Radio,
  Volume2,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Save,
  Sparkles,
  Wifi,
  Clock,
  Info,
  KeyRound,
} from "lucide-react";
import { useTheme } from "../../utils/theme";

const DEFAULT_CFG = {
  engine_mode: "classic",
  streaming_stt_provider: "auto",
  show_interim_captions: true,
  vad_silence_sec: 0.8,
  disclosure_enabled: true,
  disclosure_mode: "manual",
  disclosure_text_tr:
    "Bu çağrıda yapay zeka destekli canlı çeviri yapılmaktadır. Anlayışınız için teşekkür ederiz.",
  strip_fillers: true,
  formal_corporate_guard: true,
  has_elevenlabs_key: false,
  has_deepgram_key: false,
  has_gemini_key: false,
};

export default function LiveTranslatorSettings({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingWs, setTestingWs] = useState(false);
  const [wsTestResult, setWsTestResult] = useState(null);
  const [toast, setToast] = useState(null);
  const [canWrite, setCanWrite] = useState(true);

  const apiBase =
    typeof window !== "undefined"
      ? `${window.location.protocol}//${backendHost || window.location.host}`
      : "";

  const showToast = useCallback((type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    try {
      const permsRaw = localStorage.getItem("user_permissions");
      if (permsRaw) {
        const perms = JSON.parse(permsRaw);
        if (Array.isArray(perms) && perms.length > 0 && !perms.includes("*")) {
          const allowed =
            perms.includes("live_translator_settings:write") ||
            perms.includes("ai_task_routing:write");
          setCanWrite(allowed);
        }
      }
    } catch (_) {}
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/settings/live-translator`);
      if (res.ok) {
        const data = await res.json();
        setCfg((prev) => ({ ...prev, ...data }));
      }
    } catch (err) {
      console.error("[LiveTranslatorSettings] Load failed:", err);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async () => {
    if (!canWrite) return;
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/api/settings/live-translator`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engine_mode: cfg.engine_mode,
          streaming_stt_provider: cfg.streaming_stt_provider,
          show_interim_captions: cfg.show_interim_captions,
          vad_silence_sec: Number(cfg.vad_silence_sec || 0.8),
          disclosure_enabled: cfg.disclosure_enabled,
          disclosure_mode: cfg.disclosure_mode || "manual",
          disclosure_text_tr: cfg.disclosure_text_tr,
          strip_fillers: cfg.strip_fillers,
          formal_corporate_guard: cfg.formal_corporate_guard,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Kayıt başarısız");
      }
      const saved = await res.json();
      setCfg((prev) => ({ ...prev, ...saved }));
      showToast("success", "Canlı çeviri motor ayarları kaydedildi. Yeni çağrılarda hemen geçerli olur.");
    } catch (err) {
      showToast("error", err.message || "Ayarlar kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestWs = async () => {
    setTestingWs(true);
    setWsTestResult(null);
    try {
      const res = await fetch(`${apiBase}/api/settings/live-translator/test-ws`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          streaming_stt_provider: cfg.streaming_stt_provider,
        }),
      });
      const data = await res.json();
      setWsTestResult(data);
    } catch (err) {
      setWsTestResult({
        ok: false,
        detail: err?.message || "WebSocket test isteği başarısız oldu.",
      });
    } finally {
      setTestingWs(false);
    }
  };

  const isRealtime = cfg.engine_mode === "realtime_ws";
  const hasAnyStreamKey = cfg.has_elevenlabs_key || cfg.has_deepgram_key;

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center text-slate-500 text-sm gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Canlı çeviri ayarları yükleniyor...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700/80">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl ${lightBg} ${lightText} border ${borderLight} flex items-center justify-center`}>
            <Languages className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              Canlı Çeviri Motor & Akış Ayarları
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Web Telefon canlı çevirisinin Klasik (cümle bazlı) veya Realtime WebSocket (kelime kelime canlı akış) modunu yönetin.
            </p>
          </div>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm transition-all ${bg} ${hover} disabled:opacity-60`}
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? "Kaydediliyor..." : "Ayarları Kaydet"}
          </button>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            toast.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Mode Selection Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Radio className={`w-4 h-4 ${text}`} />
            Çalışma Motoru Seçimi
          </h3>
          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${lightBg} ${lightText} ${borderLight}`}>
            Aktif Mod: {isRealtime ? "Realtime WebSocket (Canlı Akış)" : "Klasik (Cümle Bazlı)"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Classic Card */}
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => setCfg((p) => ({ ...p, engine_mode: "classic" }))}
            className={`text-left p-4 rounded-2xl border-2 transition-all ${
              !isRealtime
                ? `${border} ${lightBg} ring-2 ${ring}`
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${!isRealtime ? `${bg} text-white` : "bg-slate-100 dark:bg-slate-700 text-slate-500"}`}>
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Klasik Mod (Cümle Bazlı)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mevcut Kararlı Yapı • Varsayılan
                  </div>
                </div>
              </div>
              {!isRealtime && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full text-white ${bg}`}>
                  SEÇİLİ
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Konuşma duraksadığında (Ritim ayarına göre 0.45–2.2 sn) cümleyi tek parça halinde metne döküp çevirir ve seslendirir. Bas-Konuş ve tüm mevcut ritim profilleriyle sıfır riskle çalışır.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
              <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                Yüksek Doğruluk
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                Bas-Konuş Destekli
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                ~1.5–2.5 sn Gecikme
              </span>
            </div>
          </button>

          {/* Realtime WebSocket Card */}
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => setCfg((p) => ({ ...p, engine_mode: "realtime_ws" }))}
            className={`text-left p-4 rounded-2xl border-2 transition-all ${
              isRealtime
                ? `${border} ${lightBg} ring-2 ${ring}`
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isRealtime ? `${bg} text-white` : "bg-slate-100 dark:bg-slate-700 text-slate-500"}`}>
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Realtime Canlı Akış (WebSocket)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Kelime Kelime Altyazı + Ultra Düşük Gecikme
                  </div>
                </div>
              </div>
              {isRealtime && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full text-white ${bg}`}>
                  SEÇİLİ
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Müşteri ve temsilci sesini 16kHz canlı WebSocket akışıyla ElevenLabs Scribe v2 Realtime / Deepgram Nova-3 motoruna iletir. Konuşurken kelime kelime canlı altyazı akar, cümle bittiği an ~0.8–1.2 sn içinde sesli çeviri karşı tarafa gider.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
              <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                Kelime Kelime Akış
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                Çift Yönlü Streaming
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                Otomatik Klasik Yedek
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Realtime WebSocket Provider & Tuning */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Wifi className={`w-4 h-4 ${text}`} />
              Realtime WebSocket Akış Motoru & Bağlantı Testi
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Realtime mod seçili olduğunda kullanılacak canlı STT akış sağlayıcısı ve sunucu VAD ayarları.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTestWs}
            disabled={testingWs}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${lightBg} ${lightText} ${borderLight} hover:opacity-90 disabled:opacity-60`}
          >
            {testingWs ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
            {testingWs ? "Test Ediliyor..." : "WebSocket Bağlantı Testi"}
          </button>
        </div>

        {/* Key Status Pills */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
            <KeyRound className="w-3.5 h-3.5" /> API Anahtar Durumu:
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-semibold border ${
              cfg.has_elevenlabs_key
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
            }`}
          >
            ElevenLabs Scribe v2: {cfg.has_elevenlabs_key ? "Hazır" : "Tanımlı Değil"}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-semibold border ${
              cfg.has_deepgram_key
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
            }`}
          >
            Deepgram Nova-3: {cfg.has_deepgram_key ? "Hazır" : "Tanımlı Değil"}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-semibold border ${
              cfg.has_gemini_key
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
            }`}
          >
            Gemini LLM Çeviri: {cfg.has_gemini_key ? "Hazır" : "Google Translate Yedek"}
          </span>
        </div>

        {isRealtime && !hasAnyStreamKey && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Realtime WebSocket modu için <strong>ElevenLabs</strong> veya <strong>Deepgram</strong> API anahtarı gerekir. Anahtar tanımlı değilse çağrı sırasında sistem otomatik olarak Klasik Moda düşer.
            </span>
          </div>
        )}

        {wsTestResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              wsTestResult.ok
                ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
                : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800"
            }`}
          >
            {wsTestResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-semibold">{wsTestResult.detail}</div>
              {wsTestResult.ok && (
                <div className="text-[11px] opacity-80 mt-0.5">
                  Sağlayıcı: {wsTestResult.provider} • Gecikme: {wsTestResult.latency_ms} ms
                </div>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Streaming STT Sağlayıcısı
            </label>
            <select
              disabled={!canWrite}
              value={cfg.streaming_stt_provider}
              onChange={(e) => setCfg((p) => ({ ...p, streaming_stt_provider: e.target.value }))}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/60 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2"
            >
              <option value="auto">Otomatik (Önce ElevenLabs Scribe v2, sonra Deepgram Nova-3)</option>
              <option value="elevenlabs_realtime">ElevenLabs Scribe v2 Realtime (Türkçe & Çok Dilli)</option>
              <option value="deepgram_realtime">Deepgram Nova-3 Streaming (Ultra Hızlı)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Cümle Bitiş Sessizlik Eşiği (Sunucu VAD)
              </label>
              <span className={`text-xs font-bold ${text}`}>{Number(cfg.vad_silence_sec || 0.8).toFixed(2)} sn</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.0"
              step="0.1"
              disabled={!canWrite}
              value={cfg.vad_silence_sec}
              onChange={(e) => setCfg((p) => ({ ...p, vad_silence_sec: parseFloat(e.target.value) }))}
              className="w-full accent-current"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
              <span>0.4 sn (Çok Hızlı)</span>
              <span>0.8 sn (Önerilen)</span>
              <span>2.0 sn (Uzun Okuma)</span>
            </div>
          </div>
        </div>

        {/* Toggle: Show Interim Captions */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/60">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Kelime Kelime Canlı Ara Altyazı (Interim Captions)
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Karşı taraf veya temsilci konuşurken cümle bitmeden metni anlık olarak sohbet penceresinde akıtır.
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              disabled={!canWrite}
              checked={!!cfg.show_interim_captions}
              onChange={(e) => setCfg((p) => ({ ...p, show_interim_captions: e.target.checked }))}
              className="sr-only peer"
            />
            <div className={`w-10 h-5 rounded-full transition-colors ${cfg.show_interim_captions ? bg : "bg-slate-300 dark:bg-slate-600"}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform mt-0.5 ${cfg.show_interim_captions ? "translate-x-5" : "translate-x-0.5"}`} />
            </div>
          </label>
        </div>
      </div>

      {/* Quality & Disclosure Settings (Applies to Both Modes) */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Sliders className={`w-4 h-4 ${text}`} />
            Ortak Çeviri Kalitesi & Bilgilendirme Anonsu (Her İki Modda Geçerli)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hem Klasik hem de Realtime WebSocket modunda kullanılan ortak kurumsal koruma ve giriş anonsu ayarları.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/60">
            <div className="pr-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Kurumsal Resmi Dil Koruması
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Kısa yanıtların (ör. &quot;Okay&quot;) uygunsuz/samimi ifadelere çevrilmesini engeller.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={!!cfg.formal_corporate_guard}
                onChange={(e) => setCfg((p) => ({ ...p, formal_corporate_guard: e.target.checked }))}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 rounded-full transition-colors ${cfg.formal_corporate_guard ? bg : "bg-slate-300 dark:bg-slate-600"}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform mt-0.5 ${cfg.formal_corporate_guard ? "translate-x-5" : "translate-x-0.5"}`} />
              </div>
            </label>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/60">
            <div className="pr-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Tereddüt Dolgu Seslerini Temizle
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                &quot;eee, ııı, mmm, uh, um&quot; seslerini çeviriden önce ayıklar.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={!!cfg.strip_fillers}
                onChange={(e) => setCfg((p) => ({ ...p, strip_fillers: e.target.checked }))}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 rounded-full transition-colors ${cfg.strip_fillers ? bg : "bg-slate-300 dark:bg-slate-600"}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform mt-0.5 ${cfg.strip_fillers ? "translate-x-5" : "translate-x-0.5"}`} />
              </div>
            </label>
          </div>
        </div>

        {/* Disclosure Announcement */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/60 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className={`w-4 h-4 ${text}`} />
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Müşteriye AI Çeviri Bilgilendirme Anonsu
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Manuel modda temsilci üst bardaki butonla ihtiyaç duyduğunda okutur; otomatik modda müşteri sustuğunda bir kez okunur.
                </div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={!!cfg.disclosure_enabled}
                onChange={(e) => setCfg((p) => ({ ...p, disclosure_enabled: e.target.checked }))}
                className="sr-only peer"
              />
              <div className={`w-10 h-5 rounded-full transition-colors ${cfg.disclosure_enabled ? bg : "bg-slate-300 dark:bg-slate-600"}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform mt-0.5 ${cfg.disclosure_enabled ? "translate-x-5" : "translate-x-0.5"}`} />
              </div>
            </label>
          </div>

          {cfg.disclosure_enabled && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Tetikleme Modu
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      id: "manual",
                      title: "Manuel (Önerilen)",
                      desc: "Temsilci üst bardaki \"Anons Gönder\" butonuna bastığında okunur; konuşmayı bölmez.",
                    },
                    {
                      id: "auto",
                      title: "Otomatik (İlk Seferde)",
                      desc: "Dil algılandığında müşteri konuşmuyorsa çağrı başına yalnızca bir kez okunur.",
                    },
                  ].map((opt) => {
                    const active = (cfg.disclosure_mode || "manual") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!canWrite}
                        onClick={() => setCfg((p) => ({ ...p, disclosure_mode: opt.id }))}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer disabled:opacity-60 ${
                          active
                            ? `${lightBg} ${borderLight} ${text}`
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="text-[11px] font-bold">{opt.title}</div>
                        <div className="text-[10px] opacity-80 mt-0.5 leading-snug">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Anons Metni (Türkçe kaynak — müşterinin diline otomatik çevrilir)
                </label>
                <textarea
                  rows={2}
                  disabled={!canWrite}
                  value={cfg.disclosure_text_tr}
                  onChange={(e) => setCfg((p) => ({ ...p, disclosure_text_tr: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Seslendirme (TTS) profili ve AI Asistan ses bağlantısı <strong>Yapay Zeka &gt; AI Görev & Model Yönlendirme</strong> ekranından yönetilir; her iki mod da orada seçilen sesi kullanır.
          </span>
        </div>
      </div>
    </div>
  );
}
