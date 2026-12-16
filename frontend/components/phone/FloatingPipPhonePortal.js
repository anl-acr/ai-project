import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Pause,
  Play,
  ShieldCheck,
  ShieldAlert,
  Grid,
  Languages,
  ExternalLink,
  X,
  PhoneCall,
  PictureInPicture2
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { webphoneManager } from "../../utils/webphoneManager";
import LiveTranslatorPanel from "./LiveTranslatorPanel";

const DTMF_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

const COMPACT_WIDTH = 380;
const COMPACT_HEIGHT = 278;
const KEYPAD_HEIGHT = 435;
const TRANSLATOR_WIDTH = 400;
const TRANSLATOR_HEIGHT = 680;

function copyStylesToTargetWindow(targetWin) {
  if (!targetWin || !targetWin.document) return;
  const targetDoc = targetWin.document;

  // Copy <html> classes (dark mode) and inline CSS variables (dynamic primary theme color)
  try {
    targetDoc.documentElement.className = document.documentElement.className;
    targetDoc.documentElement.style.cssText = document.documentElement.style.cssText;
    if (document.body?.className) {
      targetDoc.body.className = document.body.className;
    }
    targetDoc.body.style.margin = "0";
    targetDoc.body.style.padding = "0";
    targetDoc.body.style.overflow = "hidden";
  } catch (e) {}

  // Copy all stylesheets (inline and linked) so Tailwind + custom theme rules apply identically
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      if (sheet.cssRules && sheet.cssRules.length > 0) {
        const styleEl = targetDoc.createElement("style");
        styleEl.textContent = Array.from(sheet.cssRules)
          .map((rule) => rule.cssText)
          .join("\n");
        targetDoc.head.appendChild(styleEl);
        return;
      }
    } catch (e) {
      // Cross-origin stylesheet fallback: link by href
    }
    if (sheet.href) {
      try {
        const linkEl = targetDoc.createElement("link");
        linkEl.rel = "stylesheet";
        linkEl.href = sheet.href;
        targetDoc.head.appendChild(linkEl);
      } catch (e2) {}
    }
  });
}

