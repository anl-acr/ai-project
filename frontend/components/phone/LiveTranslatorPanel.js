import React, { useState, useEffect, useRef } from "react";
import {
  Languages,
  Radio,
  Loader2,
  X,
  Trash2,
  User,
  Volume2,
  VolumeX,
  Keyboard,
  Sparkles,
  Headphones,
  PhoneOutgoing,
  AlertTriangle,
  Mic,
  Send,
  Minus,
  Plus,
  ArrowDown,
  Settings,
  Megaphone,
  Check
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { webphoneManager } from "../../utils/webphoneManager";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";

const SUPPORTED_LANGUAGES = [
  { code: "auto", label: "Otomatik Algıla (Auto)", flag: "🌐", speechLang: "en-US" },
  { code: "en", label: "İngilizce (EN)", flag: "🇬🇧", speechLang: "en-US" },
  { code: "de", label: "Almanca (DE)", flag: "🇩🇪", speechLang: "de-DE" },
  { code: "ru", label: "Rusça (RU)", flag: "🇷🇺", speechLang: "ru-RU" },
  { code: "ar", label: "Arapça (AR)", flag: "🇸🇦", speechLang: "ar-SA" },
  { code: "fr", label: "Fransızca (FR)", flag: "🇫🇷", speechLang: "fr-FR" },
  { code: "es", label: "İspanyolca (ES)", flag: "🇪🇸", speechLang: "es-ES" },
  { code: "it", label: "İtalyanca (IT)", flag: "🇮🇹", speechLang: "it-IT" },
  { code: "nl", label: "Felemenkçe (NL)", flag: "🇳🇱", speechLang: "nl-NL" }
];

const TTS_OUTPUT_MODES = [
  {
    id: "customer_only",
    label: "Sadece Müşteri",
    icon: PhoneOutgoing,
    desc: "Çevrilen sesi sadece hattaki müşteri duysun (sizin kulaklığınıza gelmez)"
  },
  {
    id: "both",
    label: "Müşteri + Ben",
    icon: Volume2,
    desc: "Çevrilen sesi hem hattaki müşteri hem siz duyun"
  },
  {
    id: "agent_only",
    label: "Sadece Ben",
    icon: Headphones,
    desc: "Çevrilen sesi sadece siz duyun (müşteriye gitmez - ön dinleme)"
  }
];

const CUSTOMER_AUDIO_MODES = [
  {
    id: "original",
    label: "Orijinal",
    icon: Volume2,
    desc: "Müşterinin orijinal sesi olduğu gibi duyulur; Türkçe çeviri ekranda metin olarak akar"
  },
  {
    id: "original_plus_tr",
    label: "Orijinal + TR",
    icon: Headphones,
    desc: "Müşteri sesi arka planda kısık duyulur, Türkçe sesli çeviri kulaklığınıza okunur ve metin akışı devam eder"
  },
  {
    id: "tr_only",
    label: "Sadece TR",
    icon: Languages,
    desc: "Müşterinin yabancı sesi kulaklığınızda susturulur; sadece Türkçe sesli çeviriyi duyarsınız ve metin akışı devam eder"
  }
];

const SPEECH_PACE_PROFILES = [
  {
    id: "natural",
    label: "Doğal (0.75 sn)",
    desc: "Cümleleri eşzamanlı parçalayarak düşük gecikmeyle karşıya aktarır (önerilen)",
    customerPauseMs: 700,
    customerSoftMs: 4200,
    customerHardMs: 7500,
    agentPauseMs: 750,
    agentSoftMs: 2800,
    agentHardMs: 5500
  },
  {
    id: "fast",
    label: "Hızlı (0.5 sn)",
    desc: "Anlık simultane tercüme ve kısa soru-cevap için en düşük gecikme",
    customerPauseMs: 450,
    customerSoftMs: 2600,
    customerHardMs: 4500,
    agentPauseMs: 500,
    agentSoftMs: 2000,
    agentHardMs: 3800
  },
  {
    id: "long_read",
    label: "Uzun Okuma (1.8 sn)",
    desc: "Sözleşme, KVKK ve uzun metin okumalarında duraksamaları tolere eder",
    customerPauseMs: 1000,
    customerSoftMs: 7500,
    customerHardMs: 13000,
    agentPauseMs: 1800,
    agentSoftMs: 12000,
    agentHardMs: 20000
  },
  {
    id: "manual_ptt",
    label: "Bas-Konuş (Manuel)",
    desc: "Temsilci 'Kayda Başla' diyip bitirince gönderir; arada istediği kadar duraksayabilir",
    customerPauseMs: 800,
    customerSoftMs: 5000,
    customerHardMs: 9000,
    agentPauseMs: 999999,
    agentSoftMs: 999999,
    agentHardMs: 60000
  }
];

function downsampleFloat32ToInt16(float32Buf, srcRate, targetRate = 16000) {
  if (!float32Buf || float32Buf.length === 0) return new Int16Array(0);
  if (srcRate === targetRate) {
    const out = new Int16Array(float32Buf.length);
    for (let i = 0; i < float32Buf.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Buf[i] || 0));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = srcRate / targetRate;
  const newLength = Math.max(1, Math.round(float32Buf.length / ratio));
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = Math.min(float32Buf.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, float32Buf[srcIdx] || 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function computeInt16Stats(samples) {
  const len = samples.length;
  if (!len) return { rms: 0, peak: 0 };
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const v = samples[i];
    const absV = v < 0 ? -v : v;
    if (absV > peak) peak = absV;
    sumSq += v * v;
  }
  return {
    rms: Math.sqrt(sumSq / len),
    peak
  };
}

function encodeInt16ChunksToWavBase64(chunks, totalSamples, sampleRate = 16000) {
  const byteLen = 44 + totalSamples * 2;
  const buffer = new ArrayBuffer(byteLen);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalSamples * 2, true);

  const pcmView = new Int16Array(buffer, 44, totalSamples);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    pcmView.set(chunks[i], offset);
    offset += chunks[i].length;
  }

  const bytes = new Uint8Array(buffer);
  const step = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += step) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
  }
  return typeof window !== "undefined" ? window.btoa(parts.join("")) : "";
}

function encodeInt16ChunksToPcmBase64(chunks, totalSamples) {
  if (!chunks || !chunks.length || !totalSamples) return "";
  const merged = new Int16Array(totalSamples);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    merged.set(chunks[i], offset);
    offset += chunks[i].length;
  }
  const bytes = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
  const step = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += step) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
  }
  return typeof window !== "undefined" ? window.btoa(parts.join("")) : "";
}