function formatSeconds(sec) {
  const s = Math.max(0, Number(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function FloatingPipPhonePortal({
  backendHost = "localhost:8000",
  currentUser = null,
  wpState = {},
  callerDisplayName = "",
  displayCallerNum = "",
  canRejectCall = true,
  canPauseRecording = true,
  canLiveTranslate = true,
  canVoiceInterpret = true,
  onReturnToMain = () => {}
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();

  const {
    registered,
    callStatus = "Idle",
    callDuration = 0,
    isMuted = false,
    isOnHold = false,
    queueName = "",
    activeSipCallId = null,
    webrtcConfig
  } = wpState || {};

  const agentExtension = webrtcConfig?.agentExtension || currentUser?.extension || "";
  const hasAnyTranslatorPerm = Boolean(canLiveTranslate || canVoiceInterpret);

  const [pipMountEl, setPipMountEl] = useState(null);
  const [isPipOpen, setIsPipOpen] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [showTranslator, setShowTranslator] = useState(false);
  const [quickDial, setQuickDial] = useState("");
  const [dtmfLog, setDtmfLog] = useState("");
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingBusy, setRecordingBusy] = useState(false);
  const [kvkkFeedback, setKvkkFeedback] = useState("");

  const pipWinRef = useRef(null);
  const autoOpenedRef = useRef(false);
  const callStatusRef = useRef(callStatus);
  const isPipOpenRef = useRef(false);
  const showTranslatorRef = useRef(false);

  useEffect(() => {
    callStatusRef.current = callStatus;
    if (callStatus === "Idle") {
      setShowKeypad(false);
      setDtmfLog("");
      setIsRecordingPaused(false);
      setKvkkFeedback("");
    }
  }, [callStatus]);

  useEffect(() => {
    isPipOpenRef.current = isPipOpen;
  }, [isPipOpen]);

  useEffect(() => {
    showTranslatorRef.current = showTranslator;
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("WEBPHONE_PIP_TRANSLATOR_STATE", {
          detail: { active: Boolean(isPipOpen && showTranslator) }
        })
      );
    }
  }, [isPipOpen, showTranslator]);

  // Keep KVKK recording pause state synchronized with AgentWebphoneTab
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleKvkkSync = (e) => {
      if (typeof e?.detail?.paused === "boolean") {
        setIsRecordingPaused(e.detail.paused);
      }
    };
    window.addEventListener("WEBPHONE_KVKK_STATE_SYNC", handleKvkkSync);
    return () => window.removeEventListener("WEBPHONE_KVKK_STATE_SYNC", handleKvkkSync);
  }, []);

  // Resize PiP window smoothly when Translator or DTMF Keypad expands/collapses vertically
  const applyPipDimensions = useCallback((targetW, targetH, growUpward = false) => {
    const win = pipWinRef.current;
    if (!win || win.closed) return;
    try {
      const prevH = win.outerHeight || COMPACT_HEIGHT;
      const prevY = typeof win.screenY === "number" ? win.screenY : null;
      const prevX = typeof win.screenX === "number" ? win.screenX : null;
      win.resizeTo(targetW, targetH);
      if (growUpward && prevY !== null && targetH > prevH) {
        const deltaH = targetH - prevH;
        const nextY = Math.max(24, prevY - deltaH);
        const availW = window.screen?.availWidth || 1920;
        const nextX =
          prevX !== null ? Math.max(16, Math.min(prevX, availW - targetW - 16)) : Math.max(16, availW - targetW - 24);
        try {
          win.moveTo(nextX, nextY);
        } catch (eMove) {}
      }
    } catch (eResize) {}
  }, []);

  useEffect(() => {
    if (!isPipOpen) return;
    if (showTranslator) {
      applyPipDimensions(TRANSLATOR_WIDTH, TRANSLATOR_HEIGHT, true);
    } else if (showKeypad && callStatus === "InCall") {
      applyPipDimensions(COMPACT_WIDTH, KEYPAD_HEIGHT, true);
    } else {
      applyPipDimensions(COMPACT_WIDTH, COMPACT_HEIGHT, false);
    }
  }, [isPipOpen, showTranslator, showKeypad, callStatus, applyPipDimensions]);

  const closePipWindow = useCallback(() => {
    const win = pipWinRef.current;
    pipWinRef.current = null;
    autoOpenedRef.current = false;
    setPipMountEl(null);
    setIsPipOpen(false);
    setShowTranslator(false);
    setShowKeypad(false);
    if (win && !win.closed) {
      try {
        win.close();
      } catch (e) {}
    }
  }, []);

  const openPipWindow = useCallback(
    async ({ auto = false, openTranslator = false } = {}) => {
      if (typeof window === "undefined") return false;

      // If already open, just focus (and optionally toggle translator)
      if (pipWinRef.current && !pipWinRef.current.closed) {
        if (openTranslator && !showTranslatorRef.current) {
          setShowTranslator(true);
        }
        try {
          pipWinRef.current.focus();
        } catch (e) {}
        return true;
      }

      const initW = openTranslator ? TRANSLATOR_WIDTH : COMPACT_WIDTH;
      const initH = openTranslator ? TRANSLATOR_HEIGHT : COMPACT_HEIGHT;
      let win = null;

      // 1. Primary: W3C Document Picture-in-Picture API (Chrome / Edge 116+ — Google Meet Always-on-Top window)
      if ("documentPictureInPicture" in window && window.documentPictureInPicture?.requestWindow) {
        try {
          win = await window.documentPictureInPicture.requestWindow({
            width: initW,
            height: initH,
            disallowReturnToOpener: false
          });
        } catch (pipErr) {
          console.warn("[FloatingPipPhone] Document PiP unavailable or denied:", pipErr?.message || pipErr);
          if (auto) return false;
        }
      }

      // 2. Fallback for Firefox / Safari when triggered manually by user click
      if (!win && !auto) {
        const left = Math.max(20, (window.screen?.availWidth || 1280) - initW - 28);
        const top = Math.max(40, (window.screen?.availHeight || 800) - initH - 48);
        win = window.open(
          "",
          "nornia_webphone_pip",
          `width=${initW},height=${initH},left=${left},top=${top},resizable=yes,scrollbars=no,toolbar=no,menubar=no,location=no,status=no`
        );
        if (win) {
          try {
            win.document.open();
            win.document.write("<!doctype html><html><head><title>Nornia Web Telefon</title></head><body></body></html>");
            win.document.close();
          } catch (e) {}
        }
      }

      if (!win) return false;

      win.document.title = `Web Telefon (${agentExtension || "Nornia"})`;
      copyStylesToTargetWindow(win);

      let mountNode = win.document.getElementById("nornia-pip-root");
      if (!mountNode) {
        mountNode = win.document.createElement("div");
        mountNode.id = "nornia-pip-root";
        mountNode.className = "h-screen w-screen overflow-hidden flex flex-col font-sans antialiased bg-white dark:bg-slate-900 text-slate-900 dark:text-white";
        win.document.body.innerHTML = "";
        win.document.body.appendChild(mountNode);
      }

      pipWinRef.current = win;
      autoOpenedRef.current = Boolean(auto);
      setPipMountEl(mountNode);
      setIsPipOpen(true);
      if (openTranslator) {
        setShowTranslator(true);
      }

      const handleWinClose = () => {
        if (pipWinRef.current === win) {
          pipWinRef.current = null;
          autoOpenedRef.current = false;
          setPipMountEl(null);
          setIsPipOpen(false);
          setShowTranslator(false);
          setShowKeypad(false);
        }
      };
      win.addEventListener("pagehide", handleWinClose);
      win.addEventListener("beforeunload", handleWinClose);
      return true;
    },
    [agentExtension]
  );

  // Listen to global open/toggle events from CallChatWidget & AgentWebphoneTab
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOpenEvent = (e) => {
      const detail = e?.detail || {};
      if (detail.toggle && pipWinRef.current && !pipWinRef.current.closed) {
        closePipWindow();
        return;
      }
      openPipWindow({ auto: false, openTranslator: Boolean(detail.openTranslator) });
    };
    window.addEventListener("OPEN_WEBPHONE_PIP", handleOpenEvent);
    return () => window.removeEventListener("OPEN_WEBPHONE_PIP", handleOpenEvent);
  }, [openPipWindow, closePipWindow]);

  // Google Meet-style Automatic Picture-in-Picture on tab switch during an active/ringing call
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const hasActiveCall = callStatus === "InCall" || callStatus === "Calling" || callStatus === "Ringing";
    if (!hasActiveCall || !("documentPictureInPicture" in window)) {
      try {
        navigator.mediaSession.setActionHandler("enterpictureinpicture", null);
      } catch (e) {}
      return;
    }

    try {
      navigator.mediaSession.setActionHandler("enterpictureinpicture", () => {
        if (!isPipOpenRef.current) {
          openPipWindow({ auto: true });
        }
      });
    } catch (e) {}

    return () => {
      try {
        navigator.mediaSession.setActionHandler("enterpictureinpicture", null);
      } catch (e) {}
    };
  }, [callStatus, openPipWindow]);

  // Auto-close automatically opened PiP when returning to the Nornia tab (leave manually pinned PiP open)
  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && isPipOpenRef.current && autoOpenedRef.current) {
        closePipWindow();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [closePipWindow]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      const win = pipWinRef.current;
      if (win && !win.closed) {
        try {
          win.close();
        } catch (e) {}
      }
    };
  }, []);

  const handleToggleKvkkRecording = async () => {
    if (!canPauseRecording || callStatus !== "InCall" || recordingBusy) return;
    setRecordingBusy(true);
    setKvkkFeedback("");
    try {
      const protocol = window.location.protocol;
      const uid =
        (typeof window !== "undefined" &&
          (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
        currentUser?.id ||
        agentExtension;
      const res = await fetch(`${protocol}//${backendHost}/api/calls/recording/pause`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": String(uid || "")
        },
        body: JSON.stringify({
          extension: agentExtension,
          call_id: activeSipCallId || undefined,
          paused: !isRecordingPaused
        })
      });
      const data = await res.json().catch(() => ({}));
      const affected = Array.isArray(data.channels) ? data.channels : [];
      if (res.ok && data.status !== "error" && affected.length > 0) {
        const nextPaused = typeof data.paused === "boolean" ? data.paused : !isRecordingPaused;
        setIsRecordingPaused(nextPaused);
        window.dispatchEvent(new CustomEvent("WEBPHONE_KVKK_STATE_SYNC", { detail: { paused: nextPaused } }));
      } else {
        setKvkkFeedback(data?.detail || data?.message || "Aktif ses kaydı kanalı bulunamadı.");
      }
    } catch (e) {
      setKvkkFeedback("Ses kaydı kontrol bağlantı hatası.");
    } finally {
      setRecordingBusy(false);
    }
  };

  const handleReturnToMainTab = () => {
    try {
      window.focus();
    } catch (e) {}
    onReturnToMain();
    closePipWindow();
  };

  const handleQuickDialSubmit = (e) => {
    e?.preventDefault();
    const num = quickDial.trim();
    if (!num) return;
    webphoneManager.makeCall(num);
    setQuickDial("");
  };

  const handlePressDtmf = (digit) => {
    webphoneManager.sendDTMF(digit);
    setDtmfLog((prev) => (prev + digit).slice(-14));
  };

  if (!isPipOpen || !pipMountEl) return null;

  const pipUi = (
    <div className="h-full w-full flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-white select-none overflow-hidden">
      {/* Compact Header Strip */}
      <div className={`px-3 py-2 ${bg} text-white flex items-center justify-between gap-2 shrink-0 shadow-xs`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                callStatus === "Ringing"
                  ? "bg-amber-300 animate-ping"
                  : callStatus === "InCall"
                    ? "bg-emerald-300 animate-pulse"
                    : registered
                      ? "bg-emerald-300"
                      : "bg-rose-300"
              }`}
            />
          </span>
          <span className="text-xs font-extrabold tracking-wide truncate">
            Web Telefon ({agentExtension || "-"})
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleReturnToMainTab}
            title="Ana Nornia sekmesine dön"
            className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <ExternalLink size={11} />
            <span>Ana Sekme</span>
          </button>
          <button
            type="button"
            onClick={closePipWindow}
            title="Yüzer pencereyi kapat (çağrı devam eder)"
            className="p-1 rounded-lg bg-white/10 hover:bg-white/25 text-white transition-colors cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Expandable Live Translator Area (Grows Vertically Above Controls When Çeviri Is Active) */}
      {showTranslator && hasAnyTranslatorPerm && (
        <div className="flex-1 min-h-0 flex flex-col p-2.5 bg-slate-50/70 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 overflow-hidden">
          <LiveTranslatorPanel
            backendHost={backendHost}
            callId={activeSipCallId}
            callStatus={callStatus}
            canLiveTranslate={canLiveTranslate}
            canVoiceInterpret={canVoiceInterpret}
            isActiveInstance={true}
            isPanelOpen={Boolean(isPipOpen && showTranslator)}
            fullHeight={true}
            compactPip={true}
            hideCloseButton={false}
            onClose={() => setShowTranslator(false)}
          />
        </div>
      )}

      {/* Main Call / Idle Control Area */}
      <div
        className={`${
          showTranslator ? "shrink-0" : "flex-1 min-h-0 overflow-y-auto"
        } p-3 flex flex-col justify-between gap-2.5 bg-white dark:bg-slate-900`}
      >
        {callStatus === "Idle" ? (
          /* IDLE STATE: Status + Quick Dial */
          <div className="space-y-3 my-auto">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <PictureInPicture2 size={14} className={text} />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {registered ? "Santrale Bağlı • Hazır" : "Bağlantı Bekleniyor..."}
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-400">
                Dahili {agentExtension || "-"}
              </span>
            </div>

            <form onSubmit={handleQuickDialSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                value={quickDial}
                onChange={(e) => setQuickDial(e.target.value)}
                placeholder="Numara veya dahili çevir..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-slate-700"
              />
              <button
                type="submit"
                disabled={!quickDial.trim() || !registered}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Phone size={13} className="fill-current" />
                <span>Ara</span>
              </button>
            </form>
            <p className="text-[10px] text-slate-400 text-center">
              Başka sekme veya uygulamadayken çağrı geldiğinde buradan anında yönetebilirsiniz.
            </p>
          </div>
        ) : (
          /* RINGING / CALLING / INCALL STATE */
          <div className="space-y-2.5">
            {/* Caller Info & Live Timer */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                    callStatus === "Ringing"
                      ? "bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 animate-bounce"
                      : callStatus === "Calling"
                        ? "bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 animate-pulse"
                        : "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  <PhoneCall size={16} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {callerDisplayName || displayCallerNum || "Bilinmeyen Numara"}
                    </span>
                    {queueName && (
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold ${lightBg} ${text}`}>
                        {queueName}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {callerDisplayName && displayCallerNum && (
                      <span className="text-[10px] font-mono font-semibold text-slate-400">
                        {displayCallerNum}
                      </span>
                    )}
                    {callStatus === "InCall" && isRecordingPaused && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-extrabold animate-pulse">
                        <ShieldAlert size={10} />
                        KVKK Durdu
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {callStatus === "InCall" ? (
                <span className="font-mono text-sm font-black tabular-nums px-2 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 shrink-0">
                  {formatSeconds(callDuration)}
                </span>
              ) : (
                <span className="text-[10px] font-extrabold uppercase text-amber-600 dark:text-amber-400 shrink-0">
                  {callStatus === "Ringing" ? "Çalıyor" : "Aranıyor"}
                </span>
              )}
            </div>

            {kvkkFeedback && (
              <p className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold px-1">{kvkkFeedback}</p>
            )}

            {/* Ringing Buttons */}
            {callStatus === "Ringing" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => webphoneManager.answerCall()}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Phone size={14} className="fill-current" />
                  <span>Cevapla</span>
                </button>
                {canRejectCall && (
                  <button
                    type="button"
                    onClick={() => webphoneManager.hangupCall()}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <PhoneOff size={14} />
                    <span>Reddet</span>
                  </button>
                )}
              </div>
            )}

            {/* Calling Cancel Button */}
            {callStatus === "Calling" && (
              <button
                type="button"
                onClick={() => webphoneManager.hangupCall()}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <PhoneOff size={14} />
                <span>Aramayı İptal Et</span>
              </button>
            )}

            {/* Active Call Ergonomic Control Grid: Sessiz, Beklet, KVKK, Tuşlar, Çeviri, Kapat */}
            {callStatus === "InCall" && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => webphoneManager.toggleMute()}
                    className={`py-2 px-1.5 rounded-xl border text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isMuted
                        ? "bg-rose-500 text-white border-rose-500 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {isMuted ? <MicOff size={14} /> : <Mic size={14} />}
                    <span>{isMuted ? "Sesi Aç" : "Sessiz"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => webphoneManager.toggleHold()}
                    className={`py-2 px-1.5 rounded-xl border text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isOnHold
                        ? "bg-amber-500 text-white border-amber-500 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {isOnHold ? <Play size={14} /> : <Pause size={14} />}
                    <span>{isOnHold ? "Devam Et" : "Beklet"}</span>
                  </button>

                  {canPauseRecording && (
                    <button
                      type="button"
                      onClick={handleToggleKvkkRecording}
                      disabled={recordingBusy}
                      title={
                        isRecordingPaused
                          ? "Ses Kaydına Devam Et"
                          : "KVKK / Kredi Kartı İçin Ses Kaydını Duraklat"
                      }
                      className={`py-2 px-1.5 rounded-xl border text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all disabled:opacity-50 cursor-pointer ${
                        isRecordingPaused
                          ? "bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-500/25 dark:border-amber-500/60 dark:text-amber-300 animate-pulse"
                          : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {isRecordingPaused ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                      <span>{isRecordingPaused ? "Kayıt Durdu" : "KVKK"}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowKeypad((p) => !p)}
                    className={`py-2 px-1.5 rounded-xl border text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      showKeypad
                        ? `${bg} text-white border-transparent shadow-xs`
                        : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Grid size={14} />
                    <span>Tuşlar</span>
                  </button>

                  {hasAnyTranslatorPerm && (
                    <button
                      type="button"
                      onClick={() => setShowTranslator((p) => !p)}
                      title="Canlı çeviri penceresini yukarı doğru aç / kapat"
                      className={`py-2 px-1.5 rounded-xl border text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        showTranslator
                          ? `${bg} text-white border-transparent shadow-xs`
                          : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Languages size={14} />
                      <span>Çeviri</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => webphoneManager.hangupCall()}
                    className="py-2 px-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-extrabold flex flex-col items-center justify-center gap-1 shadow-xs transition-all cursor-pointer"
                  >
                    <PhoneOff size={14} />
                    <span>Kapat</span>
                  </button>
                </div>

                {/* Inline DTMF Keypad */}
                {showKeypad && (
                  <div className="p-2 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    {dtmfLog && (
                      <div className="text-center font-mono text-xs font-black tracking-widest text-slate-700 dark:text-slate-200">
                        {dtmfLog}
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-1">
                      {DTMF_KEYS.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handlePressDtmf(k)}
                          className="py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-black text-slate-800 dark:text-white cursor-pointer"
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(pipUi, pipMountEl);
}