export default function LiveTranslatorPanel({
  backendHost = "localhost:8000",
  callId = null,
  callStatus = "Idle",
  canLiveTranslate = true,
  canVoiceInterpret = true,
  isActiveInstance = true,
  isPanelOpen = true,
  fullHeight = false,
  compactPip = false,
  hideCloseButton = false,
  onClose = null
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();

  const [customerLang, setCustomerLang] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("aida_translator_customer_lang");
      if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
        return saved;
      }
    }
    return "auto";
  });
  const [detectedCustomerLang, setDetectedCustomerLang] = useState("");
  const [agentLang] = useState("tr");

  const [isListeningCustomer, setIsListeningCustomer] = useState(false);
  const [isCustomerSpeaking, setIsCustomerSpeaking] = useState(false);
  const [isAgentSpeaking, setIsAgentSpeaking] = useState(false);
  const [isPipTranslatorTakingOver, setIsPipTranslatorTakingOver] = useState(false);
  const effectiveIsActiveInstance = compactPip
    ? isActiveInstance
    : Boolean(isActiveInstance && !isPipTranslatorTakingOver);
  const [items, setItems] = useState(() => {
    if (typeof window !== "undefined" && callId && window.__aidaLiveTranslatorCache?.[callId]) {
      return [...window.__aidaLiveTranslatorCache[callId]];
    }
    return [];
  });
  const [processingCustomerChunk, setProcessingCustomerChunk] = useState(false);
  const [processingAgentSpeech, setProcessingAgentSpeech] = useState(false);
  const [translatorNotice, setTranslatorNotice] = useState(null); // { type: "error" | "warning", text: string } | null

  // Voice Interpreter (Auto TTS), Customer->Agent Audio Mode (original / original_plus_tr / tr_only), TTS Audio Routing Target & Type-to-Speak modes
  const [autoVoiceTts, setAutoVoiceTts] = useState(false);
  const [customerAudioMode, setCustomerAudioMode] = useState(() => {
    if (typeof window !== "undefined") {
      const savedMode = window.localStorage.getItem("aida_translator_customer_audio_mode");
      if (savedMode === "original" || savedMode === "original_plus_tr" || savedMode === "tr_only") {
        return savedMode;
      }
      if (window.localStorage.getItem("aida_translator_customer_tts") === "true") {
        return "original_plus_tr";
      }
    }
    return "original";
  });
  const customerVoiceTts = customerAudioMode === "original_plus_tr" || customerAudioMode === "tr_only";
  const [ttsOutputMode, setTtsOutputMode] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("aida_translator_tts_target");
      if (saved === "customer_only" || saved === "both" || saved === "agent_only") {
        return saved;
      }
    }
    return "customer_only";
  });
  const [speechPaceMode, setSpeechPaceMode] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("aida_translator_speech_pace");
      if (SPEECH_PACE_PROFILES.some((p) => p.id === saved)) {
        return saved;
      }
    }
    return "natural";
  });
  const [isManualPttRecording, setIsManualPttRecording] = useState(false);
  const [manualPttSec, setManualPttSec] = useState(0);
  const [showTextInput, setShowTextInput] = useState(true);
  const [manualTrText, setManualTrText] = useState("");
  const [sendingManualText, setSendingManualText] = useState(false);
  const [playingTtsId, setPlayingTtsId] = useState(null);
  const [fontSizePx, setFontSizePx] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = parseInt(window.localStorage.getItem("aida_translator_font_size") || "", 10);
      if (!Number.isNaN(saved) && saved >= 5 && saved <= 24) {
        return saved;
      }
    }
    return 14;
  });
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsWrapRef = useRef(null);

  // Tenant-wide Live Translator Engine Config (Classic vs Realtime WebSocket Streaming)
  const [engineConfig, setEngineConfig] = useState({
    engine_mode: "classic",
    streaming_stt_provider: "auto",
    show_interim_captions: true,
    vad_silence_sec: 0.8,
    disclosure_enabled: true,
    disclosure_mode: "manual"
  });
  const [realtimeFallbackToClassic, setRealtimeFallbackToClassic] = useState(false);
  const [wsConnectionState, setWsConnectionState] = useState("idle"); // "idle" | "connecting" | "connected" | "fallback"
  const [liveCustomerDraft, setLiveCustomerDraft] = useState(null);
  const [liveAgentDraft, setLiveAgentDraft] = useState(null);
  const [reviewBeforeSend, setReviewBeforeSend] = useState(() => {
    try {
      const saved = window.localStorage.getItem("aida_translator_review_before_send");
      return saved === null ? true : saved === "true";
    } catch (_) {
      return true;
    }
  });
  const reviewBeforeSendRef = useRef(reviewBeforeSend);
  const previousPaceModeRef = useRef(SPEECH_PACE_PROFILES[0]?.id || "natural");
  const [pendingAgentDraft, setPendingAgentDraft] = useState(null);
  const [sendingDraft, setSendingDraft] = useState(false);
  const [isSendingDisclosure, setIsSendingDisclosure] = useState(false);
  const [disclosureSentForCall, setDisclosureSentForCall] = useState(false);
  const isRealtimeWsActive = engineConfig.engine_mode === "realtime_ws" && !realtimeFallbackToClassic;

  const engineConfigRef = useRef(engineConfig);
  const isRealtimeWsActiveRef = useRef(isRealtimeWsActive);
  const realtimeWsRef = useRef(null);
  const realtimeWsReadyRef = useRef(false);
  const realtimePingRef = useRef(null);
  const pcmBatchRef = useRef({ customer: [], customerLen: 0, agent: [], agentLen: 0 });

  // Continuous WebAudio VAD Streamer refs
  const customerVadRef = useRef(null);
  const agentVadRef = useRef(null);
  const streamPollIntervalRef = useRef(null);
  const agentFallbackMicStreamRef = useRef(null);

  // Non-dropping parallel request & ordered UI commit refs
  const activeCustomerReqsRef = useRef(0);
  const activeAgentReqsRef = useRef(0);
  const customerOrderChainRef = useRef(Promise.resolve());
  const agentOrderChainRef = useRef(Promise.resolve());
  // Independent full-duplex playback chains so customer->agent TR audio and agent->customer target audio never block each other
  const agentToCustomerTtsChainRef = useRef(Promise.resolve());
  const customerToAgentTtsChainRef = useRef(Promise.resolve());

  const feedContainerRef = useRef(null);
  const feedEndRef = useRef(null);
  const isPinnedToBottomRef = useRef(true);
  const lastCustomerTextRef = useRef("");
  const lastCustomerTextAtRef = useRef(0);
  const lastAgentTextRef = useRef("");
  const lastAgentTextAtRef = useRef(0);
  const recentCustomerContextRef = useRef([]);
  const recentAgentContextRef = useRef([]);
  const lastDetectedCustomerLangRef = useRef("");
  const isListeningCustomerRef = useRef(false);
  const customerLangRef = useRef(customerLang);
  const autoVoiceTtsRef = useRef(autoVoiceTts);
  const customerAudioModeRef = useRef(customerAudioMode);
  const customerVoiceTtsRef = useRef(customerVoiceTts);
  const ttsOutputModeRef = useRef(ttsOutputMode);
  const speechPaceModeRef = useRef(speechPaceMode);
  const isManualPttRecordingRef = useRef(false);
  const manualPttTimerRef = useRef(null);
  const isPlayingCustomerLineTtsRef = useRef(false);
  const isPlayingHeadsetTtsRef = useRef(false);
  const isPanelOpenRef = useRef(isPanelOpen);
  const callIdRef = useRef(callId);
  const prevCallIdRef = useRef(callId);
  const announcedCallsRef = useRef(new Set());
  const announcingCallKeyRef = useRef("");

  const getGlobalDisclosedSet = () => {
    if (typeof window !== "undefined") {
      if (!(window.__aidaDisclosedCalls instanceof Set)) {
        window.__aidaDisclosedCalls = new Set();
      }
      return window.__aidaDisclosedCalls;
    }
    return announcedCallsRef.current;
  };
  const hasDisclosedCall = (key) => {
    if (!key) return false;
    return getGlobalDisclosedSet().has(key) || announcedCallsRef.current.has(key);
  };
  const markDisclosedCall = (key) => {
    if (!key) return;
    const gSet = getGlobalDisclosedSet();
    if (gSet.size > 80) gSet.clear();
    gSet.add(key);
    announcedCallsRef.current.add(key);
    setDisclosureSentForCall(true);
  };

  useEffect(() => {
    reviewBeforeSendRef.current = reviewBeforeSend;
    try {
      window.localStorage.setItem("aida_translator_review_before_send", String(reviewBeforeSend));
    } catch (_) {}
  }, [reviewBeforeSend]);

  const API_BASE = getApiBaseUrl(backendHost);

  const resolveEffectiveTargetLang = () => {
    const cur = customerLangRef.current || customerLang;
    if (cur && cur !== "auto") return cur;
    if (lastDetectedCustomerLangRef.current && lastDetectedCustomerLangRef.current !== "tr") {
      return lastDetectedCustomerLangRef.current;
    }
    return "en";
  };

  const effectiveTargetCode =
    customerLang === "auto"
      ? detectedCustomerLang && detectedCustomerLang !== "tr"
        ? detectedCustomerLang
        : "en"
      : customerLang;

  const selectedCustomerLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === effectiveTargetCode) ||
    SUPPORTED_LANGUAGES.find((l) => l.code === customerLang) ||
    SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    engineConfigRef.current = engineConfig;
  }, [engineConfig]);

  useEffect(() => {
    isRealtimeWsActiveRef.current = isRealtimeWsActive;
  }, [isRealtimeWsActive]);

  // Fetch tenant-level Live Translator engine config (Classic vs Realtime WS)
  useEffect(() => {
    if (!isPanelOpen) return;
    let cancelled = false;
    tenantFetch(`${API_BASE}/api/settings/live-translator`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setEngineConfig((prev) => ({
          ...prev,
          engine_mode: data.engine_mode === "realtime_ws" ? "realtime_ws" : "classic",
          streaming_stt_provider: data.streaming_stt_provider || "auto",
          show_interim_captions: data.show_interim_captions !== false,
          vad_silence_sec: Number(data.vad_silence_sec || 0.8),
          disclosure_enabled: data.disclosure_enabled !== false,
          disclosure_mode: data.disclosure_mode === "auto" ? "auto" : "manual"
        }));
        if (data.engine_mode === "realtime_ws") {
          setRealtimeFallbackToClassic(false);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [API_BASE, isPanelOpen]);

  useEffect(() => {
    callIdRef.current = callId;
    if (callId && prevCallIdRef.current && callId !== prevCallIdRef.current) {
      // New call started: clear previous call's conversation history & detected language
      setItems([]);
      setLiveCustomerDraft(null);
      setLiveAgentDraft(null);
      setDetectedCustomerLang("");
      setTranslatorNotice(null);
      setRealtimeFallbackToClassic(false);
      lastCustomerTextRef.current = "";
      lastAgentTextRef.current = "";
      recentCustomerContextRef.current = [];
      recentAgentContextRef.current = [];
      lastDetectedCustomerLangRef.current = "";
      isManualPttRecordingRef.current = false;
      setIsManualPttRecording(false);
      setManualPttSec(0);
      setPendingAgentDraft(null);
    }
    const cKey = String(callId || "live-active-call");
    setDisclosureSentForCall(hasDisclosedCall(cKey));
    if (callId) {
      prevCallIdRef.current = callId;
    }
  }, [callId]);

  useEffect(() => {
    isPanelOpenRef.current = isPanelOpen;
  }, [isPanelOpen]);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const targetDoc = settingsWrapRef.current?.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!targetDoc) return;
    const handleOutside = (ev) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(ev.target)) {
        setIsSettingsOpen(false);
      }
    };
    targetDoc.addEventListener("mousedown", handleOutside);
    return () => targetDoc.removeEventListener("mousedown", handleOutside);
  }, [isSettingsOpen]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("aida_translator_font_size", String(fontSizePx));
      } catch (e) {}
    }
  }, [fontSizePx]);

  useEffect(() => {
    if (items.length === 0 && !liveCustomerDraft && !liveAgentDraft) {
      setHasUnreadBelow(false);
      isPinnedToBottomRef.current = true;
      return;
    }
    if (isPinnedToBottomRef.current) {
      feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
      setHasUnreadBelow(false);
    } else if (items.length > 0) {
      setHasUnreadBelow(true);
    }
  }, [items.length, liveCustomerDraft?.originalText, liveAgentDraft?.originalText]);

  const handleFeedScroll = () => {
    const el = feedContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const pinned = distFromBottom <= 72;
    isPinnedToBottomRef.current = pinned;
    if (pinned) {
      setHasUnreadBelow(false);
    }
  };

  const scrollToLatestMessage = () => {
    isPinnedToBottomRef.current = true;
    setHasUnreadBelow(false);
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    isListeningCustomerRef.current = isListeningCustomer;
  }, [isListeningCustomer]);

  useEffect(() => {
    customerLangRef.current = customerLang;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("aida_translator_customer_lang", customerLang);
      } catch (e) {}
    }
  }, [customerLang]);

  useEffect(() => {
    customerAudioModeRef.current = customerAudioMode;
    const isTrAudioEnabled = customerAudioMode === "original_plus_tr" || customerAudioMode === "tr_only";
    customerVoiceTtsRef.current = isTrAudioEnabled;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("aida_translator_customer_audio_mode", customerAudioMode);
        window.localStorage.setItem("aida_translator_customer_tts", isTrAudioEnabled ? "true" : "false");
      } catch (e) {}
    }
  }, [customerAudioMode]);

  // Apply customer raw audio volume to agent's headset (1.0 = original, 0.25 = original+TR background, 0.0 = TR-only mute)
  useEffect(() => {
    if (callStatus === "InCall" && effectiveIsActiveInstance && isPanelOpen && canVoiceInterpret) {
      if (customerAudioMode === "tr_only") {
        webphoneManager.setRemoteAudioBaseVolume(0.0);
      } else if (customerAudioMode === "original_plus_tr") {
        webphoneManager.setRemoteAudioBaseVolume(0.25);
      } else {
        webphoneManager.setRemoteAudioBaseVolume(1.0);
      }
    } else if (!isPipTranslatorTakingOver) {
      webphoneManager.setRemoteAudioBaseVolume(1.0);
      webphoneManager.setRemoteAudioDucking(false);
    }
  }, [customerAudioMode, callStatus, effectiveIsActiveInstance, isPanelOpen, canVoiceInterpret, isPipTranslatorTakingOver]);

  useEffect(() => {
    ttsOutputModeRef.current = ttsOutputMode;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("aida_translator_tts_target", ttsOutputMode);
      } catch (e) {}
    }
  }, [ttsOutputMode]);

  useEffect(() => {
    speechPaceModeRef.current = speechPaceMode;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("aida_translator_speech_pace", speechPaceMode);
      } catch (e) {}
    }
    if (speechPaceMode !== "manual_ptt" && isManualPttRecordingRef.current) {
      isManualPttRecordingRef.current = false;
      setIsManualPttRecording(false);
      setManualPttSec(0);
      if (manualPttTimerRef.current) {
        clearInterval(manualPttTimerRef.current);
        manualPttTimerRef.current = null;
      }
      if (agentVadRef.current?.resetManualPtt) {
        agentVadRef.current.resetManualPtt();
      }
    }
  }, [speechPaceMode]);

  // Ensure only ONE VAD instance runs when PiP Translator takes over from the main tab
  useEffect(() => {
    if (typeof window === "undefined" || compactPip) return;
    const handlePipTakeover = (e) => {
      setIsPipTranslatorTakingOver(Boolean(e?.detail?.active));
    };
    window.addEventListener("WEBPHONE_PIP_TRANSLATOR_STATE", handlePipTakeover);
    return () => window.removeEventListener("WEBPHONE_PIP_TRANSLATOR_STATE", handlePipTakeover);
  }, [compactPip]);

  useEffect(() => {
    autoVoiceTtsRef.current = autoVoiceTts;
    if (callStatus === "InCall" && effectiveIsActiveInstance && isPanelOpen) {
      webphoneManager.setRawMicSuppressed(autoVoiceTts && ttsOutputMode !== "agent_only");
    } else if (!isPipTranslatorTakingOver) {
      webphoneManager.setRawMicSuppressed(false);
    }
  }, [autoVoiceTts, ttsOutputMode, callStatus, effectiveIsActiveInstance, isPanelOpen, isPipTranslatorTakingOver]);

  // Sync translation items & settings across multiple mounted panels (e.g. AgentWebphoneTab and CallChatWidget)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSyncItem = (e) => {
      const item = e?.detail;
      if (!item || !item.id) return;
      setItems((prev) => (prev.some((x) => x.id === item.id) ? prev : [...prev, item]));
    };
    const handleSyncSettings = (e) => {
      const d = e?.detail;
      if (!d) return;
      if (d.customerLang) setCustomerLang(d.customerLang);
      if (typeof d.autoVoiceTts === "boolean") setAutoVoiceTts(d.autoVoiceTts);
      if (d.customerAudioMode === "original" || d.customerAudioMode === "original_plus_tr" || d.customerAudioMode === "tr_only") {
        setCustomerAudioMode(d.customerAudioMode);
      } else if (typeof d.customerVoiceTts === "boolean") {
        setCustomerAudioMode(d.customerVoiceTts ? "original_plus_tr" : "original");
      }
      if (d.ttsOutputMode) setTtsOutputMode(d.ttsOutputMode);
      if (d.speechPaceMode && SPEECH_PACE_PROFILES.some((p) => p.id === d.speechPaceMode)) {
        setSpeechPaceMode(d.speechPaceMode);
      }
    };
    window.addEventListener("LIVE_TRANSLATOR_SYNC_ITEM", handleSyncItem);
    window.addEventListener("LIVE_TRANSLATOR_SYNC_SETTINGS", handleSyncSettings);
    return () => {
      window.removeEventListener("LIVE_TRANSLATOR_SYNC_ITEM", handleSyncItem);
      window.removeEventListener("LIVE_TRANSLATOR_SYNC_SETTINGS", handleSyncSettings);
    };
  }, []);

  const broadcastSettingPatch = (patch) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("LIVE_TRANSLATOR_SYNC_SETTINGS", { detail: patch }));
    }
  };

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopAllVadListeners();
      if (realtimePingRef.current) {
        clearInterval(realtimePingRef.current);
        realtimePingRef.current = null;
      }
      if (realtimeWsRef.current) {
        try {
          realtimeWsRef.current.close();
        } catch (e) {}
        realtimeWsRef.current = null;
      }
      realtimeWsReadyRef.current = false;
      webphoneManager.setRemoteAudioBaseVolume(1.0);
      webphoneManager.setRemoteAudioDucking(false);
      webphoneManager.setRawMicSuppressed(false);
    };
  }, []);

  // Push live setting updates over open Realtime WebSocket
  useEffect(() => {
    const ws = realtimeWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(
        JSON.stringify({
          type: "config",
          call_id: callId || null,
          customer_lang: customerLang,
          customer_tts: Boolean(canVoiceInterpret && customerVoiceTts),
          agent_tts: Boolean(canVoiceInterpret && autoVoiceTts),
          vad_silence_sec: Number(engineConfig.vad_silence_sec || 0.8)
        })
      );
    } catch (e) {}
  }, [callId, customerLang, customerVoiceTts, autoVoiceTts, canVoiceInterpret, engineConfig.vad_silence_sec]);

  // Realtime WebSocket dual-lane streaming connection (ONLY active when engine_mode === "realtime_ws")
  useEffect(() => {
    const shouldRunWs =
      isRealtimeWsActive &&
      callStatus === "InCall" &&
      effectiveIsActiveInstance &&
      isPanelOpen &&
      (canLiveTranslate || canVoiceInterpret);

    if (!shouldRunWs) {
      if (realtimePingRef.current) {
        clearInterval(realtimePingRef.current);
        realtimePingRef.current = null;
      }
      if (realtimeWsRef.current) {
        try {
          realtimeWsRef.current.close();
        } catch (e) {}
        realtimeWsRef.current = null;
      }
      realtimeWsReadyRef.current = false;
      pcmBatchRef.current = { customer: [], customerLen: 0, agent: [], agentLen: 0 };
      setLiveCustomerDraft(null);
      setLiveAgentDraft(null);
      if (!realtimeFallbackToClassic) {
        setWsConnectionState("idle");
      }
      return;
    }

    let disposed = false;
    setWsConnectionState("connecting");

    const wsProtocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsHost = backendHost || (typeof window !== "undefined" ? window.location.host : "localhost:8000");
    const wsTid = (typeof window !== "undefined" && localStorage.getItem("active_tenant_id")) || "tenant-default";
    const wsUid = (typeof window !== "undefined" && localStorage.getItem("current_user_id")) || "admin";
    const wsTok =
      (typeof window !== "undefined" &&
        (sessionStorage.getItem("nornia_auth_token") || localStorage.getItem("nornia_auth_token"))) ||
      "";
    const qs = new URLSearchParams({
      tenant_id: wsTid,
      user_id: wsUid,
      customer_lang: customerLangRef.current || "auto"
    });
    if (callIdRef.current) qs.set("call_id", String(callIdRef.current));
    if (wsTok) qs.set("token", wsTok);

    const wsUrl = `${wsProtocol}//${wsHost}/api/ws/live-translator?${qs.toString()}`;
    let ws = null;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      console.warn("[LiveTranslator WS] Cannot open socket, falling back to Classic:", err);
      setRealtimeFallbackToClassic(true);
      setWsConnectionState("fallback");
      return;
    }
    realtimeWsRef.current = ws;

    ws.onopen = () => {
      if (disposed) {
        try {
          ws.close();
        } catch (e) {}
        return;
      }
      realtimeWsReadyRef.current = true;
      setWsConnectionState("connected");
      try {
        ws.send(
          JSON.stringify({
            type: "config",
            call_id: callIdRef.current || null,
            customer_lang: customerLangRef.current || "auto",
            customer_tts: Boolean(canVoiceInterpret && customerVoiceTtsRef.current),
            agent_tts: Boolean(canVoiceInterpret && autoVoiceTtsRef.current),
            vad_silence_sec: Number(engineConfigRef.current?.vad_silence_sec || 0.8)
          })
        );
      } catch (e) {}
      if (realtimePingRef.current) clearInterval(realtimePingRef.current);
      realtimePingRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "ping" }));
          } catch (e) {}
        }
      }, 25000);
    };

    ws.onmessage = async (event) => {
      if (disposed) return;
      let msg = null;
      try {
        msg = JSON.parse(event.data);
      } catch (e) {
        return;
      }
      if (!msg || !msg.type) return;

      if (msg.type === "partial") {
        if (!engineConfigRef.current?.show_interim_captions) return;
        const role =
          msg.role === "agent" || msg.direction === "agent_to_customer" ? "agent" : "customer";
        if (role === "customer") {
          setIsCustomerSpeaking(true);
          setLiveCustomerDraft({
            originalText: msg.original_text || "",
            translatedText: msg.translated_text || "",
            sourceLang: msg.source_lang || lastDetectedCustomerLangRef.current || "en"
          });
        } else {
          setIsAgentSpeaking(true);
          setLiveAgentDraft({
            originalText: msg.original_text || "",
            translatedText: msg.translated_text || "",
            targetLang: msg.target_lang || resolveEffectiveTargetLang()
          });
        }
        return;
      }

      if (msg.type === "final") {
        const role =
          msg.role === "agent" || msg.direction === "agent_to_customer" ? "agent" : "customer";
        if (role === "customer") {
          setLiveCustomerDraft(null);
          setIsCustomerSpeaking(false);
          if (msg.detected_lang && msg.detected_lang !== "tr" && msg.detected_lang !== "auto") {
            lastDetectedCustomerLangRef.current = msg.detected_lang;
            setDetectedCustomerLang(msg.detected_lang);
          }
        } else {
          setLiveAgentDraft(null);
          setIsAgentSpeaking(false);
        }

        const newItem = {
          id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          direction: msg.direction || (role === "customer" ? "customer_to_agent" : "agent_to_customer"),
          sourceLang: msg.source_lang || (role === "customer" ? "en" : "tr"),
          targetLang: msg.target_lang || (role === "customer" ? "tr" : resolveEffectiveTargetLang()),
          originalText: msg.original_text || "",
          translatedText: msg.translated_text || "",
          providerUsed: msg.provider_used || "realtime_ws",
          latencyMs: Number(msg.latency_ms || 0),
          timings: msg.timings || null,
          ttsAudioBase64: msg.tts_audio_base64 || "",
          ttsMimeType: msg.tts_mime_type || "audio/mpeg",
          timestamp: new Date().toLocaleTimeString("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
          })
        };
        emitLiveTurn(newItem);

        if (msg.tts_audio_base64) {
          if (role === "customer" && canVoiceInterpret && customerVoiceTtsRef.current) {
            playTtsIntoCall(
              msg.tts_audio_base64,
              msg.tts_mime_type || "audio/mpeg",
              newItem.id,
              "agent_only",
              true
            );
          } else if (role === "agent" && canVoiceInterpret && autoVoiceTtsRef.current) {
            const callKey = String(callIdRef.current || "live-active-call");
            if (
              engineConfigRef.current?.disclosure_mode === "auto" &&
              !hasDisclosedCall(callKey) &&
              announcingCallKeyRef.current !== callKey
            ) {
              await triggerCustomerDisclosureAnnouncement(newItem.targetLang || resolveEffectiveTargetLang());
            }
            playTtsIntoCall(msg.tts_audio_base64, msg.tts_mime_type || "audio/mpeg", newItem.id);
          }
        }
        return;
      }

      if (msg.type === "fallback_classic") {
        console.warn("[LiveTranslator WS] Server requested Classic fallback:", msg.reason);
        realtimeWsReadyRef.current = false;
        setLiveCustomerDraft(null);
        setLiveAgentDraft(null);
        setRealtimeFallbackToClassic(true);
        setWsConnectionState("fallback");
        setTranslatorNotice({
          type: "warning",
          text: msg.reason || "Realtime WebSocket akışı başlatılamadı; otomatik olarak Klasik Moda geçildi."
        });
        try {
          ws.close();
        } catch (e) {}
      }
    };

    ws.onerror = () => {
      if (disposed) return;
      realtimeWsReadyRef.current = false;
      setLiveCustomerDraft(null);
      setLiveAgentDraft(null);
      setRealtimeFallbackToClassic(true);
      setWsConnectionState("fallback");
    };

    ws.onclose = () => {
      realtimeWsReadyRef.current = false;
      if (realtimePingRef.current) {
        clearInterval(realtimePingRef.current);
        realtimePingRef.current = null;
      }
      if (!disposed) {
        setLiveCustomerDraft(null);
        setLiveAgentDraft(null);
        setRealtimeFallbackToClassic(true);
        setWsConnectionState("fallback");
      }
    };

    return () => {
      disposed = true;
      realtimeWsReadyRef.current = false;
      if (realtimePingRef.current) {
        clearInterval(realtimePingRef.current);
        realtimePingRef.current = null;
      }
      if (realtimeWsRef.current === ws) {
        realtimeWsRef.current = null;
      }
      try {
        ws.close();
      } catch (e) {}
    };
  }, [
    isRealtimeWsActive,
    callStatus,
    effectiveIsActiveInstance,
    isPanelOpen,
    canLiveTranslate,
    canVoiceInterpret,
    backendHost
  ]);

  // Start continuous VAD capture strictly when call is established ("InCall"), active instance AND panel is open
  useEffect(() => {
    if (callStatus !== "InCall" || !effectiveIsActiveInstance || !isPanelOpen) {
      stopAllVadListeners();
      if (!isPipTranslatorTakingOver) {
        webphoneManager.setRawMicSuppressed(false);
      }
    } else if (canLiveTranslate || canVoiceInterpret) {
      startAllVadListeners();
      webphoneManager.setRawMicSuppressed(autoVoiceTtsRef.current && ttsOutputModeRef.current !== "agent_only");
    }
  }, [callStatus, canLiveTranslate, canVoiceInterpret, effectiveIsActiveInstance, isPanelOpen, isPipTranslatorTakingOver]);

  const emitLiveTurn = (newItem) => {
    setItems((prev) => {
      if (prev.some((x) => x.id === newItem.id)) return prev;
      const next = [...prev, newItem];
      if (typeof window !== "undefined" && callIdRef.current) {
        window.__aidaLiveTranslatorCache = window.__aidaLiveTranslatorCache || {};
        window.__aidaLiveTranslatorCache[callIdRef.current] = next.slice(-80);
      }
      return next;
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("LIVE_TRANSLATOR_SYNC_ITEM", { detail: newItem }));
      if (newItem.direction === "system_disclosure") return;
      const speaker = newItem.direction === "customer_to_agent" ? "customer" : "human";
      const displayLine =
        speaker === "customer"
          ? newItem.translatedText || newItem.originalText
          : newItem.originalText || newItem.translatedText;
      window.dispatchEvent(
        new CustomEvent("LIVE_TRANSLATION_TURN", {
          detail: {
            speaker,
            text: displayLine
          }
        })
      );
    }
  };

  /**
   * Builds a continuous zero-gap WebAudio 16kHz PCM Voice Activity Detector (VAD) on a MediaStream.
   * Flushes natural phrases within ~380ms of pause (or ~1.9s micro-pause during continuous speech),
   * completely eliminating 3-second blind window delays and silent API calls.
   */
  const createVadStreamNode = (stream, role = "customer") => {
    if (typeof window === "undefined" || !stream) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const tracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
    const activeTrack = tracks.find((t) => t.readyState === "live") || tracks[0];
    if (!activeTrack) return null;

    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const singleTrackStream = new MediaStream([activeTrack]);
    const source = ctx.createMediaStreamSource(singleTrackStream);
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const silentGain = ctx.createGain();
    // Tiny non-zero gain keeps Chromium pulling RTP frames continuously without audible bleed
    silentGain.gain.value = 0.00001;

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    const preRollMaxFrames = 8; // ~340ms pre-roll so initial consonants are never clipped
    let preRoll = [];
    let activeChunks = [];
    let activeSamples = 0;
    let isSpeaking = false;
    let consecutiveVoiceFrames = 0;
    let resumeVoiceFrames = 0;
    let voicedMs = 0;
    let silenceMs = 0;
    let utteranceMs = 0;
    let noiseFloor = role === "customer" ? 110 : 85;
    let speakingUiState = false;

    const updateSpeakingBadge = (val) => {
      if (speakingUiState !== val) {
        speakingUiState = val;
        if (role === "customer") {
          setIsCustomerSpeaking(val);
        } else {
          setIsAgentSpeaking(val);
        }
      }
    };

    const flushUtterance = (keepTailFrames = 2) => {
      if (activeChunks.length === 0 || activeSamples < 4000 || voicedMs < 260) {
        activeChunks = [];
        activeSamples = 0;
        isSpeaking = false;
        voicedMs = 0;
        silenceMs = 0;
        utteranceMs = 0;
        consecutiveVoiceFrames = 0;
        resumeVoiceFrames = 0;
        updateSpeakingBadge(false);
        return;
      }

      const chunksToEncode = activeChunks;
      const samplesToEncode = activeSamples;
      const tail = keepTailFrames > 0 ? chunksToEncode.slice(-keepTailFrames) : [];

      preRoll = tail;
      activeChunks = [];
      activeSamples = 0;
      isSpeaking = false;
      voicedMs = 0;
      silenceMs = 0;
      utteranceMs = 0;
      consecutiveVoiceFrames = 0;
      resumeVoiceFrames = 0;
      updateSpeakingBadge(false);

      const wavB64 = encodeInt16ChunksToWavBase64(chunksToEncode, samplesToEncode, 16000);
      if (!wavB64) return;

      if (role === "customer") {
        dispatchCustomerWavBase64(wavB64);
      } else {
        dispatchAgentWavBase64(wavB64);
      }
    };

    const flushManualPtt = (shouldSend = true) => {
      const chunksToEncode = activeChunks;
      const samplesToEncode = activeSamples;
      activeChunks = [];
      activeSamples = 0;
      preRoll = [];
      isSpeaking = false;
      voicedMs = 0;
      silenceMs = 0;
      utteranceMs = 0;
      consecutiveVoiceFrames = 0;
      if (!shouldSend || chunksToEncode.length === 0 || samplesToEncode < 1600) {
        return;
      }
      const wavB64 = encodeInt16ChunksToWavBase64(chunksToEncode, samplesToEncode, 16000);
      if (wavB64 && role === "agent") {
        dispatchAgentWavBase64(wavB64);
      }
    };

    processor.onaudioprocess = (ev) => {
      if (!isListeningCustomerRef.current) return;

      // Prevent agent room microphone from re-transcribing local TTS speaker monitor or headset playback
      if (
        role === "agent" &&
        (isPlayingHeadsetTtsRef.current ||
          (isPlayingCustomerLineTtsRef.current && ttsOutputModeRef.current !== "customer_only"))
      ) {
        return;
      }

      // Skip agent mic if agent muted their phone line
      if (role === "agent" && !activeTrack.enabled) {
        if (isSpeaking && speechPaceModeRef.current !== "manual_ptt") flushUtterance(0);
        return;
      }

      const inputData = ev.inputBuffer.getChannelData(0);
      const srcRate = ev.inputBuffer.sampleRate || ctx.sampleRate || 48000;
      const pcm16 = downsampleFloat32ToInt16(inputData, srcRate, 16000);
      if (!pcm16.length) return;

      // Realtime WebSocket Streaming Path (when admin enabled Realtime WS mode & socket is open)
      // Manual Push-to-Talk always keeps its dedicated single-utterance collector untouched.
      if (
        isRealtimeWsActiveRef.current &&
        realtimeWsReadyRef.current &&
        realtimeWsRef.current?.readyState === WebSocket.OPEN &&
        !(role === "agent" && speechPaceModeRef.current === "manual_ptt")
      ) {
        const b = pcmBatchRef.current;
        const arrKey = role === "agent" ? "agent" : "customer";
        const lenKey = role === "agent" ? "agentLen" : "customerLen";
        b[arrKey].push(pcm16);
        b[lenKey] += pcm16.length;
        // Stream ~100ms (1600 samples @ 16kHz) chunks for low-latency word-by-word captions
        if (b[lenKey] >= 1600) {
          const b64 = encodeInt16ChunksToPcmBase64(b[arrKey], b[lenKey]);
          b[arrKey] = [];
          b[lenKey] = 0;
          if (b64) {
            try {
              realtimeWsRef.current.send(
                JSON.stringify({
                  type: "audio",
                  role,
                  pcm16_b64: b64
                })
              );
            } catch (e) {}
          }
        }
        return;
      }

      const frameMs = (pcm16.length / 16000) * 1000;

      // Manual Push-to-Talk mode for Agent: record continuously while active, never auto-split on pauses
      if (role === "agent" && speechPaceModeRef.current === "manual_ptt") {
        if (!isManualPttRecordingRef.current) {
          return;
        }
        activeChunks.push(pcm16);
        activeSamples += pcm16.length;
        utteranceMs += frameMs;
        voicedMs += frameMs;
        if (utteranceMs >= 60000) {
          // Safety cap at 60s to bound memory
          isManualPttRecordingRef.current = false;
          setIsManualPttRecording(false);
          setManualPttSec(0);
          if (manualPttTimerRef.current) {
            clearInterval(manualPttTimerRef.current);
            manualPttTimerRef.current = null;
          }
          flushManualPtt(true);
        }
        return;
      }

      const { rms, peak } = computeInt16Stats(pcm16);

      const minRms = role === "customer" ? 210 : 270;
      const minPeak = role === "customer" ? 650 : 820;
      const hasVoice =
        rms > Math.max(minRms, noiseFloor * 2.3) &&
        peak > Math.max(minPeak, noiseFloor * 3.9);

      // Adapt ambient noise floor during non-voice frames so fan/room hum never traps the VAD
      if (!hasVoice && rms < noiseFloor * 1.9) {
        const alpha = isSpeaking ? 0.015 : 0.04;
        noiseFloor = Math.max(45, Math.min(420, noiseFloor * (1 - alpha) + rms * alpha));
      }

      if (!isSpeaking) {
        preRoll.push(pcm16);
        if (preRoll.length > preRollMaxFrames) {
          preRoll.shift();
        }
        if (hasVoice) {
          consecutiveVoiceFrames += 1;
          if (consecutiveVoiceFrames >= 2 || rms > Math.max(440, noiseFloor * 3.5)) {
            isSpeaking = true;
            activeChunks = [...preRoll];
            activeSamples = activeChunks.reduce((acc, c) => acc + c.length, 0);
            preRoll = [];
            voicedMs = frameMs * consecutiveVoiceFrames;
            utteranceMs = (activeSamples / 16000) * 1000;
            silenceMs = 0;
            resumeVoiceFrames = 0;
            updateSpeakingBadge(true);
          }
        } else {
          consecutiveVoiceFrames = 0;
        }
        return;
      }

      // Currently inside an active speech segment
      activeChunks.push(pcm16);
      activeSamples += pcm16.length;
      utteranceMs += frameMs;

      if (hasVoice) {
        voicedMs += frameMs;
        // Hysteresis: once silence started (>=140ms), ignore single-frame clicks/breaths; require 2 real speech frames or strong speech to reset silence
        if (silenceMs >= 140) {
          resumeVoiceFrames += 1;
          if (resumeVoiceFrames >= 2 || rms > Math.max(460, noiseFloor * 3.3)) {
            silenceMs = 0;
            resumeVoiceFrames = 0;
          } else {
            silenceMs += frameMs;
          }
        } else {
          silenceMs = 0;
          resumeVoiceFrames = 0;
        }
      } else {
        resumeVoiceFrames = 0;
        silenceMs += frameMs;
      }

      const paceCfg =
        SPEECH_PACE_PROFILES.find((p) => p.id === speechPaceModeRef.current) || SPEECH_PACE_PROFILES[0];
      const pauseFlushMs = role === "customer" ? paceCfg.customerPauseMs : paceCfg.agentPauseMs;
      const softClauseMs = role === "customer" ? paceCfg.customerSoftMs : paceCfg.agentSoftMs;
      const hardMaxMs = role === "customer" ? paceCfg.customerHardMs : paceCfg.agentHardMs;

      if (silenceMs >= pauseFlushMs) {
        flushUtterance(1);
      } else if (utteranceMs >= softClauseMs && silenceMs >= 200) {
        // Natural clause boundary split during prolonged continuous speech
        flushUtterance(2);
      } else if (utteranceMs >= hardMaxMs) {
        flushUtterance(2);
      }
    };

    return {
      trackId: activeTrack.id,
      track: activeTrack,
      flushNow: () => {
        if (isSpeaking && voicedMs >= 220) {
          flushUtterance(0);
        }
      },
      flushManualPtt,
      resetManualPtt: () => flushManualPtt(false),
      flushAndClose: () => {
        try {
          if (role === "agent" && speechPaceModeRef.current === "manual_ptt") {
            flushManualPtt(false);
          } else if (isSpeaking && voicedMs >= 220) {
            flushUtterance(0);
          }
        } catch (e) {}
        updateSpeakingBadge(false);
        try {
          processor.onaudioprocess = null;
          source.disconnect();
          processor.disconnect();
          silentGain.disconnect();
        } catch (e) {}
        try {
          ctx.close();
        } catch (e) {}
      }
    };
  };

  const ensureStreamsBound = async () => {
    if (!isListeningCustomerRef.current || !isActiveInstance || !isPanelOpenRef.current) return;

    // 1. Customer incoming WebRTC stream
    if (canLiveTranslate) {
      const rStream = webphoneManager.getActiveRemoteStream();
      const rTracks = rStream?.getAudioTracks ? rStream.getAudioTracks() : [];
      const liveRTrack = rTracks.find((t) => t.readyState === "live") || rTracks[0];
      if (liveRTrack && liveRTrack.readyState === "live") {
        const cur = customerVadRef.current;
        if (!cur || cur.trackId !== liveRTrack.id || cur.track?.readyState !== "live") {
          if (cur) cur.flushAndClose();
          customerVadRef.current = createVadStreamNode(rStream, "customer");
        }
      }
    }

    // 2. Agent outgoing WebRTC microphone stream
    let lStream = webphoneManager.getActiveLocalStream() || agentFallbackMicStreamRef.current;
    const hasActiveSipLines = (webphoneManager.getState()?.lines || []).length > 0;
    if (
      !lStream &&
      !hasActiveSipLines &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia
    ) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isListeningCustomerRef.current || !isActiveInstance || !isPanelOpenRef.current) {
          micStream.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch (e) {}
          });
          return;
        }
        agentFallbackMicStreamRef.current = micStream;
        lStream = micStream;
      } catch (micErr) {
        console.warn("[LiveTranslator] Fallback mic stream warning:", micErr);
      }
    }
    if (!isListeningCustomerRef.current || !isActiveInstance || !isPanelOpenRef.current) return;
    if (lStream) {
      const lTracks = lStream.getAudioTracks ? lStream.getAudioTracks() : [];
      const liveLTrack = lTracks.find((t) => t.readyState === "live") || lTracks[0];
      if (liveLTrack && liveLTrack.readyState === "live") {
        const curA = agentVadRef.current;
        if (!curA || curA.trackId !== liveLTrack.id || curA.track?.readyState !== "live") {
          if (curA) curA.flushAndClose();
          agentVadRef.current = createVadStreamNode(lStream, "agent");
        }
      }
    }
  };

  const startAllVadListeners = () => {
    if (!isActiveInstance || !isPanelOpenRef.current) return;
    setIsListeningCustomer(true);
    isListeningCustomerRef.current = true;
    ensureStreamsBound();

    if (streamPollIntervalRef.current) {
      clearInterval(streamPollIntervalRef.current);
    }
    // Fast 250ms stream/track health watcher so re-INVITE / RTP bridge tracks bind immediately
    streamPollIntervalRef.current = setInterval(() => {
      ensureStreamsBound();
    }, 250);
  };

  const stopAllVadListeners = () => {
    isListeningCustomerRef.current = false;
    setIsListeningCustomer(false);
    setIsCustomerSpeaking(false);
    setIsAgentSpeaking(false);
    isManualPttRecordingRef.current = false;
    setIsManualPttRecording(false);
    setManualPttSec(0);
    if (manualPttTimerRef.current) {
      clearInterval(manualPttTimerRef.current);
      manualPttTimerRef.current = null;
    }

    if (streamPollIntervalRef.current) {
      clearInterval(streamPollIntervalRef.current);
      streamPollIntervalRef.current = null;
    }
    if (customerVadRef.current) {
      customerVadRef.current.flushAndClose();
      customerVadRef.current = null;
    }
    if (agentVadRef.current) {
      agentVadRef.current.flushAndClose();
      agentVadRef.current = null;
    }
    if (agentFallbackMicStreamRef.current) {
      try {
        agentFallbackMicStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch (e) {}
      agentFallbackMicStreamRef.current = null;
    }
    webphoneManager.setRemoteAudioBaseVolume(1.0);
    webphoneManager.setRemoteAudioDucking(false);
  };

  const postTranslatorJson = async (path, bodyObj, timeoutMs = 9500) => {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const abortTimer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await tenantFetch(`${API_BASE}${path}`, {
        method: "POST",
        credentials: "include",
        signal: controller ? controller.signal : undefined,
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": (typeof window !== "undefined" && localStorage.getItem("current_user_id")) || "admin"
        },
        body: JSON.stringify(bodyObj)
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setTranslatorNotice({
            type: "error",
            text: `Oturum veya çeviri yetkisi doğrulanamadı (HTTP ${res.status}).`
          });
        } else if (res.status === 429) {
          setTranslatorNotice({
            type: "warning",
            text: "AI çeviri hız/kota limitine ulaşıldı (HTTP 429). Kısa süre sonra tekrar denenecek."
          });
        } else {
          setTranslatorNotice({
            type: "error",
            text: `Çeviri servisi geçici hata döndürdü (HTTP ${res.status}).`
          });
        }
        return null;
      }

      const data = await res.json();
      if (data?.warning) {
        setTranslatorNotice({ type: "warning", text: data.warning });
      } else if (data?.original_text || data?.translated_text || data?.tts_audio_base64) {
        setTranslatorNotice(null);
      }
      return data;
    } catch (err) {
      const errMsg = err?.name === "AbortError" ? "timeout" : err?.message || String(err || "network");
      console.error(`[LiveTranslator] Request failed (${path}): ${errMsg}`);
      setTranslatorNotice({
        type: "warning",
        text:
          err?.name === "AbortError"
            ? "Çeviri isteği zaman aşımına uğradı, sonraki cümleyle devam ediliyor."
            : "Çeviri sunucusuna bağlanılamadı. Ağ bağlantınızı kontrol edin."
      });
      return null;
    } finally {
      if (abortTimer) clearTimeout(abortTimer);
    }
  };

  const playTtsIntoCall = (
    ttsB64,
    ttsMime = "audio/mpeg",
    itemId = null,
    overrideMode = null,
    duckRemote = false
  ) => {
    if (!ttsB64) return Promise.resolve();
    const targetMode = overrideMode || ttsOutputModeRef.current || "customer_only";
    const alsoPlayLocalMonitor = targetMode === "both" || targetMode === "agent_only";
    const sendToCustomer = targetMode === "customer_only" || targetMode === "both";
    const isHeadsetOnlyChannel = !sendToCustomer && alsoPlayLocalMonitor;

    const chainRef = isHeadsetOnlyChannel ? customerToAgentTtsChainRef : agentToCustomerTtsChainRef;
    const prevPlay = chainRef.current;
    const nextPlay = (async () => {
      await prevPlay.catch(() => {});
      if (isHeadsetOnlyChannel) {
        isPlayingHeadsetTtsRef.current = true;
      } else {
        isPlayingCustomerLineTtsRef.current = true;
        if (alsoPlayLocalMonitor) {
          isPlayingHeadsetTtsRef.current = true;
        }
      }
      if (itemId) setPlayingTtsId(itemId);
      if (duckRemote) {
        webphoneManager.setRemoteAudioDucking(true, 0.14);
      }
      try {
        await webphoneManager.playAudioIntoActiveCallLine(
          ttsB64,
          ttsMime || "audio/mpeg",
          alsoPlayLocalMonitor,
          sendToCustomer
        );
      } catch (err) {
        console.error("[LiveTranslator] playTtsIntoCall error:", err);
      } finally {
        if (duckRemote) {
          webphoneManager.setRemoteAudioDucking(false);
        }
        const releaseDelayMs = isHeadsetOnlyChannel ? 220 : 350;
        setTimeout(() => {
          if (isHeadsetOnlyChannel) {
            isPlayingHeadsetTtsRef.current = false;
          } else {
            isPlayingCustomerLineTtsRef.current = false;
            if (alsoPlayLocalMonitor) {
              isPlayingHeadsetTtsRef.current = false;
            }
          }
          setPlayingTtsId((cur) => (cur === itemId ? null : cur));
        }, releaseDelayMs);
      }
    })();

    chainRef.current = nextPlay;
    return nextPlay;
  };

  /**
   * Plays a one-time AI-translation disclosure announcement to the customer in their spoken language
   * ("Bu çağrıda yapay zeka destekli canlı çeviri yapılmaktadır. Anlayışınız için teşekkür ederiz.")
   * as soon as Translate is opened with a known language or immediately when caller language is detected.
   */
  const triggerCustomerDisclosureAnnouncement = async (targetLangCode, { force = false } = {}) => {
    if (callStatus !== "InCall") return false;
    if (!force && (!isActiveInstance || !isPanelOpenRef.current)) return false;
    const rawLang = String(targetLangCode || resolveEffectiveTargetLang() || "en")
      .split("-")[0]
      .trim()
      .toLowerCase();
    const cleanLang = rawLang === "auto" ? (force ? "en" : "") : rawLang;
    if (!cleanLang) return false;

    if (engineConfigRef.current && engineConfigRef.current.disclosure_enabled === false) {
      return false;
    }
    if (!force && engineConfigRef.current?.disclosure_mode !== "auto") {
      return false;
    }

    const callKey = String(callIdRef.current || "live-active-call");
    if (!force && (hasDisclosedCall(callKey) || announcingCallKeyRef.current === callKey)) {
      return false;
    }

    announcingCallKeyRef.current = callKey;
    if (force) setIsSendingDisclosure(true);
    try {
      const data = await postTranslatorJson("/api/live-translator/disclosure-announcement", {
        lang: cleanLang,
        call_id: callIdRef.current
      });
      if (!data?.tts_audio_base64) {
        return false;
      }

      markDisclosedCall(callKey);

      const noticeItem = {
        id: `disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        direction: "system_disclosure",
        sourceLang: "tr",
        targetLang: data.lang || cleanLang,
        originalText:
          data.turkish_text ||
          "Bu çağrıda yapay zeka destekli canlı çeviri yapılmaktadır. Anlayışınız için teşekkür ederiz.",
        translatedText: data.text || "",
        ttsAudioBase64: data.tts_audio_base64,
        ttsMimeType: data.tts_mime_type || "audio/mpeg",
        timestamp: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      };

      emitLiveTurn(noticeItem);
      // Always deliver disclosure directly to the customer's phone line
      await playTtsIntoCall(
        data.tts_audio_base64,
        data.tts_mime_type || "audio/mpeg",
        noticeItem.id,
        "customer_only",
        false
      );
      return true;
    } catch (err) {
      console.error("[LiveTranslator] Disclosure announcement error:", err);
      return false;
    } finally {
      if (announcingCallKeyRef.current === callKey) {
        announcingCallKeyRef.current = "";
      }
      if (force) setIsSendingDisclosure(false);
    }
  };

  // Auto-trigger AI translation disclosure announcement ONLY when disclosure_mode === "auto"
  // and wait until the customer is not actively speaking so we never interrupt mid-sentence.
  useEffect(() => {
    if (
      callStatus !== "InCall" ||
      !isActiveInstance ||
      !isPanelOpen ||
      (!canLiveTranslate && !canVoiceInterpret) ||
      engineConfig.disclosure_mode !== "auto" ||
      engineConfig.disclosure_enabled === false ||
      isCustomerSpeaking
    ) {
      return;
    }
    const callKey = String(callIdRef.current || "live-active-call");
    if (hasDisclosedCall(callKey) || announcingCallKeyRef.current === callKey) {
      return;
    }
    const knownLang =
      customerLang && customerLang !== "auto"
        ? customerLang
        : detectedCustomerLang && detectedCustomerLang !== "auto" && detectedCustomerLang !== "tr"
          ? detectedCustomerLang
          : "";
    if (!knownLang) return;

    const timer = setTimeout(() => {
      triggerCustomerDisclosureAnnouncement(knownLang);
    }, 350);
    return () => clearTimeout(timer);
  }, [
    callStatus,
    isActiveInstance,
    isPanelOpen,
    canLiveTranslate,
    canVoiceInterpret,
    customerLang,
    detectedCustomerLang,
    callId,
    engineConfig.disclosure_mode,
    engineConfig.disclosure_enabled,
    isCustomerSpeaking
  ]);

  const dispatchCustomerWavBase64 = (wavB64) => {
    if (!wavB64 || activeCustomerReqsRef.current >= 4) return;
    activeCustomerReqsRef.current += 1;
    setProcessingCustomerChunk(true);

    const reqSrcLang = customerLangRef.current || customerLang;
    const shouldSpeakCustomerTr = Boolean(canVoiceInterpret && customerVoiceTtsRef.current);
    const prevCustomerCtx = recentCustomerContextRef.current.slice(-2).join(" ");

    const fetchPromise = postTranslatorJson("/api/live-translator/translate-audio", {
      audio_base64: wavB64,
      mime_type: "audio/wav",
      direction: "customer_to_agent",
      source_lang: reqSrcLang,
      target_lang: agentLang,
      generate_tts: shouldSpeakCustomerTr,
      call_id: callIdRef.current,
      previous_context: prevCustomerCtx || undefined
    });

    const prevChain = customerOrderChainRef.current;
    customerOrderChainRef.current = (async () => {
      await prevChain.catch(() => {});
      try {
        const data = await fetchPromise;
        if (!data || (!data.original_text && !data.translated_text)) return;

        if (
          data.original_text &&
          lastCustomerTextRef.current &&
          Date.now() - lastCustomerTextAtRef.current < 1200 &&
          data.original_text.trim().toLowerCase() === lastCustomerTextRef.current.trim().toLowerCase()
        ) {
          return;
        }
        if (data.original_text) {
          const cleanOrig = data.original_text.trim();
          lastCustomerTextRef.current = cleanOrig;
          lastCustomerTextAtRef.current = Date.now();
          recentCustomerContextRef.current = [...recentCustomerContextRef.current.slice(-1), cleanOrig];
        }

        const resolvedSrcLang = String(data.detected_lang || data.source_lang || reqSrcLang || "en")
          .split("-")[0]
          .toLowerCase();
        if (resolvedSrcLang && resolvedSrcLang !== "auto" && resolvedSrcLang !== "tr") {
          lastDetectedCustomerLangRef.current = resolvedSrcLang;
          setDetectedCustomerLang(resolvedSrcLang);
        }

        const newItem = {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          direction: "customer_to_agent",
          sourceLang: resolvedSrcLang === "auto" ? "en" : resolvedSrcLang,
          targetLang: "tr",
          originalText: data.original_text || "",
          translatedText: data.translated_text || data.original_text || "",
          suggestedReplyTr: data.suggested_reply_tr || "",
          providerUsed: data.provider_used || "",
          ttsAudioBase64: data.tts_audio_base64 || "",
          ttsMimeType: data.tts_mime_type || "audio/mpeg",
          timestamp: new Date().toLocaleTimeString("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
          })
        };

        emitLiveTurn(newItem);

        // Play Turkish translation to agent headset only while ducking remote customer audio
        if (shouldSpeakCustomerTr && data.tts_audio_base64) {
          playTtsIntoCall(
            data.tts_audio_base64,
            data.tts_mime_type || "audio/mpeg",
            newItem.id,
            "agent_only",
            true
          );
        }
      } finally {
        activeCustomerReqsRef.current = Math.max(0, activeCustomerReqsRef.current - 1);
        if (activeCustomerReqsRef.current === 0) {
          setProcessingCustomerChunk(false);
        }
      }
    })();
  };

  const dispatchAgentWavBase64 = (wavB64) => {
    if (!wavB64 || activeAgentReqsRef.current >= 3) return;
    activeAgentReqsRef.current += 1;
    setProcessingAgentSpeech(true);

    const activeTargetLang = resolveEffectiveTargetLang();
    const isPttDraftMode = Boolean(
      speechPaceModeRef.current === "manual_ptt" && reviewBeforeSendRef.current
    );
    const shouldAutoSpeakTts = Boolean(canVoiceInterpret && autoVoiceTtsRef.current);
    const prevAgentCtx = recentAgentContextRef.current.slice(-2).join(" ");
    const dispatchedAt = Date.now();

    const fetchPromise = postTranslatorJson("/api/live-translator/translate-audio", {
      audio_base64: wavB64,
      mime_type: "audio/wav",
      direction: "agent_to_customer",
      source_lang: "tr",
      target_lang: activeTargetLang,
      generate_tts: isPttDraftMode ? Boolean(canVoiceInterpret) : shouldAutoSpeakTts,
      call_id: callIdRef.current,
      previous_context: prevAgentCtx || undefined
    });

    const prevChain = agentOrderChainRef.current;
    agentOrderChainRef.current = (async () => {
      await prevChain.catch(() => {});
      try {
        const data = await fetchPromise;
        if (!data || (!data.translated_text && !data.original_text)) return;

        if (
          data.original_text &&
          lastAgentTextRef.current &&
          Date.now() - lastAgentTextAtRef.current < 1200 &&
          data.original_text.trim().toLowerCase() === lastAgentTextRef.current.trim().toLowerCase()
        ) {
          return;
        }
        if (data.original_text) {
          const cleanAgentOrig = data.original_text.trim();
          lastAgentTextRef.current = cleanAgentOrig;
          lastAgentTextAtRef.current = Date.now();
          recentAgentContextRef.current = [...recentAgentContextRef.current.slice(-1), cleanAgentOrig];
        }

        const rttMs = Date.now() - dispatchedAt;
        const newItem = {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          direction: "agent_to_customer",
          sourceLang: "tr",
          targetLang: activeTargetLang,
          originalText: data.original_text || "",
          translatedText: data.translated_text || "",
          providerUsed: data.provider_used || "",
          latencyMs: rttMs,
          timings: data.timings || null,
          ttsAudioBase64: data.tts_audio_base64 || "",
          ttsMimeType: data.tts_mime_type || "audio/mpeg",
          timestamp: new Date().toLocaleTimeString("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
          })
        };

        if (isPttDraftMode) {
          const origStr = String(data.original_text || "").trim();
          const trStr = String(data.translated_text || origStr).trim();
          setPendingAgentDraft({
            originalText: origStr,
            translatedText: trStr,
            initialTranslatedText: trStr,
            targetLang: activeTargetLang,
            providerUsed: data.provider_used || "",
            latencyMs: rttMs,
            timings: data.timings || null,
            ttsAudioBase64: data.tts_audio_base64 || "",
            ttsMimeType: data.tts_mime_type || "audio/mpeg"
          });
          return;
        }

        emitLiveTurn(newItem);

        if (shouldAutoSpeakTts && data.tts_audio_base64) {
          const callKey = String(callIdRef.current || "live-active-call");
          if (
            engineConfigRef.current?.disclosure_mode === "auto" &&
            !hasDisclosedCall(callKey) &&
            announcingCallKeyRef.current !== callKey
          ) {
            await triggerCustomerDisclosureAnnouncement(activeTargetLang);
          }
          const playQueuedAt = Date.now();
          playTtsIntoCall(data.tts_audio_base64, data.tts_mime_type || "audio/mpeg", newItem.id).then(() => {
            console.info(
              `[LiveTranslator Timing] agent->cust rtt=${rttMs}ms backend=${data.timings?.total_ms || 0}ms audio=${data.timings?.audio_sec || 0}s totalToPlayEnd=${Date.now() - playQueuedAt}ms`
            );
          });
        }
      } finally {
        activeAgentReqsRef.current = Math.max(0, activeAgentReqsRef.current - 1);
        if (activeAgentReqsRef.current === 0) {
          setProcessingAgentSpeech(false);
        }
      }
    })();
  };

  const handleSpeakCustomerBubbleToAgent = async (item) => {
    const textToSpeak = String(item?.translatedText || item?.originalText || "").trim();
    if (!textToSpeak) return;

    const bubbleId = item?.id || `tts-cust-${Date.now()}`;
    if (item?.ttsAudioBase64) {
      await playTtsIntoCall(item.ttsAudioBase64, item.ttsMimeType || "audio/mpeg", bubbleId, "agent_only", true);
      return;
    }

    setPlayingTtsId(bubbleId);
    try {
      const data = await postTranslatorJson("/api/live-translator/tts", {
        text: textToSpeak,
        lang: "tr"
      });
      if (data?.tts_audio_base64) {
        await playTtsIntoCall(
          data.tts_audio_base64,
          data.tts_mime_type || "audio/mpeg",
          bubbleId,
          "agent_only",
          true
        );
      } else {
        setPlayingTtsId(null);
      }
    } catch (err) {
      console.error("[LiveTranslator] Customer Turkish TTS speak error:", err);
      setPlayingTtsId(null);
    }
  };

  const handleSpeakBubbleToCustomer = async (item, customTargetText = null) => {
    const activeTargetLang =
      item?.targetLang && item.targetLang !== "tr" && item.targetLang !== "auto"
        ? item.targetLang
        : resolveEffectiveTargetLang();
    const textToSpeak = String(customTargetText || item?.translatedText || item?.originalText || "").trim();
    if (!textToSpeak) return;

    const bubbleId = item?.id || `tts-${Date.now()}`;
    if (item?.ttsAudioBase64 && !customTargetText) {
      await playTtsIntoCall(item.ttsAudioBase64, item.ttsMimeType || "audio/mpeg", bubbleId);
      return;
    }

    setPlayingTtsId(bubbleId);
    try {
      const data = await postTranslatorJson("/api/live-translator/tts", {
        text: textToSpeak,
        lang: activeTargetLang
      });
      if (data?.tts_audio_base64) {
        await playTtsIntoCall(data.tts_audio_base64, data.tts_mime_type || "audio/mpeg", bubbleId);
      } else {
        setPlayingTtsId(null);
      }
    } catch (err) {
      console.error("[LiveTranslator] TTS speak error:", err);
      setPlayingTtsId(null);
    }
  };

  const handleSendManualTrText = async (e, overrideTrText = null) => {
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    const cleanTr = String(overrideTrText !== null ? overrideTrText : manualTrText || "").trim();
    if (!cleanTr || sendingManualText) return;

    if (overrideTrText === null) {
      setManualTrText("");
    }
    setSendingManualText(true);
    const activeTargetLang = resolveEffectiveTargetLang();

    try {
      const data = await postTranslatorJson("/api/live-translator/translate-text", {
        text: cleanTr,
        direction: "agent_to_customer",
        source_lang: "tr",
        target_lang: activeTargetLang,
        generate_tts: true,
        call_id: callIdRef.current
      });

      if (!data) return;
      const newItem = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        direction: "agent_to_customer",
        sourceLang: "tr",
        targetLang: activeTargetLang,
        originalText: cleanTr,
        translatedText: data.translated_text || cleanTr,
        ttsAudioBase64: data.tts_audio_base64 || "",
        ttsMimeType: data.tts_mime_type || "audio/mpeg",
        timestamp: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      };

      emitLiveTurn(newItem);

      if (data.tts_audio_base64) {
        const callKey = String(callIdRef.current || "live-active-call");
        if (
          engineConfigRef.current?.disclosure_mode === "auto" &&
          !hasDisclosedCall(callKey) &&
          announcingCallKeyRef.current !== callKey
        ) {
          await triggerCustomerDisclosureAnnouncement(activeTargetLang);
        }
        await playTtsIntoCall(data.tts_audio_base64, data.tts_mime_type || "audio/mpeg", newItem.id);
      }
    } catch (err) {
      console.error("[LiveTranslator] Manual text translate & TTS error:", err);
    } finally {
      setSendingManualText(false);
    }
  };

  const handleConfirmSendPendingDraft = async () => {
    if (!pendingAgentDraft || sendingDraft) return;
    const finalTranslated = String(pendingAgentDraft.translatedText || "").trim();
    const finalOriginal = String(pendingAgentDraft.originalText || finalTranslated).trim();
    if (!finalTranslated) return;

    const draftSnap = pendingAgentDraft;
    setSendingDraft(true);
    try {
      let audioB64 = draftSnap.ttsAudioBase64 || "";
      let audioMime = draftSnap.ttsMimeType || "audio/mpeg";
      const wasEdited = finalTranslated !== String(draftSnap.initialTranslatedText || "").trim();

      if (canVoiceInterpret && (!audioB64 || wasEdited)) {
        const ttsData = await postTranslatorJson("/api/live-translator/tts", {
          text: finalTranslated,
          lang: draftSnap.targetLang || resolveEffectiveTargetLang()
        });
        audioB64 = ttsData?.tts_audio_base64 || "";
        audioMime = ttsData?.tts_mime_type || "audio/mpeg";
      }

      const newItem = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        direction: "agent_to_customer",
        sourceLang: "tr",
        targetLang: draftSnap.targetLang || resolveEffectiveTargetLang(),
        originalText: finalOriginal,
        translatedText: finalTranslated,
        providerUsed: draftSnap.providerUsed || "",
        latencyMs: draftSnap.latencyMs || 0,
        timings: draftSnap.timings || null,
        ttsAudioBase64: audioB64,
        ttsMimeType: audioMime,
        timestamp: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      };

      setPendingAgentDraft(null);
      emitLiveTurn(newItem);

      if (canVoiceInterpret && audioB64) {
        const callKey = String(callIdRef.current || "live-active-call");
        if (
          engineConfigRef.current?.disclosure_mode === "auto" &&
          !hasDisclosedCall(callKey) &&
          announcingCallKeyRef.current !== callKey
        ) {
          await triggerCustomerDisclosureAnnouncement(newItem.targetLang);
        }
        await playTtsIntoCall(audioB64, audioMime, newItem.id);
      }
    } catch (err) {
      console.error("[LiveTranslator] Draft TTS send error:", err);
    } finally {
      setSendingDraft(false);
    }
  };

  const handleToggleManualPttMode = () => {
    if (speechPaceMode === "manual_ptt") {
      const next = previousPaceModeRef.current && previousPaceModeRef.current !== "manual_ptt"
        ? previousPaceModeRef.current
        : SPEECH_PACE_PROFILES[0]?.id || "natural";
      setSpeechPaceMode(next);
      broadcastSettingPatch({ speechPaceMode: next });
    } else {
      previousPaceModeRef.current = speechPaceMode;
      setSpeechPaceMode("manual_ptt");
      broadcastSettingPatch({ speechPaceMode: "manual_ptt" });
    }
  };

  if (!canLiveTranslate && !canVoiceInterpret) {
    return null;
  }

  const handleStartManualPtt = async () => {
    if (callStatus !== "InCall") return;
    await ensureStreamsBound();
    if (agentVadRef.current?.resetManualPtt) {
      agentVadRef.current.resetManualPtt();
    }
    isManualPttRecordingRef.current = true;
    setIsManualPttRecording(true);
    setManualPttSec(0);
    if (manualPttTimerRef.current) clearInterval(manualPttTimerRef.current);
    manualPttTimerRef.current = setInterval(() => {
      setManualPttSec((s) => s + 1);
    }, 1000);
  };

  const handleStopManualPtt = (shouldSend = true) => {
    isManualPttRecordingRef.current = false;
    setIsManualPttRecording(false);
    setManualPttSec(0);
    if (manualPttTimerRef.current) {
      clearInterval(manualPttTimerRef.current);
      manualPttTimerRef.current = null;
    }
    if (agentVadRef.current?.flushManualPtt) {
      agentVadRef.current.flushManualPtt(shouldSend);
    }
  };

  const activePaceObj =
    SPEECH_PACE_PROFILES.find((p) => p.id === speechPaceMode) || SPEECH_PACE_PROFILES[0];

  const handleClearStream = () => {
    setItems([]);
    if (typeof window !== "undefined" && callIdRef.current && window.__aidaLiveTranslatorCache) {
      delete window.__aidaLiveTranslatorCache[callIdRef.current];
    }
    recentCustomerContextRef.current = [];
    recentAgentContextRef.current = [];
  };

  return (
    <div
      className={
        fullHeight
          ? "flex-1 h-full min-h-0 flex flex-col gap-2.5"
          : `p-3.5 bg-white dark:bg-slate-900 border ${borderLight} rounded-2xl shadow-sm flex flex-col gap-2.5`
      }
    >
      {/* Ultra-Clean Single-Row Header Bar + Settings Gear Popover */}
      <div className="relative flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <div className={`p-1 rounded-lg ${lightBg} ${text} shrink-0`}>
            <Languages size={14} aria-hidden="true" />
          </div>
          <span className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
            {compactPip ? "Canlı Çeviri" : "Canlı Konuşma & Çeviri"}
          </span>
          {isListeningCustomer && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
              <Radio size={9} className="animate-pulse" aria-hidden="true" />
              {playingTtsId
                ? "Seslendiriliyor..."
                : processingAgentSpeech
                  ? "Çevriliyor..."
                  : isAgentSpeaking
                    ? "Konuşuyorsunuz..."
                    : isCustomerSpeaking
                      ? "Müşteri..."
                      : "Dinleniyor"}
            </span>
          )}
          {customerLang === "auto" && detectedCustomerLang && (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${lightBg} ${text}`}
              title="Müşterinin algılanan konuşma dili"
            >
              {detectedCustomerLang.toUpperCase()}
            </span>
          )}
          {isListeningCustomer && isAgentSpeaking && speechPaceMode !== "manual_ptt" && (
            <button
              type="button"
              onClick={() => {
                if (isRealtimeWsActiveRef.current && realtimeWsRef.current?.readyState === WebSocket.OPEN) {
                  try {
                    realtimeWsRef.current.send(JSON.stringify({ type: "commit", role: "agent" }));
                  } catch (e) {}
                } else {
                  agentVadRef.current?.flushNow?.();
                }
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${bg} ${hover} text-white shadow-xs transition-all cursor-pointer`}
              title="Duraksamayı beklemeden konuştuğunuz cümleyi hemen çevirip müşteriye gönder"
            >
              <Send size={9} aria-hidden="true" />
              <span>Gönder</span>
            </button>
          )}
          {(processingCustomerChunk || processingAgentSpeech || sendingManualText) && (
            <Loader2 size={12} className={`animate-spin ${text}`} aria-hidden="true" />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end" ref={settingsWrapRef}>
          {/* Manual 1-Click AI Disclosure Announcement Button */}
          {canVoiceInterpret && callStatus === "InCall" && engineConfig.disclosure_enabled !== false && (
            <button
              type="button"
              disabled={isSendingDisclosure}
              onClick={() => triggerCustomerDisclosureAnnouncement(resolveEffectiveTargetLang(), { force: true })}
              className={`h-7 inline-flex items-center gap-1 px-2 rounded-xl text-[10px] font-extrabold border transition-all cursor-pointer disabled:opacity-50 ${
                disclosureSentForCall
                  ? `${lightBg} ${text} ${borderLight}`
                  : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={
                disclosureSentForCall
                  ? "AI bilgilendirme anonsu bu çağrıda iletildi — tekrar okutmak için tıklayın"
                  : "Müşteriye kendi dilinde 'AI destekli çeviri yapılmaktadır' bilgilendirme anonsunu şimdi okut"
              }
            >
              {isSendingDisclosure ? (
                <Loader2 size={11} className="animate-spin" aria-hidden="true" />
              ) : disclosureSentForCall ? (
                <Check size={11} aria-hidden="true" />
              ) : (
                <Megaphone size={11} aria-hidden="true" />
              )}
              <span>{disclosureSentForCall ? "Anons ✓" : "Anons Gönder"}</span>
            </button>
          )}

          {/* Direct 1-Click Push-to-Talk (Bas-Konuş) Mode Toggle */}
          {canVoiceInterpret && (
            <button
              type="button"
              aria-pressed={speechPaceMode === "manual_ptt"}
              onClick={handleToggleManualPttMode}
              className={`h-7 inline-flex items-center gap-1 px-2 rounded-xl text-[10px] font-extrabold border transition-all cursor-pointer ${
                speechPaceMode === "manual_ptt"
                  ? `${bg} text-white border-transparent shadow-xs`
                  : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={
                speechPaceMode === "manual_ptt"
                  ? "Bas-Konuş (Toplu Çeviri) AÇIK — Otomatik dinlemeye dönmek için tıklayın"
                  : "Bas-Konuş (Toplu Çeviri) — Uzun cümleleri bölmeden kaydedip kontrol ettikten sonra tek seferde seslendirin"
              }
            >
              <Mic size={11} aria-hidden="true" />
              <span>Bas-Konuş</span>
            </button>
          )}

          {/* Quick 1-Click Auto Voice TTS Toggle */}
          {canVoiceInterpret && (
            <button
              type="button"
              aria-pressed={autoVoiceTts}
              onClick={() => {
                const next = !autoVoiceTts;
                setAutoVoiceTts(next);
                broadcastSettingPatch({ autoVoiceTts: next });
              }}
              className={`h-7 inline-flex items-center gap-1 px-2 rounded-xl text-[10px] font-extrabold border transition-all cursor-pointer ${
                autoVoiceTts
                  ? `${bg} text-white border-transparent shadow-xs`
                  : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={
                autoVoiceTts
                  ? "Otomatik Sesli Çeviri AÇIK — Kapatmak için tıklayın"
                  : "Otomatik Sesli Çeviri KAPALI — Açmak için tıklayın"
              }
            >
              {autoVoiceTts ? <Volume2 size={12} aria-hidden="true" /> : <VolumeX size={12} aria-hidden="true" />}
              <span>Oto Çeviri</span>
            </button>
          )}

          {/* Compact Font Size Controls (- / +) */}
          <div
            role="group"
            aria-label="Çeviri yazı boyutu"
            className="h-7 inline-flex items-center gap-0.5 bg-slate-50 dark:bg-slate-800/80 px-1 rounded-xl border border-slate-200 dark:border-slate-700"
            title={`Çeviri metin boyutunu küçült / büyüt (${fontSizePx}px)`}
          >
            <button
              type="button"
              onClick={() => setFontSizePx((s) => Math.max(5, s - 1))}
              disabled={fontSizePx <= 5}
              aria-label="Yazı boyutunu küçült"
              title="Yazı boyutunu küçült"
              className="h-5 w-5 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Minus size={11} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setFontSizePx((s) => Math.min(24, s + 1))}
              disabled={fontSizePx >= 24}
              aria-label="Yazı boyutunu büyüt"
              title="Yazı boyutunu büyüt"
              className="h-5 w-5 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Plus size={11} aria-hidden="true" />
            </button>
          </div>

          {/* Settings Gear Button (Houses Language, Customer Audio, Output Target, Pace, Type-to-Speak & Clear) */}
          <button
            type="button"
            aria-expanded={isSettingsOpen}
            aria-label="Çeviri ayarlarını aç"
            onClick={() => setIsSettingsOpen((p) => !p)}
            title="Çeviri Ayarları (Dil, Müşteri Sesi, Çıkış Hedefi, Ritim)"
            className={`h-7 w-7 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              isSettingsOpen
                ? `${bg} text-white border-transparent shadow-xs`
                : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Settings size={13} className={isSettingsOpen ? "rotate-45 transition-transform" : "transition-transform"} aria-hidden="true" />
          </button>

          {onClose && !hideCloseButton && (
            <button
              type="button"
              aria-label="Canlı çeviri panelini kapat"
              onClick={onClose}
              className="h-7 w-7 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              title="Kapat"
            >
              <X size={14} />
            </button>
          )}

          {/* Clean Floating Settings Popover */}
          {isSettingsOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-50 w-[330px] max-w-[calc(100vw-24px)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 space-y-3 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Settings size={13} className={text} aria-hidden="true" />
                  <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                    Çeviri Ayarları
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  aria-label="Ayarları kapat"
                  className="h-6 w-6 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>

              {/* Active Engine Mode Read-Only Badge (Managed in System Settings > Live Translator) */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-[10px]">
                <span className="font-bold text-slate-500 dark:text-slate-400">Aktif Motor</span>
                <span
                  className={`inline-flex items-center gap-1 font-extrabold px-2 py-0.5 rounded-md ${
                    isRealtimeWsActive
                      ? `${lightBg} ${text} border ${borderLight}`
                      : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <Radio size={9} className={isRealtimeWsActive && wsConnectionState === "connected" ? "animate-pulse" : ""} />
                  {isRealtimeWsActive
                    ? wsConnectionState === "connected"
                      ? "Realtime WS (Canlı)"
                      : "Realtime WS"
                    : realtimeFallbackToClassic
                      ? "Klasik (Otomatik Yedek)"
                      : "Klasik (Cümle Bazlı)"}
                </span>
              </div>

              {/* 1. Customer Language */}
              <div className="space-y-1">
                <label
                  htmlFor="live-translator-lang-select"
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400"
                >
                  Müşteri Dili
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    id="live-translator-lang-select"
                    value={customerLang}
                    onChange={(e) => {
                      const nextLang = e.target.value;
                      setCustomerLang(nextLang);
                      broadcastSettingPatch({ customerLang: nextLang });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option
                        key={l.code}
                        value={l.code}
                        className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white"
                      >
                        {l.flag} {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 2. Customer Incoming Audio Mode */}
              {canVoiceInterpret && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Müşteri Sesi (Kulaklığınız)
                  </span>
                  <div
                    role="group"
                    aria-label="Müşteri sesi dinleme modu"
                    className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    {CUSTOMER_AUDIO_MODES.map((mode) => {
                      const ModeIcon = mode.icon;
                      const isSelected = customerAudioMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setCustomerAudioMode(mode.id);
                            broadcastSettingPatch({ customerAudioMode: mode.id });
                          }}
                          title={mode.desc}
                          className={`inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer ${
                            isSelected
                              ? `${bg} text-white shadow-xs`
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          <ModeIcon size={11} aria-hidden="true" />
                          <span className="truncate">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Agent Translated Voice Output Target */}
              {canVoiceInterpret && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Sizin Çeviri Sesiniz (Çıkış Hedefi)
                  </span>
                  <div
                    role="group"
                    aria-label="Temsilci çeviri sesi çıkış hedefi"
                    className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    {TTS_OUTPUT_MODES.map((mode) => {
                      const ModeIcon = mode.icon;
                      const isSelected = ttsOutputMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setTtsOutputMode(mode.id);
                            broadcastSettingPatch({ ttsOutputMode: mode.id });
                          }}
                          title={mode.desc}
                          className={`inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer ${
                            isSelected
                              ? `${bg} text-white shadow-xs`
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          <ModeIcon size={11} aria-hidden="true" />
                          <span className="truncate">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. Speech Pace / Pause Mode */}
              <div className="space-y-1">
                <label
                  htmlFor="live-translator-pace-select"
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400"
                >
                  Konuşma Ritmi &amp; Duraksama
                </label>
                <select
                  id="live-translator-pace-select"
                  value={speechPaceMode}
                  onChange={(e) => {
                    const nextPace = e.target.value;
                    setSpeechPaceMode(nextPace);
                    broadcastSettingPatch({ speechPaceMode: nextPace });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                >
                  {SPEECH_PACE_PROFILES.map((p) => (
                    <option
                      key={p.id}
                      value={p.id}
                      className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white"
                    >
                      {p.label}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 leading-snug">{activePaceObj.desc}</p>
              </div>

              {/* 5. Footer Utility Actions: Type-to-Speak Toggle & Clear Stream */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                {canVoiceInterpret ? (
                  <button
                    type="button"
                    aria-pressed={showTextInput}
                    onClick={() => setShowTextInput((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold border transition-all cursor-pointer ${
                      showTextInput
                        ? `${lightBg} ${text} ${borderLight}`
                        : "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Keyboard size={12} aria-hidden="true" />
                    <span>Yazarak Seslendir: {showTextInput ? "Açık" : "Gizli"}</span>
                  </button>
                ) : (
                  <span />
                )}

                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClearStream();
                      setIsSettingsOpen(false);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/60 transition-colors cursor-pointer"
                  >
                    <Trash2 size={11} aria-hidden="true" />
                    <span>Temizle</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Error / Warning Feedback Banner */}
      {translatorNotice && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px] font-semibold ${
            translatorNotice.type === "error"
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300"
              : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
            <span className="leading-snug break-words">{translatorNotice.text}</span>
          </div>
          <button
            type="button"
            aria-label="Uyarıyı kapat"
            onClick={() => setTranslatorNotice(null)}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Chat-Style Stream: Left = Customer, Right = Agent (Müşteri Temsilcisi) */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={feedContainerRef}
          onScroll={handleFeedScroll}
          className={
            fullHeight
              ? `flex-1 min-h-0 overflow-y-auto flex flex-col ${fontSizePx <= 12 ? "gap-1.5" : "gap-2.5"} px-3 py-2.5 bg-slate-50/50 dark:bg-slate-950/30 border border-slate-200/70 dark:border-slate-800 rounded-2xl`
              : "max-h-72 min-h-[160px] overflow-y-auto flex flex-col gap-2.5 px-1 py-1 bg-slate-50/40 dark:bg-slate-950/30 rounded-xl"
          }
        >
        {items.length === 0 && !liveCustomerDraft && !liveAgentDraft ? (
          <div className="my-auto py-8 text-center text-xs text-slate-400 dark:text-slate-500">
            Görüşme sırasındaki konuşmalar burada sohbet akışı olarak görünür.
          </div>
        ) : (
          items.map((item) => {
            const isCust = item.direction === "customer_to_agent";
            const origClean = (item.originalText || "").trim();
            const transClean = (item.translatedText || "").trim();
            const hasDifferentTranslation =
              origClean && transClean && origClean.toLowerCase() !== transClean.toLowerCase();
            const srcIso = String(item.sourceLang || effectiveTargetCode || "en")
              .split("-")[0]
              .toLowerCase();
            const tgtIso = String(item.targetLang || effectiveTargetCode || "en")
              .split("-")[0]
              .toLowerCase();
            const srcBadgeCode = srcIso.toUpperCase();
            const tgtBadgeCode = tgtIso.toUpperCase();
            const isSpeakingThis = playingTtsId === item.id;

            if (item.direction === "system_disclosure") {
              return (
                <div key={item.id} className="flex justify-center my-0.5">
                  <div
                    className={`max-w-[92%] rounded-xl px-3 py-2 border ${lightBg} ${borderLight} flex items-center justify-between gap-2.5 shadow-xs`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Volume2 size={13} className={`${text} shrink-0 mt-0.5`} aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] font-extrabold uppercase tracking-wider ${text}`}>
                            Müşteriye Çeviri Bilgilendirme Anonsu İletildi ({tgtBadgeCode})
                          </span>
                          <span className="text-[9px] text-slate-400 font-mono">{item.timestamp}</span>
                        </div>
                        {transClean && (
                          <p
                            lang={tgtIso}
                            style={{ fontSize: `${Math.max(5, fontSizePx - 1)}px` }}
                            className="font-semibold text-slate-700 dark:text-slate-200 leading-snug mt-0.5 break-words"
                          >
                            &ldquo;{transClean}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                    {item.ttsAudioBase64 && (
                      <button
                        type="button"
                        disabled={isSpeakingThis}
                        onClick={() =>
                          playTtsIntoCall(
                            item.ttsAudioBase64,
                            item.ttsMimeType || "audio/mpeg",
                            item.id,
                            "customer_only",
                            false
                          )
                        }
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[9px] font-extrabold border transition-all ${
                          isSpeakingThis
                            ? `${bg} text-white border-transparent animate-pulse`
                            : `bg-white/80 dark:bg-slate-800 ${text} ${borderLight} hover:opacity-90`
                        }`}
                        title="Bilgilendirme anonsunu müşteriye tekrar okut"
                      >
                        <Volume2 size={10} aria-hidden="true" />
                        <span>{isSpeakingThis ? "Okunuyor..." : "Tekrar Oku"}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            if (isCust) {
              // LEFT SIDE: Customer's speech (Turkish translation shown as main bold text, original foreign in italic below)
              const mainTurkishText = transClean || origClean;
              const langBadge = `${srcBadgeCode} → TR`;
              return (
                <div key={item.id} className="flex flex-col items-start gap-1">
                  <div
                    className={`max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 ${
                      fontSizePx <= 9 ? "py-1 px-2.5" : fontSizePx <= 12 ? "py-1.5" : "py-2.5"
                    } border shadow-sm bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <User size={11} aria-hidden="true" />
                        Müşteri
                      </span>
                      <div className="flex items-center gap-1.5">
                        {hasDifferentTranslation && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            <Languages size={10} aria-hidden="true" />
                            {langBadge}
                          </span>
                        )}
                        {canVoiceInterpret && mainTurkishText && (
                          <button
                            type="button"
                            onClick={() => handleSpeakCustomerBubbleToAgent(item)}
                            disabled={isSpeakingThis}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold border transition-all ${
                              isSpeakingThis
                                ? `${bg} text-white border-transparent animate-pulse`
                                : `bg-slate-50 dark:bg-slate-800 ${text} ${borderLight} hover:opacity-90`
                            }`}
                            title="Türkçe çeviriyi sadece sizin kulaklığınıza sesli oku"
                          >
                            <Volume2 size={10} aria-hidden="true" />
                            <span>{isSpeakingThis ? "Okunuyor..." : "TR Dinle"}</span>
                          </button>
                        )}
                        {item.latencyMs > 0 && (
                        <span
                          className="text-[9px] font-bold text-slate-500 dark:text-slate-400 font-mono"
                          title={
                            item.timings
                              ? `Ses: ${item.timings.audio_sec}s | STT: ${item.timings.stt_ms}ms | Çeviri: ${item.timings.translate_ms}ms | TTS: ${item.timings.tts_ms}ms`
                              : "Çeviri işlem süresi"
                          }
                        >
                          {(item.latencyMs / 1000).toFixed(1)}s
                        </span>
                      )}
                      <span className="text-[9px] text-slate-400 font-mono">{item.timestamp}</span>
                      </div>
                    </div>
                    <p
                      lang="tr"
                      style={{ fontSize: `${fontSizePx}px` }}
                      className="font-bold text-slate-800 dark:text-slate-100 leading-snug whitespace-pre-line break-words"
                    >
                      {mainTurkishText}
                    </p>
                    {hasDifferentTranslation && (
                      <p
                        lang={srcIso}
                        style={{ fontSize: `${Math.max(5, fontSizePx - 2)}px` }}
                        className="text-slate-500 dark:text-slate-400 italic mt-1 pt-1 border-t border-slate-100 dark:border-slate-800/70 leading-snug break-words"
                      >
                        &ldquo;{origClean}&rdquo;
                      </p>
                    )}

                    {/* Quick 1-Click Suggested Reply TTS Button if AI suggested a response */}
                    {canVoiceInterpret && item.suggestedReplyTr && (
                      <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                          <Sparkles size={10} className="text-amber-500 shrink-0" aria-hidden="true" />
                          <span className="truncate" title={item.suggestedReplyTr}>
                            Öneri: {item.suggestedReplyTr}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSendManualTrText(null, item.suggestedReplyTr)}
                          disabled={sendingManualText}
                          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${lightBg} ${text} border ${borderLight} hover:opacity-90 transition-opacity`}
                          title="Bu Türkçe yanıtı çevirip seçili ses hedefine sesli okut"
                        >
                          <Volume2 size={10} aria-hidden="true" />
                          <span>Seslendir</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            // RIGHT SIDE: Agent's speech (Turkish shown as main bold text, translated foreign in italic below)
            const mainAgentText = origClean || transClean;
            const langBadge = `TR → ${tgtBadgeCode}`;
            return (
              <div key={item.id} className="flex justify-end">
                <div
                  className={`max-w-[88%] rounded-2xl rounded-tr-sm px-3.5 ${
                    fontSizePx <= 9 ? "py-1 px-2.5" : fontSizePx <= 12 ? "py-1.5" : "py-2.5"
                  } border shadow-sm ${lightBg} ${borderLight}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${text}`}>
                      <User size={11} aria-hidden="true" />
                      Müşteri Temsilcisi
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hasDifferentTranslation && (
                        <span
                          className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                          title={item.providerUsed ? `STT Motoru: ${item.providerUsed}` : undefined}
                        >
                          <Languages size={10} aria-hidden="true" />
                          {langBadge}
                        </span>
                      )}
                      {canVoiceInterpret && (transClean || origClean) && (
                        <button
                          type="button"
                          onClick={() => handleSpeakBubbleToCustomer(item)}
                          disabled={isSpeakingThis}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold border transition-all ${
                            isSpeakingThis
                              ? `${bg} text-white border-transparent animate-pulse`
                              : `bg-white/80 dark:bg-slate-800 ${text} ${borderLight} hover:opacity-90`
                          }`}
                          title={`Seçili ses hedefine (${
                            TTS_OUTPUT_MODES.find((m) => m.id === ttsOutputMode)?.label || "Sadece Müşteri"
                          }) ${selectedCustomerLangObj.label} sesli okut`}
                        >
                          <Volume2 size={10} aria-hidden="true" />
                          <span>{isSpeakingThis ? "Okunuyor..." : "Dinlet"}</span>
                        </button>
                      )}
                      {item.latencyMs > 0 && (
                        <span
                          className="text-[9px] font-bold text-slate-500 dark:text-slate-400 font-mono"
                          title={
                            item.timings
                              ? `Ses: ${item.timings.audio_sec}s | STT: ${item.timings.stt_ms}ms | Çeviri: ${item.timings.translate_ms}ms | TTS: ${item.timings.tts_ms}ms`
                              : "Çeviri işlem süresi"
                          }
                        >
                          {(item.latencyMs / 1000).toFixed(1)}s
                        </span>
                      )}
                      <span className="text-[9px] text-slate-400 font-mono">{item.timestamp}</span>
                    </div>
                  </div>
                  <p
                    lang="tr"
                    style={{ fontSize: `${fontSizePx}px` }}
                    className="font-bold text-slate-800 dark:text-slate-100 leading-snug whitespace-pre-line break-words"
                  >
                    {mainAgentText}
                  </p>
                  {hasDifferentTranslation && (
                    <p
                      lang={tgtIso}
                      style={{ fontSize: `${Math.max(5, fontSizePx - 2)}px` }}
                      className="text-slate-500 dark:text-slate-400 italic mt-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/60 leading-snug break-words"
                    >
                      &ldquo;{transClean}&rdquo;
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Live Word-by-Word Interim Captions (Realtime WebSocket Mode) */}
        {liveCustomerDraft && (liveCustomerDraft.originalText || liveCustomerDraft.translatedText) && (
          <div className="flex flex-col items-start gap-1 opacity-90">
            <div
              className={`max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 ${
                fontSizePx <= 9 ? "py-1 px-2.5" : fontSizePx <= 12 ? "py-1.5" : "py-2"
              } border border-dashed border-amber-400/80 dark:border-amber-500/60 bg-amber-50/40 dark:bg-amber-950/20`}
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Müşteri • Canlı akıyor...
                </span>
              </div>
              <p
                lang="tr"
                style={{ fontSize: `${fontSizePx}px` }}
                className="font-semibold text-slate-700 dark:text-slate-200 leading-snug break-words"
              >
                {liveCustomerDraft.translatedText || liveCustomerDraft.originalText}
              </p>
              {liveCustomerDraft.translatedText &&
                liveCustomerDraft.originalText &&
                liveCustomerDraft.translatedText.toLowerCase() !== liveCustomerDraft.originalText.toLowerCase() && (
                  <p
                    style={{ fontSize: `${Math.max(5, fontSizePx - 2)}px` }}
                    className="text-slate-500 dark:text-slate-400 italic mt-0.5 leading-snug break-words"
                  >
                    &ldquo;{liveCustomerDraft.originalText}&rdquo;
                  </p>
                )}
            </div>
          </div>
        )}

        {liveAgentDraft && (liveAgentDraft.originalText || liveAgentDraft.translatedText) && (
          <div className="flex justify-end opacity-90">
            <div
              className={`max-w-[88%] rounded-2xl rounded-tr-sm px-3.5 ${
                fontSizePx <= 9 ? "py-1 px-2.5" : fontSizePx <= 12 ? "py-1.5" : "py-2"
              } border border-dashed ${borderLight} ${lightBg}`}
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className={`w-1.5 h-1.5 rounded-full ${bg} animate-ping`} />
                <span className={`text-[9px] font-extrabold uppercase tracking-wider ${text}`}>
                  Müşteri Temsilcisi • Canlı akıyor...
                </span>
              </div>
              <p
                lang="tr"
                style={{ fontSize: `${fontSizePx}px` }}
                className="font-semibold text-slate-700 dark:text-slate-200 leading-snug break-words"
              >
                {liveAgentDraft.originalText || liveAgentDraft.translatedText}
              </p>
              {liveAgentDraft.translatedText &&
                liveAgentDraft.originalText &&
                liveAgentDraft.translatedText.toLowerCase() !== liveAgentDraft.originalText.toLowerCase() && (
                  <p
                    style={{ fontSize: `${Math.max(5, fontSizePx - 2)}px` }}
                    className="text-slate-500 dark:text-slate-400 italic mt-0.5 leading-snug break-words"
                  >
                    &ldquo;{liveAgentDraft.translatedText}&rdquo;
                  </p>
                )}
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>
      {hasUnreadBelow && (
        <button
          type="button"
          onClick={scrollToLatestMessage}
          className={`absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold ${bg} ${hover} text-white shadow-lg transition-all cursor-pointer animate-bounce`}
        >
          <ArrowDown size={13} aria-hidden="true" />
          <span>Yeni çeviri geldi</span>
        </button>
      )}
      </div>

      {/* Pending Agent Draft Review Card (Konuş -> Kontrol Et -> Tek Seferde Seslendir) */}
      {pendingAgentDraft && (
        <div className={`p-3 rounded-xl border ${borderLight} ${lightBg} space-y-2 animate-in fade-in duration-150`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] font-extrabold ${text}`}>
              Taslak Çeviri — Onay Bekliyor ({String(pendingAgentDraft.targetLang || "EN").toUpperCase()})
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              Henüz müşteriye iletilmedi
            </span>
          </div>
          {pendingAgentDraft.originalText && (
            <div className="px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-600 dark:text-slate-300">
              <strong className="text-slate-800 dark:text-slate-100">TR:</strong> {pendingAgentDraft.originalText}
            </div>
          )}
          <div>
            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Müşteriye okunacak metin (gerekirse düzenleyin):
            </label>
            <textarea
              rows={3}
              value={pendingAgentDraft.translatedText}
              onChange={(e) =>
                setPendingAgentDraft((prev) => (prev ? { ...prev, translatedText: e.target.value } : null))
              }
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={sendingDraft}
              onClick={() => setPendingAgentDraft(null)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all cursor-pointer disabled:opacity-50"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={sendingDraft || !String(pendingAgentDraft.translatedText || "").trim()}
              onClick={handleConfirmSendPendingDraft}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} transition-all cursor-pointer shadow-sm disabled:opacity-50`}
            >
              {sendingDraft ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Volume2 size={13} aria-hidden="true" />
              )}
              <span>Tek Seferde Seslendir</span>
            </button>
          </div>
        </div>
      )}

      {/* Manual Push-to-Talk Bar for Long Readings (Bas-Konuş / Kaydet & Gönder) */}
      {speechPaceMode === "manual_ptt" && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80">
          {!isManualPttRecording ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span className={`p-1.5 rounded-lg ${lightBg} ${text} shrink-0`}>
                  <Mic size={14} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-slate-800 dark:text-white leading-tight">
                    Bas-Konuş (Toplu Çeviri) Modu
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {reviewBeforeSend
                      ? "Konuşmanız bölünmeden kaydedilir; kontrol edip onayladıktan sonra tek seferde seslendirilir."
                      : "Duraksasanız da cümle bölünmez; bitirince tek parça çevrilir."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={reviewBeforeSend}
                    onChange={(e) => setReviewBeforeSend(e.target.checked)}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  <span>Önce kontrol et</span>
                </label>
                <button
                  type="button"
                  disabled={callStatus !== "InCall" || sendingDraft}
                  onClick={() => {
                    setPendingAgentDraft(null);
                    handleStartManualPtt();
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} disabled:opacity-40 transition-all shrink-0 cursor-pointer shadow-sm`}
                  title={callStatus === "InCall" ? "Metni tek parça okumak için kayda başla" : "Aktif görüşme sırasında kullanılabilir"}
                >
                  <Mic size={13} aria-hidden="true" />
                  <span>Kayda Başla</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                  Dinleniyor • {String(Math.floor(manualPttSec / 60)).padStart(2, "0")}:{String(manualPttSec % 60).padStart(2, "0")}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:inline">
                  (İstediğiniz kadar duraksayabilirsiniz)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStopManualPtt(false)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={() => handleStopManualPtt(true)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} transition-all cursor-pointer shadow-sm`}
                >
                  <Send size={13} aria-hidden="true" />
                  <span>{reviewBeforeSend ? "Bitir & Taslak Oluştur" : autoVoiceTts ? "Bitir & Seslendir" : "Bitir & Çevir"}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Mode 2: Type Turkish -> Translate & Speak Foreign TTS Directly */}
      {canVoiceInterpret && showTextInput && (
        <form
          onSubmit={(e) => handleSendManualTrText(e, null)}
          className="flex items-center gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800"
        >
          <input
            type="text"
            aria-label={`Türkçe yanıt yazın, ${selectedCustomerLangObj.label} diline çevrilip seslendirilir`}
            value={manualTrText}
            onChange={(e) => setManualTrText(e.target.value)}
            placeholder={`Türkçe yanıt yazın (${selectedCustomerLangObj.flag} ${selectedCustomerLangObj.code.toUpperCase()} sesli okunur)...`}
            className="flex-1 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            disabled={!manualTrText.trim() || sendingManualText}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} disabled:opacity-50 transition-all shrink-0`}
            title={`Türkçe metni ${selectedCustomerLangObj.label} diline çevirip seçili ses hedefine okut`}
          >
            {sendingManualText ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <Volume2 size={13} aria-hidden="true" />
            )}
            <span>Çevir &amp; Seslendir</span>
          </button>
        </form>
      )}
    </div>
  );
}
